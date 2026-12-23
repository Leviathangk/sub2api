package admin

import (
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLifecycleRequiresAdminSession(t *testing.T) {
	for _, tc := range []struct {
		method, role string
		actor        int64
		want         int
	}{{"admin_api_key", "admin", 1, 403}, {"jwt", "user", 1, 403}, {"jwt", "admin", 0, 403}, {"jwt", "admin", 1, 400}} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("PUT", "/api/v1/admin/cost-ledger/account-payback/accounts/1/lifecycle", strings.NewReader(`{"action":"invalidate"}`))
		c.Set("auth_method", tc.method)
		c.Set(string(middleware.ContextKeyUserRole), tc.role)
		c.Set(string(middleware.ContextKeyUser), middleware.AuthSubject{UserID: tc.actor})
		new(CostLedgerHandler).ChangeLifecycle(c)
		require.Equal(t, tc.want, w.Code)
	}
}
