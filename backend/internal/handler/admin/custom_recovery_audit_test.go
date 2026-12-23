package admin

import (
	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
	"github.com/stretchr/testify/require"
	"testing"
)

func TestLifecycleRecoveryOutcome(t *testing.T) {
	for _, tc := range []struct{ msg, want string }{
		{`401, body: {"error":"invalid_grant"}`, "needs_auth"},
		{`400, body: {"error":{"code":"refresh_token_reused"}}`, "needs_auth"},
		{`403, body: {"error":{"code":"account_deactivated"}}`, "exhausted"},
		{`503, body: {"error":"account_disabled"}`, "transient"},
		{`403, body: proxy forbidden`, "unknown"},
		{`403, body: {"message":"account_deactivated"}`, "unknown"},
		{`401, body: {"error":{"message":"token revoked"}}`, "unknown"},
	} {
		require.Equal(t, tc.want, recoveryOutcome(infraerrors.New(502, "OPENAI_OAUTH_TOKEN_REFRESH_FAILED", "token refresh failed: status "+tc.msg)))
	}
	require.Equal(t, "transient", recoveryOutcome(infraerrors.New(502, "OPENAI_OAUTH_REQUEST_FAILED", "timeout")))
	require.Equal(t, "unknown", recoveryOutcome(infraerrors.New(502, "OTHER", "account_disabled")))
}
