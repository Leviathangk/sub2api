package service

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/netip"
	"sort"
	"strings"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/pkg/proxyurl"
)

var ErrRelistUnavailable = errors.New("代理、授权、套餐或额度未能核实，请重新核对")

const relistPlusCapacity = 4

type RelistProxy struct {
	ID    int64  `json:"id"`
	Label string `json:"label"`
	Used  int    `json:"used"`
}

// Only the selected proxy's credentials are ever fetched, via GetProxy. Disabled,
// invalidated and expired accounts still occupy a slot until actually detached.
const relistPoolSQL = `WITH bindings AS (
    SELECT proxy_id, count(*) AS used,
        bool_or(platform <> 'openai' OR type <> 'oauth' OR
                (credentials->>'plan_type') IS DISTINCT FROM 'plus') AS mixed
    FROM accounts WHERE deleted_at IS NULL AND parent_account_id IS NULL AND proxy_id IS NOT NULL
    GROUP BY proxy_id
) SELECT p.id,p.xmin::text,p.updated_at,p.protocol,p.host,p.port,
    p.deleted_at IS NULL AND p.status='active' AND (p.expires_at IS NULL OR p.expires_at>clock_timestamp())
    AND p.fallback_mode='none' AND p.backup_proxy_id IS NULL
    AND (coalesce(p.username,'')='')=(coalesce(p.password,'')='')
    AND NOT EXISTS (SELECT 1 FROM proxies src WHERE src.deleted_at IS NULL AND src.backup_proxy_id=p.id)
    AND NOT EXISTS (SELECT 1 FROM account_lifecycle_actions act JOIN account_lifecycle l
        ON l.account_id=act.account_id AND l.revision=act.revision WHERE l.cache_pending
        AND act.action IN ('invalidate','release') AND act.previous_proxy_id=p.id),
    coalesce(b.used,0),coalesce(b.mixed,false)
    FROM proxies p LEFT JOIN bindings b ON b.proxy_id=p.id
    WHERE p.deleted_at IS NULL OR b.used IS NOT NULL ORDER BY p.id`

type relistRoute struct {
	proxy           Proxy
	version         string
	eligible, mixed bool
	used            int
	exit            netip.Addr
}

type relistPool map[int64]*relistRoute

func readRelistPool(ctx context.Context, q costLedgerQuerier) (relistPool, error) {
	rows, err := q.QueryContext(ctx, relistPoolSQL)
	if err != nil {
		return nil, ErrRelistUnavailable
	}
	defer rows.Close()
	pool := make(relistPool)
	for rows.Next() {
		r := new(relistRoute)
		p := &r.proxy
		if rows.Scan(&p.ID, &r.version, &p.UpdatedAt, &p.Protocol, &p.Host, &p.Port, &r.eligible, &r.used, &r.mixed) != nil {
			return nil, ErrRelistUnavailable
		}
		pool[p.ID] = r
	}
	if rows.Err() != nil {
		return nil, ErrRelistUnavailable
	}
	return pool, nil
}

func relistIP(raw string) netip.Addr {
	ip, err := netip.ParseAddr(strings.TrimSpace(raw))
	ip = ip.Unmap()
	if err != nil || ip.Zone() != "" || !ip.IsGlobalUnicast() || ip.IsPrivate() || netip.MustParsePrefix("100.64.0.0/10").Contains(ip) {
		return netip.Addr{}
	}
	return ip
}

// Latency data is not a lease. Never infer an exit from a proxy hostname,
// reuse a measurement predating a proxy edit, or keep old data after a miss.
func (pool relistPool) measure(ctx context.Context, cache ProxyLatencyCache) {
	ids := make([]int64, 0, len(pool))
	for id, r := range pool {
		r.exit = netip.Addr{}
		ids = append(ids, id)
	}
	if cache == nil || len(ids) == 0 {
		return
	}
	data, err := cache.GetProxyLatencies(ctx, ids)
	if err != nil {
		return
	}
	for id, r := range pool {
		if m := data[id]; m != nil && m.Success && !m.UpdatedAt.IsZero() && !m.UpdatedAt.Before(r.proxy.UpdatedAt) && !m.UpdatedAt.After(time.Now()) {
			r.exit = relistIP(m.IPAddress)
		}
	}
}

func validRelistEndpoint(p *Proxy) bool {
	if p.Host == "" || p.Port < 1 || p.Port > 65535 || (p.Protocol != "http" && p.Protocol != "https") || (p.Username == "") != (p.Password == "") {
		return false
	}
	_, u, err := proxyurl.Parse(p.URL())
	return err == nil && u != nil && u.Hostname() == p.Host && u.Path == "" && u.RawQuery == "" && u.Fragment == ""
}

