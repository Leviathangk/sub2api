package service

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/imroc/req/v3"
	"github.com/stretchr/testify/require"
)

const (
	relistTestCreds        = `{"access_token":"mock-only","chatgpt_account_id":"acct","email":"user@example.test","chatgpt_user_id":"uid"}`
	relistTestSubscription = `{"account_id":"acct","plan_type":"plus","active_until":"2098-05-01T02:03:04Z"}`
	relistTestUsage        = `{"account_id":"acct","user_id":"uid","email":"USER@example.test","plan_type":"plus","rate_limit":{"allowed":true,"limit_reached":false,"primary_window":{"used_percent":0},"secondary_window":{"used_percent":99.9}}}`
)

type relistLatencyStub struct {
	ProxyLatencyCache
	data  map[int64]*ProxyLatencyInfo
	reads int
	err   error
}

func (m *relistLatencyStub) GetProxyLatencies(context.Context, []int64) (map[int64]*ProxyLatencyInfo, error) {
	m.reads++
	return m.data, m.err
}

type relistAdminStub struct {
	AdminService
	p      *Proxy
	exit   string
	probes int
}

func (m *relistAdminStub) GetProxy(_ context.Context, id int64) (*Proxy, error) {
	if id != m.p.ID {
		return nil, errors.New("unexpected proxy")
	}
	return m.p, nil
}

func (m *relistAdminStub) TestProxy(_ context.Context, id int64) (*ProxyTestResult, error) {
	m.probes++
	return &ProxyTestResult{Success: id == m.p.ID, IPAddress: m.exit, Message: "not for display"}, nil
}

func relistTestRows() *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "xmin", "updated", "protocol", "host", "port", "eligible", "used", "mixed"})
}

func TestRelistProxySnapshot(t *testing.T) {
	db, m, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	now := time.Now()
	cache := &relistLatencyStub{data: map[int64]*ProxyLatencyInfo{}}
	rows := relistTestRows()
	for i, ip := range []string{"203.0.113.1", "::ffff:203.0.113.1", "203.0.113.3", "203.0.113.4", "203.0.113.5", "203.0.113.6", "203.0.113.7"} {
		id := int64(i + 1)
		cache.data[id] = &ProxyLatencyInfo{Success: true, IPAddress: ip, UpdatedAt: now, Message: "internal-only"}
		rows.AddRow(id, "v", now, "http", "sensitive.example", 8000+i, id != 5, []int{2, 1, 4, 1, 0, 2, 0}[i], id == 4)
	}
	m.ExpectQuery(`WITH bindings AS .*deleted_at IS NULL AND parent_account_id IS NULL.*fallback_mode='none'.*cache_pending`).WillReturnRows(rows)
	s := &CostLedgerService{latency: cache}
	all, choices, err := s.lifecycleProxies(context.Background(), db)
	require.NoError(t, err)
	require.Len(t, all, 7)
	require.Equal(t, all[1].Label, all[2].Label)
	require.Equal(t, 3, all[1].Used)
	require.Equal(t, 3, all[2].Used)
	require.NotEqual(t, all[1].Label, all[3].Label)
	require.Equal(t, []RelistProxy{all[7], all[6]}, choices)
	b, err := json.Marshal(all)
	require.NoError(t, err)
	for _, text := range []string{"203.0.113", "sensitive", "internal-only", "8000"} {
		require.NotContains(t, string(b), text)
	}
	require.NoError(t, m.ExpectationsWereMet())
}

func TestRelistUnknownBoundExitBlocksAllocation(t *testing.T) {
	now := time.Now()
	pool := relistPool{
		1: {proxy: Proxy{ID: 1, Protocol: "http", Host: "a.example", Port: 81, UpdatedAt: now}, eligible: true, used: 2},
		2: {proxy: Proxy{ID: 2, Protocol: "http", Host: "b.example", Port: 81, UpdatedAt: now}, eligible: true},
	}
	for _, bad := range []*ProxyLatencyInfo{nil, {Success: true, IPAddress: "not-an-ip", UpdatedAt: now}, {Success: true, IPAddress: "127.0.0.1", UpdatedAt: now}, {Success: true, IPAddress: "10.1.1.1", UpdatedAt: now}, {IPAddress: "203.0.113.1", UpdatedAt: now}, {Success: true, IPAddress: "203.0.113.1", UpdatedAt: now.Add(-time.Second)}} {
		pool.measure(context.Background(), &relistLatencyStub{data: map[int64]*ProxyLatencyInfo{1: bad, 2: {Success: true, IPAddress: "203.0.113.2", UpdatedAt: now}}})
		all, choices := pool.summary()
		require.Empty(t, choices)
		require.Equal(t, 2, all[1].Used)
		require.Contains(t, all[1].Label, "待核")
	}
	pool[1].used = 0
	require.True(t, pool.allows(2))
	pool[1].proxy.Host = "B.EXAMPLE."
	require.False(t, pool.allows(2))
	pool.measure(context.Background(), &relistLatencyStub{err: errors.New("private detail")})
	require.False(t, pool[2].exit.IsValid())
}

