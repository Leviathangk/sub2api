package admin

import (
	"encoding/json"
	"net"
	"strconv"
	"strings"
	"time"

	infraerrors "github.com/Wei-Shaw/sub2api/internal/pkg/errors"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/gin-gonic/gin"
)

// 仅采信 OAuth 客户端返回的结构化错误码。正文只在内存中解析，不能写入审计。
func recoveryOutcome(err error) string {
	switch infraerrors.Reason(err) {
	case "OPENAI_OAUTH_REQUEST_FAILED", "OPENAI_OAUTH_CLIENT_INIT_FAILED", "OPENAI_OAUTH_NO_PROXY":
		return "transient"
	case "OPENAI_OAUTH_NO_REFRESH_TOKEN":
		return "needs_auth"
	case "OPENAI_OAUTH_TOKEN_REFRESH_FAILED":
		msg, ok := strings.CutPrefix(infraerrors.Message(err), "token refresh failed: status ")
		if !ok {
			return "unknown"
		}
		code, body, ok := strings.Cut(msg, ", body: ")
		if !ok {
			return "unknown"
		}
		status, e := strconv.Atoi(code)
		if e != nil {
			return "unknown"
		}
		if status >= 500 || status == 429 || status == 408 {
			return "transient"
		}
		if status != 400 && status != 401 && status != 403 {
			return "unknown"
		}
		var payload struct {
			Error json.RawMessage `json:"error"`
		}
		if json.Unmarshal([]byte(body), &payload) != nil {
			return "unknown"
		}
		var upstream struct {
			Code string `json:"code"`
		}
		if json.Unmarshal(payload.Error, &upstream) != nil {
			_ = json.Unmarshal(payload.Error, &upstream.Code)
		}
		switch upstream.Code {
		case "account_deactivated", "account_suspended", "account_disabled":
			return "exhausted"
		case "invalid_grant", "invalid_refresh_token", "refresh_token_reused", "refresh_token_invalidated", "token_expired", "token_revoked", "token_invalidated", "app_session_terminated":
			return "needs_auth"
		}
	}
	if timeout, ok := err.(net.Error); ok && timeout.Timeout() {
		return "transient"
	}
	return "unknown"
}

func auditRefreshFailure(c *gin.Context, started time.Time, err error) {
	middleware.SetAuditExtra(c, map[string]any{"recovery_outcome": recoveryOutcome(err), "recovery_started_ms": started.UnixMilli()})
}
