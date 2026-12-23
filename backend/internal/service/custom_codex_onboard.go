package service

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// BoundPlusExpiry 只读个人订阅，不刷新令牌、不修改账号、不尝试其他代理或直连。
func (s *OpenAIOAuthService) BoundPlusExpiry(ctx context.Context, a *Account, expectedProxyID int64) (time.Time, error) {
	if a == nil || a.Platform != PlatformOpenAI || a.Type != AccountTypeOAuth || a.GetCredential("plan_type") != "plus" || a.ProxyID == nil || expectedProxyID <= 0 || *a.ProxyID != expectedProxyID {
		return time.Time{}, errors.New("套餐或绑定代理不匹配")
	}
	proxy, err := s.proxyRepo.GetByID(ctx, expectedProxyID)
	if err != nil || proxy == nil || proxy.ID != expectedProxyID || !proxy.IsActive() || proxy.IsExpired(time.Now()) || proxy.Host == "" || proxy.Port <= 0 {
		return time.Time{}, errors.New("绑定代理不可用")
	}
	client, err := boundSubscriptionClient(proxy)
	if err != nil {
		return time.Time{}, err
	}
	defer client.CloseIdleConnections()
	return queryBoundSubscription(ctx, client, a)
}

// 独立标准 HTTP 客户端：指定代理不通即失败，禁止重定向及自动切换出口。
func boundSubscriptionClient(p *Proxy) (*http.Client, error) {
	u, err := url.Parse(p.URL())
	if err != nil || u.Hostname() == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return nil, errors.New("绑定代理格式无效")
	}
	return &http.Client{
		Transport: &http.Transport{Proxy: http.ProxyURL(u)}, Timeout: 15 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}, nil
}

func queryBoundSubscription(ctx context.Context, client *http.Client, a *Account) (time.Time, error) {
	invalid := errors.New("未获取有效的个人套餐截止时间")
	id := strings.TrimSpace(a.GetChatGPTAccountID())
	if id == "" || a.GetOpenAIAccessToken() == "" {
		return time.Time{}, invalid
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, chatGPTSubscriptionsURL+"?account_id="+url.QueryEscape(id), nil)
	if err != nil {
		return time.Time{}, invalid
	}
	request.Header.Set("Authorization", "Bearer "+a.GetOpenAIAccessToken())
	request.Header.Set("Accept", "application/json")
	resp, err := client.Do(request)
	if err != nil {
		return time.Time{}, invalid
	}
	defer resp.Body.Close()
	var result struct {
		AccountID   string    `json:"account_id"`
		PlanType    string    `json:"plan_type"`
		ActiveUntil time.Time `json:"active_until"`
	}
	if resp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result) != nil ||
		(result.AccountID != "" && result.AccountID != id) || !result.ActiveUntil.After(time.Now()) {
		return time.Time{}, invalid
	}
	switch strings.ToLower(strings.TrimSpace(result.PlanType)) {
	case "plus", "chatgptplusplan", "chatgpt_plus", "chatgptplus":
		return result.ActiveUntil, nil
	}
	return time.Time{}, invalid
}
