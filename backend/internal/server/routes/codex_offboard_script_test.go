package routes

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Wei-Shaw/sub2api/internal/handler"
	adminhandler "github.com/Wei-Shaw/sub2api/internal/handler/admin"
	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestOffboardScriptRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, tc := range []struct {
		method, body string
		full, stepUp bool
		want         int
	}{
		{"GET", "", false, false, 403},
		{"POST", `{"snapshot":"` + strings.Repeat("0", 64) + `","reason":"revoked"}`, false, false, 403},
		{"POST", `{}`, true, true, 403},
		{"POST", `{"snapshot":"` + strings.Repeat("0", 64) + `","reason":"other"}`, true, false, 400},
		{"POST", `{"snapshot":"` + strings.Repeat("0", 64) + `","reason":"revoked","proxy_id":1}`, true, false, 400},
		{"POST", `{"snapshot":"` + strings.Repeat("0", 64) + `","reason":"revoked"} {}`, true, false, 400},
	} {
		r := gin.New()
		g := r.Group("/api/v1/admin")
		gate := 0
		g.Use(func(c *gin.Context) {
			if tc.full {
				c.Set("auth_method", service.AuditAuthMethodAdminAPIKey)
				c.Request = c.Request.WithContext(adminaccess.WithPrincipal(c.Request.Context(), &adminaccess.Principal{CreatorID: 5, KeyID: "test", Policy: adminaccess.Policy{FullAccess: true}}))
			}
			c.Next()
		})
		registerCostLedgerRoutes(g, &handler.Handlers{Admin: &handler.AdminHandlers{CostLedger: adminhandler.NewCostLedgerHandler(new(service.CostLedgerService))}}, middleware.StepUpAuthMiddleware(func(c *gin.Context) {
			gate++
			if tc.stepUp {
				c.AbortWithStatus(403)
				return
			}
			c.Next()
		}))
		path := "/api/v1/admin/codex-offboarding"
		if tc.method == "POST" {
			path += "/7/confirm"
		}
		req := httptest.NewRequest(tc.method, path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		require.Equal(t, tc.want, w.Code)
		require.NotContains(t, w.Body.String(), strings.Repeat("0", 64))
		if tc.method == "POST" {
			require.Equal(t, 1, gate)
		} else {
			require.Zero(t, gate)
		}
	}
}
