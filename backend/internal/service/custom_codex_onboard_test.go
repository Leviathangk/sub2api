package service

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"
)

type onboardingProxyRepo struct {
	ProxyRepository
	proxy *Proxy
}

func (r onboardingProxyRepo) GetByID(context.Context, int64) (*Proxy, error) { return r.proxy, nil }

func TestOnboardingRequiresBoundProxy(t *testing.T) {
	id := int64(8)
	p := &Proxy{ID: id, Status: StatusActive, Protocol: "http", Host: "proxy.invalid", Port: 18080}
	s := &OpenAIOAuthService{proxyRepo: onboardingProxyRepo{proxy: p}}
	for _, plan := range []string{"plus", "prolite", "pro"} {
		a := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth, ProxyID: &id, Credentials: map[string]any{"plan_type": plan, "chatgpt_account_id": "offline-account", "access_token": "offline-placeholder"}}
		_, err := s.BoundSubscriptionExpiry(context.Background(), a, id+1)
		require.Error(t, err)
	}
	expired := time.Now().Add(-time.Hour)
	a := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth, ProxyID: &id, Credentials: map[string]any{"plan_type": "plus", "chatgpt_account_id": "offline-account", "access_token": "offline-placeholder"}}
	p.ExpiresAt = &expired
	_, err := s.BoundSubscriptionExpiry(context.Background(), a, id)
	require.Error(t, err)
	client, err := boundSubscriptionClient(p)
	require.NoError(t, err)
	target, err := client.Transport.(*http.Transport).Proxy(nil)
	require.NoError(t, err)
	require.Equal(t, p.URL(), target.String())
	require.ErrorIs(t, client.CheckRedirect(nil, nil), http.ErrUseLastResponse)
}

type onboardingTransport string

func (body onboardingTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(body)))}, nil
}
func TestOnboardingSubscriptionIdentity(t *testing.T) {
	a := &Account{Platform: PlatformOpenAI, Type: AccountTypeOAuth, Credentials: map[string]any{"chatgpt_account_id": "sample", "access_token": "offline"}}
	for _, body := range []string{`{"plan_type":"plus","expires_at":"2098-01-01T00:00:00Z"}`, `{"account_id":"other","plan_type":"plus","active_until":"2098-01-01T00:00:00Z"}`, `{"account_id":"sample","plan_type":"plus","active_until":"2020-01-01T00:00:00Z"}`} {
		_, err := queryBoundSubscription(context.Background(), &http.Client{Transport: onboardingTransport(body)}, a)
		require.Error(t, err)
	}
	for _, plan := range []string{"plus", "prolite", "team"} {
		body := `{"account_id":"sample","plan_type":"` + plan + `","active_until":"2098-01-01T00:00:00Z"}`
		until, err := queryBoundSubscription(context.Background(), &http.Client{Transport: onboardingTransport(body)}, a)
		require.NoError(t, err)
		require.Equal(t, 2098, until.Year())
	}
}

func TestOnboardingFirstPurchaseValidation(t *testing.T) {
	input := &AccountCostEntryInput{AccountEmail: "sample@example.test", FirstPurchaseOnly: true}
	_, _, _, err := normalizeAccountCostInput(input)
	require.Error(t, err)
	rate := 0.3
	until := "2027-01-10"
	input.PurchasedAt = "2026-12-21"
	input.ExpiresAt = &until
	input.GroupNameSnapshot = "Codex-Pro"
	input.RateMultiplierSnapshot = &rate
	_, _, _, err = normalizeAccountCostInput(input)
	require.NoError(t, err)
	input.PurchasedAt = "2027-01-12"
	_, _, _, err = normalizeAccountCostInput(input)
	require.Error(t, err)
}

func TestOnboardingFirstPurchaseRejectsDuplicate(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	rate := 0.3
	until := "2027-01-10"
	input := &AccountCostEntryInput{AccountEmail: " Sample@Example.test ", FirstPurchaseOnly: true, PurchasedAt: "2026-12-21", ExpiresAt: &until, GroupNameSnapshot: "Codex-Pro", RateMultiplierSnapshot: &rate}
	mock.ExpectBegin()
	mock.ExpectExec("SELECT pg_advisory_xact_lock").WithArgs("account-cost:sample@example.test").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectQuery("SELECT EXISTS").WithArgs("sample@example.test").WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))
	mock.ExpectRollback()
	_, err = CreateAccountCostEntry(context.Background(), db, input)
	require.ErrorIs(t, err, ErrAccountCostLedgerValidation)
	require.NoError(t, mock.ExpectationsWereMet())
}
