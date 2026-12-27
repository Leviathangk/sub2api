package routes

import (
	"github.com/Wei-Shaw/sub2api/internal/handler"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/gin-gonic/gin"
)

func registerCostLedgerRoutes(admin *gin.RouterGroup, h *handler.Handlers, stepUpAuth middleware.StepUpAuthMiddleware) {
	admin.GET("/openai/accounts/:id/subscription-expiry", h.Admin.OpenAIOAuth.SubscriptionExpiry)
	admin.POST("/accounts/:id/recovery-outcome", h.Admin.CostLedger.ReportMissingLogin)
	admin.GET("/codex-offboarding", h.Admin.CostLedger.PreviewCodexOffboarding)
	admin.GET("/weekly-usage", h.Admin.CostLedger.GetWeeklyUsage)
	admin.POST("/codex-offboarding/:id/confirm", gin.HandlerFunc(stepUpAuth), h.Admin.CostLedger.ConfirmCodexOffboarding)
	costLedger := admin.Group("/cost-ledger")
	{
		costLedger.GET("", h.Admin.CostLedger.Get)
		costLedger.POST("/items", h.Admin.CostLedger.CreateItem)
		costLedger.PUT("/items/:id", h.Admin.CostLedger.UpdateItem)
		costLedger.DELETE("/items/:id", h.Admin.CostLedger.DeleteItem)
		costLedger.PUT("/settings", h.Admin.CostLedger.UpdateSettings)
		costLedger.POST("/import", h.Admin.CostLedger.Import)
		costLedger.GET("/account-payback", h.Admin.CostLedger.GetAccountPayback)
		costLedger.PUT("/account-payback/accounts/:id/lifecycle", gin.HandlerFunc(stepUpAuth), h.Admin.CostLedger.ChangeLifecycle)
		costLedger.POST("/account-payback/costs", h.Admin.CostLedger.CreateAccountCost)
		costLedger.PUT("/account-payback/costs/:id", h.Admin.CostLedger.UpdateAccountCost)
		costLedger.DELETE("/account-payback/costs/:id", h.Admin.CostLedger.DeleteAccountCost)
	}
}