func (r *relistRoute) endpoint() string {
	host := strings.TrimSuffix(strings.ToLower(r.proxy.Host), ".")
	if ip, err := netip.ParseAddr(host); err == nil {
		host = ip.Unmap().String()
	}
	return fmt.Sprintf("%s:%d", host, r.proxy.Port)
}

func (pool relistPool) summary() (map[int64]RelistProxy, []RelistProxy) {
	type occupancy struct {
		first         int64
		used, entries int
	}
	exits := make(map[netip.Addr]occupancy)
	endpoints := make(map[string]int)
	unknownBound := false
	for id, r := range pool {
		endpoints[r.endpoint()]++
		if !r.exit.IsValid() {
			unknownBound = unknownBound || r.used > 0
			continue
		}
		v := exits[r.exit]
		if v.first == 0 || id < v.first {
			v.first = id
		}
		v.used += r.used
		v.entries++
		exits[r.exit] = v
	}
	all := make(map[int64]RelistProxy, len(pool))
	choices := make([]RelistProxy, 0)
	for id, r := range pool {
		v, known := exits[r.exit]
		// Use the lowest existing proxy ID as the exit label, not a reversible
		// address fragment or a brute-forceable digest of the IPv4 address.
		item := RelistProxy{ID: id, Label: fmt.Sprintf("代理 #%d（出口待核）", id), Used: r.used}
		if known {
			item.Label = fmt.Sprintf("出口 #%d", v.first)
			item.Used = v.used
		}
		all[id] = item
		if !unknownBound && known && v.entries == 1 && v.used < relistPlusCapacity && !r.mixed && r.eligible &&
			endpoints[r.endpoint()] == 1 && validRelistEndpoint(&r.proxy) {
			choices = append(choices, item)
		}
	}
	sort.Slice(choices, func(i, j int) bool {
		if choices[i].Used == choices[j].Used {
			return choices[i].ID < choices[j].ID
		}
		return choices[i].Used < choices[j].Used
	})
	return all, choices
}

func (pool relistPool) allows(proxyID int64) bool {
	_, choices := pool.summary()
	for _, choice := range choices {
		if choice.ID == proxyID {
			return true
		}
	}
	return false
}

func (s *CostLedgerService) lifecycleProxies(ctx context.Context, q costLedgerQuerier) (map[int64]RelistProxy, []RelistProxy, error) {
	if adminaccess.RestrictedFromContext(ctx) != nil {
		return nil, nil, ErrLifecycleInvalid
	}
	pool, err := readRelistPool(ctx, q)
	if err != nil {
		return nil, nil, err
	}
	pool.measure(ctx, s.latency)
	all, choices := pool.summary()
	return all, choices, nil
}

// Require the existing, sole Codex-Pro membership. Never restore a removed
// group or modify pricing/concurrency as part of a relist. xmin detects even
// credential changes that bypass updated_at; never retain secrets in the proof.
const relistAccountSQL = `SELECT a.xmin::text,ag.xmin::text,g.xmin::text,
    CASE WHEN $2 THEN jsonb_build_object(
        'access_token',a.credentials->'access_token','expires_at',a.credentials->'expires_at',
        'chatgpt_account_id',a.credentials->'chatgpt_account_id','chatgpt_user_id',a.credentials->'chatgpt_user_id',
        'email',a.credentials->'email','chatgpt_account_is_fedramp',a.credentials->'chatgpt_account_is_fedramp',
        'auth_mode',a.credentials->'auth_mode','openai_auth_mode',a.credentials->'openai_auth_mode') END
    FROM accounts a JOIN account_groups ag ON ag.account_id=a.id JOIN groups g ON g.id=ag.group_id
    WHERE a.id=$1 AND a.parent_account_id IS NULL AND a.deleted_at IS NULL AND a.proxy_id IS NULL
        AND a.proxy_fallback_origin_id IS NULL AND a.status='disabled' AND NOT a.schedulable
        AND (a.expires_at IS NULL OR a.expires_at>clock_timestamp())
        AND a.platform='openai' AND a.type='oauth' AND a.credentials->>'plan_type'='plus'
        AND a.concurrency=3 AND a.priority=50 AND a.rate_multiplier=1
        AND NOT EXISTS (SELECT 1 FROM accounts peer WHERE peer.id<>a.id AND peer.deleted_at IS NULL
            AND peer.parent_account_id IS NULL AND peer.platform='openai'
            AND peer.credentials->>'chatgpt_account_id'=a.credentials->>'chatgpt_account_id')
        AND g.id=2 AND g.name='Codex-Pro' AND g.platform='openai' AND g.status='active'
        AND g.deleted_at IS NULL AND g.rate_multiplier>0
        AND NOT EXISTS (SELECT 1 FROM account_groups other WHERE other.account_id=a.id AND other.group_id<>g.id)`