func TestRelistUsageFailClosed(t *testing.T) {
	a := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth}
	require.NoError(t, json.Unmarshal([]byte(relistTestCreds), &a.Credentials))
	require.True(t, validRelistUsage([]byte(relistTestUsage), a))
	for _, change := range [][2]string{
		{"acct", "other"}, {"uid", "other"}, {"USER", "other"}, {"plus", "team"},
		{`"allowed":true`, `"allowed":false`}, {`"limit_reached":false`, `"limit_reached":true`},
		{`"limit_reached":false,`, ``}, {`"used_percent":0`, ``}, {`"used_percent":0`, `"used_percent":-1`},
		{`99.9`, `100`}, {`secondary_window`, `absent`}, {`primary_window`, `absent`},
	} {
		bad := strings.Replace(relistTestUsage, change[0], change[1], 1)
		require.False(t, validRelistUsage([]byte(bad), a), change[0])
	}
}

// Intercept the cloned req transport itself. No listener, DNS, real account,
// token provider, refresh repository, Redis or upstream dependency is needed.
func relistTestQuota(t *testing.T, p *Proxy, respond req.HttpRoundTripFunc) *OpenAIQuotaService {
	t.Helper()
	return &OpenAIQuotaService{privacyClientFactory: func(raw string) (*req.Client, error) {
		require.NotEmpty(t, raw)
		require.Equal(t, p.URL(), raw)
		client := req.C()
		client.GetTransport().WrapRoundTripFunc(func(http.RoundTripper) req.HttpRoundTripFunc { return respond })
		return client, nil
	}}
}

func relistResponse(r *http.Request, status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(body)), Request: r}
}

func TestRelistNoFallbackOrRedirect(t *testing.T) {
	a := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth}
	require.NoError(t, json.Unmarshal([]byte(relistTestCreds), &a.Credentials))
	p := &Proxy{ID: 9, Host: "relay.example", Port: 85, Protocol: "http", Status: StatusActive, FallbackMode: FallbackModeNone}
	calls := 0
	quota := relistTestQuota(t, p, func(r *http.Request) (*http.Response, error) {
		calls++
		require.LessOrEqual(t, calls, 1)
		resp := relistResponse(r, http.StatusFound, "not for display")
		resp.Header.Set("Location", "https://wrong.example")
		return resp, nil
	})
	for _, mode := range []string{FallbackModeDirect, FallbackModeProxy, ""} {
		p.FallbackMode = mode
		_, err := quota.relistQuota(context.Background(), p, a)
		require.ErrorIs(t, err, ErrRelistUnavailable)
	}
	require.Zero(t, calls)
	p.FallbackMode = FallbackModeNone
	_, err := quota.relistQuota(context.Background(), p, a)
	require.ErrorIs(t, err, ErrRelistUnavailable)
	require.Equal(t, 1, calls)
}

