package admin

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestLifecycleRequiresAdminSession(t *testing.T) {
	for _, tc := range []struct {
		name, method, role string
		actor              int64
		fullAccess         bool
		creatorID          int64
		want               int
	}{
		{"scoped admin api key", "admin_api_key", "admin", 1, false, 0, 403},
		{"full access admin api key", "admin_api_key", "admin", 0, true, 2, 400},
		{"full access key without creator", "admin_api_key", "admin", 0, true, 0, 403},
		{"jwt user", "jwt", "user", 1, false, 0, 403},
		{"jwt admin without actor", "jwt", "admin", 0, false, 0, 403},
		{"jwt admin", "jwt", "admin", 1, false, 0, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(w)
			c.Request = httptest.NewRequest("PUT", "/api/v1/admin/cost-ledger/account-payback/accounts/1/lifecycle", strings.NewReader(`{"action":"invalidate"}`))
			c.Set("auth_method", tc.method)
			c.Set(string(middleware.ContextKeyUserRole), tc.role)
			c.Set(string(middleware.ContextKeyUser), middleware.AuthSubject{UserID: tc.actor})
			if tc.fullAccess {
				c.Request = c.Request.WithContext(adminaccess.WithPrincipal(c.Request.Context(), &adminaccess.Principal{
					CreatorID: tc.creatorID, Policy: adminaccess.Policy{FullAccess: true},
				}))
			}
			new(CostLedgerHandler).ChangeLifecycle(c)
			require.Equal(t, tc.want, w.Code)
		})
	}
}