type relistVersion struct{ account, membership, group string }

func readRelistAccount(ctx context.Context, q costLedgerQuerier, id int64, locked bool) (relistVersion, *Account, error) {
	var v relistVersion
	var raw []byte
	query := relistAccountSQL
	if locked {
		query += " FOR SHARE OF g NOWAIT"
	}
	err := q.QueryRowContext(ctx, query, id, !locked).Scan(&v.account, &v.membership, &v.group, &raw)
	if err != nil {
		return v, nil, ErrLifecycleConflict
	}
	if locked {
		return v, nil, nil
	}
	a := &Account{ID: id, Platform: PlatformOpenAI, Type: AccountTypeOAuth}
	if json.Unmarshal(raw, &a.Credentials) != nil || a.IsOpenAIAgentIdentity() || a.IsOpenAIPersonalAccessToken() || a.IsOpenAITokenExpired() ||
		(a.GetCredential("expires_at") != "" && a.GetOpenAITokenExpiresAt() == nil) {
		return v, nil, ErrRelistUnavailable
	}
	for _, key := range []string{"access_token", "chatgpt_account_id", "email"} {
		value, ok := a.Credentials[key].(string)
		if !ok || value == "" || strings.ContainsAny(value, " \t\r\n") {
			return v, nil, ErrRelistUnavailable
		}
	}
	return v, a, nil
}

func validRelistProxy(p *Proxy) bool {
	return p != nil && p.IsActive() && !p.IsExpired(time.Now()) && p.FallbackMode == FallbackModeNone && p.BackupProxyID == nil && validRelistEndpoint(p)
}

// QueryUsage calls the refresh-capable token provider. Reuse only its factory,
// headers and read endpoint, with an isolated proxy-pinned transport and no jar.
func (s *OpenAIQuotaService) relistQuota(ctx context.Context, p *Proxy, a *Account) (time.Time, error) {
	if s == nil || s.privacyClientFactory == nil || !validRelistProxy(p) {
		return time.Time{}, ErrRelistUnavailable
	}
	raw, u, err := proxyurl.Parse(p.URL())
	if err != nil || u == nil {
		return time.Time{}, ErrRelistUnavailable
	}
	base, err := s.privacyClientFactory(raw)
	if err != nil || base == nil || base.GetTransport() == nil {
		return time.Time{}, ErrRelistUnavailable
	}
	client := &http.Client{Transport: base.GetTransport().Clone().SetProxy(http.ProxyURL(u)),
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	defer client.CloseIdleConnections()
	ctx, cancel := context.WithTimeout(ctx, openaiQuotaUpstreamTimeout)
	defer cancel()
	until, err := queryBoundSubscription(ctx, client, a)
	if err != nil {
		return time.Time{}, ErrRelistUnavailable
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, chatGPTUsageURL, nil)
	if err != nil {
		return time.Time{}, ErrRelistUnavailable
	}
	for k, v := range buildCodexCommonHeaders(a.GetOpenAIAccessToken(), a.GetChatGPTAccountID(), a.IsChatGPTAccountFedRAMP()) {
		req.Header.Set(k, v)
	}
	resp, err := client.Do(req)
	if err != nil {
		return time.Time{}, ErrRelistUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return time.Time{}, ErrRelistUnavailable
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, (1<<20)+1))
	if err != nil || len(body) > 1<<20 || !validRelistUsage(body, a) || !until.After(time.Now()) {
		return time.Time{}, ErrRelistUnavailable
	}
	return until, nil
}

func validRelistUsage(body []byte, a *Account) bool {
	// A missing percent must not decode as a fresh 0%-used window.
	type window struct {
		Used *float64 `json:"used_percent"`
	}
	var usage struct {
		OpenAIQuotaUsage
		Limit struct {
			Allowed   bool   `json:"allowed"`
			Reached   *bool  `json:"limit_reached"`
			Primary   window `json:"primary_window"`
			Secondary window `json:"secondary_window"`
		} `json:"rate_limit"`
	}
	if json.Unmarshal(body, &usage) != nil || usage.PlanType != "plus" || usage.AccountID == "" || usage.AccountID != a.GetChatGPTAccountID() ||
		usage.Email == "" || !strings.EqualFold(usage.Email, a.GetCredential("email")) || (a.GetChatGPTUserID() != "" && usage.UserID != a.GetChatGPTUserID()) {
		return false
	}
	limit := usage.Limit
	available := func(w window) bool { return w.Used != nil && *w.Used >= 0 && *w.Used < 100 }
	return limit.Allowed && limit.Reached != nil && !*limit.Reached && available(limit.Primary) && available(limit.Secondary)
}