func TestVerifyRelistAndRecheck(t *testing.T) {
	for _, tc := range []string{"success", "exit drift", "unauthorized", "expired plan", "cache collision", "proxy changed", "account changed", "group changed", "capacity raced", "mixed plan", "fallback enabled"} {
		t.Run(tc, func(t *testing.T) {
			db, m, err := sqlmock.New()
			require.NoError(t, err)
			defer db.Close()
			t.Cleanup(func() { require.NoError(t, m.ExpectationsWereMet()) })
			now := time.Now()
			p := &Proxy{ID: 9, Host: "relay.example", Port: 85, Username: "mock", Password: "mock-only", Protocol: "http", Status: StatusActive, FallbackMode: FallbackModeNone, UpdatedAt: now}
			admin := &relistAdminStub{p: p, exit: "203.0.113.9"}
			cache := &relistLatencyStub{data: map[int64]*ProxyLatencyInfo{9: {Success: true, IPAddress: admin.exit, UpdatedAt: now}, 10: {Success: true, IPAddress: "203.0.113.10", UpdatedAt: now}}}
			if tc == "exit drift" {
				admin.exit = "203.0.113.11"
			}
			calls := 0
			quota := relistTestQuota(t, p, func(r *http.Request) (*http.Response, error) {
				calls++
				require.Equal(t, http.MethodGet, r.Method)
				require.Equal(t, "Bearer mock-only", r.Header.Get("Authorization"))
				require.Empty(t, r.Header.Get("Cookie"))
				if calls == 1 {
					require.Equal(t, chatGPTSubscriptionsURL+"?account_id=acct", r.URL.String())
					body := relistTestSubscription
					if tc == "expired plan" {
						body = strings.Replace(body, "2098", "2000", 1)
					}
					return relistResponse(r, 200, body), nil
				}
				require.Equal(t, 2, calls)
				require.Equal(t, chatGPTUsageURL, r.URL.String())
				require.Equal(t, "acct", r.Header.Get("ChatGPT-Account-ID"))
				if tc == "unauthorized" {
					return relistResponse(r, 401, "mock-only"), nil
				}
				if tc == "cache collision" {
					cache.data[10].IPAddress = admin.exit
				}
				return relistResponse(r, 200, relistTestUsage), nil
			})
			s := &CostLedgerService{db: db, admin: admin, latency: cache, quota: quota}
			account := func() *sqlmock.Rows {
				return sqlmock.NewRows([]string{"account", "membership", "group", "credentials"})
			}
			pool := func(eligible, mixed bool) *sqlmock.Rows {
				return relistTestRows().AddRow(9, "p", now, "http", p.Host, p.Port, eligible, 3, mixed).AddRow(10, "other", now, "http", "other.example", 81, true, 0, false)
			}
			m.ExpectQuery(`SELECT a.xmin.*g.name='Codex-Pro'.*NOT EXISTS`).WithArgs(7, true).WillReturnRows(account().AddRow("a", "m", "g", relistTestCreds))
			m.ExpectQuery("WITH bindings AS").WillReturnRows(pool(true, false))
			ctx := context.Background()
			guard, err := s.verifyRelist(ctx, 7, 9)
			require.Equal(t, 1, admin.probes)
			switch tc {
			case "exit drift", "unauthorized", "expired plan", "cache collision":
				require.Nil(t, guard)
				require.Error(t, err)
				require.NotContains(t, err.Error(), "mock-only")
				require.Equal(t, map[string]int{"exit drift": 0, "unauthorized": 2, "expired plan": 1, "cache collision": 2}[tc], calls)
				return
			}
			require.NoError(t, err)
			require.NotNil(t, guard)
			m.ExpectBegin()
			tx, err := db.Begin()
			require.NoError(t, err)
			version := "p"
			if tc == "proxy changed" {
				version = "changed"
			}
			m.ExpectQuery("SELECT xmin::text FROM proxies .*pg_try_advisory_xact_lock.*FOR UPDATE NOWAIT").WithArgs(9, sqlmock.AnyArg()).WillReturnRows(sqlmock.NewRows([]string{"version"}).AddRow(version))
			if version == "p" {
				av, gv := "a", "g"
				if tc == "account changed" {
					av = "changed"
				}
				if tc == "group changed" {
					gv = "changed"
				}
				m.ExpectQuery("SELECT a.xmin.*FOR SHARE OF g NOWAIT").WithArgs(7, false).WillReturnRows(account().AddRow(av, "m", gv, nil))
				if av == "a" && gv == "g" {
					used := 3
					if tc == "capacity raced" {
						used = 4
					}
					m.ExpectQuery("SELECT count.*FROM accounts .*FOR SHARE NOWAIT").WithArgs(9).WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(used))
					if used < 4 {
						m.ExpectQuery("WITH bindings AS").WillReturnRows(pool(tc != "fallback enabled", tc == "mixed plan"))
					}
				}
			}
			m.ExpectRollback()
			err = guard(ctx, tx)
			if tc == "success" {
				require.NoError(t, err)
			} else {
				require.ErrorIs(t, err, ErrLifecycleConflict)
			}
			require.NoError(t, tx.Rollback())
			require.Equal(t, 2, cache.reads)
			require.Equal(t, 2, calls)
			require.Equal(t, 1, admin.probes)
		})
	}
}

func TestRelistRejectsUnusableAuthorization(t *testing.T) {
	db, m, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	for _, part := range []string{`"expires_at":1`, `"expires_at":"invalid"`, `"auth_mode":"agentIdentity"`, `"openai_auth_mode":"personalAccessToken"`, `"access_token":""`} {
		raw := strings.TrimSuffix(relistTestCreds, "}") + "," + part + "}"
		m.ExpectQuery("SELECT a.xmin").WithArgs(7, true).WillReturnRows(sqlmock.NewRows([]string{"account", "membership", "group", "credentials"}).AddRow("a", "m", "g", raw))
		_, a, err := readRelistAccount(context.Background(), db, 7, false)
		require.ErrorIs(t, err, ErrRelistUnavailable)
		require.Nil(t, a)
	}
	require.NoError(t, m.ExpectationsWereMet())
}

func TestRelistRejectsRestrictedAdminKey(t *testing.T) {
	restricted := adminaccess.WithPrincipal(context.Background(), &adminaccess.Principal{Policy: adminaccess.Policy{FullAccess: false}})
	guard, err := (&CostLedgerService{}).verifyRelist(restricted, 7, 9)
	require.Nil(t, guard)
	require.ErrorIs(t, err, ErrLifecycleInvalid)

	// 全功能管理 Key 放行鉴权，继续走出口与授权核验（此处服务未初始化）。
	full := adminaccess.WithPrincipal(context.Background(), &adminaccess.Principal{Policy: adminaccess.Policy{FullAccess: true}, CreatorID: 1})
	guard, err = (&CostLedgerService{}).verifyRelist(full, 7, 9)
	require.Nil(t, guard)
	require.ErrorIs(t, err, ErrRelistUnavailable)
}