func (s *CostLedgerService) verifyRelist(ctx context.Context, id, proxyID int64) (func(context.Context, *sql.Tx) error, error) {
	if id <= 0 || proxyID <= 0 || adminaccess.RestrictedFromContext(ctx) != nil {
		return nil, ErrLifecycleInvalid
	}
	if s == nil || s.db == nil || s.admin == nil || s.latency == nil || s.quota == nil || s.quota.privacyClientFactory == nil {
		return nil, ErrRelistUnavailable
	}
	version, a, err := readRelistAccount(ctx, s.db, id, false)
	if err != nil {
		return nil, err
	}
	pool, err := readRelistPool(ctx, s.db)
	if err != nil {
		return nil, err
	}
	pool.measure(ctx, s.latency)
	if !pool.allows(proxyID) {
		return nil, ErrLifecycleConflict
	}
	route := pool[proxyID]
	exit := route.exit
	p, err := s.admin.GetProxy(ctx, proxyID)
	if err != nil || !validRelistProxy(p) || p.ID != proxyID || !p.UpdatedAt.Equal(route.proxy.UpdatedAt) || p.Protocol != route.proxy.Protocol || p.Host != route.proxy.Host || p.Port != route.proxy.Port {
		return nil, ErrLifecycleConflict
	}
	probe, err := s.admin.TestProxy(ctx, proxyID)
	if err != nil || probe == nil || !probe.Success || relistIP(probe.IPAddress) != exit {
		return nil, ErrRelistUnavailable
	}
	until, err := s.quota.relistQuota(ctx, p, a)
	if err != nil {
		return nil, err
	}
	// Last Redis read before the caller starts locking. TestProxy itself may
	// update latency data. The returned guard performs PostgreSQL reads only.
	pool.measure(ctx, s.latency)
	if route.exit != exit || !pool.allows(proxyID) {
		return nil, ErrLifecycleConflict
	}
	deadline := time.Now().Add(30 * time.Second)
	if token := a.GetOpenAITokenExpiresAt(); token != nil && token.Before(deadline) {
		deadline = *token
	}
	if until.Before(deadline) {
		deadline = until
	}
	return func(ctx context.Context, tx *sql.Tx) error {
		if tx == nil || !time.Now().Before(deadline) {
			return ErrLifecycleConflict
		}
		// Lock before counting in a separate READ COMMITTED statement. The FK
		// on accounts.proxy_id also makes competing assignments take KEY SHARE.
		// Two preflights straddling a cache change may see different proxy IDs
		// for the same exit. Coordinate by exit too, without sending the IP to SQL.
		digest := sha256.Sum256([]byte("tokenpool:relist:" + exit.String()))
		key := int64(binary.BigEndian.Uint64(digest[:8]) & 0x7fffffffffffffff)
		var current string
		if tx.QueryRowContext(ctx, `SELECT xmin::text FROM proxies WHERE id=$1 AND deleted_at IS NULL
            AND current_setting('transaction_isolation')='read committed'
            AND pg_try_advisory_xact_lock($2::bigint) FOR UPDATE NOWAIT`, proxyID, key).Scan(&current) != nil || current != route.version {
			return ErrLifecycleConflict
		}
		v, _, err := readRelistAccount(ctx, tx, id, true)
		if err != nil || v != version {
			return ErrLifecycleConflict
		}
		// The proxy lock blocks new assignments, not plan changes or removals
		// on existing rows. NOWAIT avoids reversing the caller's lock order.
		var locked int
		if tx.QueryRowContext(ctx, `SELECT count(*) FROM (SELECT id FROM accounts
            WHERE proxy_id=$1 AND deleted_at IS NULL AND parent_account_id IS NULL FOR SHARE NOWAIT) AS occupied`, proxyID).Scan(&locked) != nil || locked >= relistPlusCapacity {
			return ErrLifecycleConflict
		}
		fresh, err := readRelistPool(ctx, tx)
		if err != nil || len(fresh) != len(pool) || fresh[proxyID] == nil || fresh[proxyID].used != locked {
			return ErrLifecycleConflict
		}
		for key, r := range fresh {
			prior := pool[key]
			// A new binding on a different route could have used a newer
			// measurement than our preflight. Require a fresh preview.
			if prior == nil || prior.version != r.version || (key != proxyID && r.used > prior.used) {
				return ErrLifecycleConflict
			}
			r.exit = prior.exit
		}
		if !fresh.allows(proxyID) || !time.Now().Before(deadline) {
			return ErrLifecycleConflict
		}
		return nil
	}, nil
}
