package routes

import (
	"github.com/Wei-Shaw/sub2api/internal/handler"
	"github.com/gin-gonic/gin"
)

func registerCostLedgerRoutes(admin *gin.RouterGroup, h *handler.Handlers) {
	costLedger := admin.Group("/cost-ledger")
	{
		costLedger.GET("", h.Admin.CostLedger.Get)
		costLedger.POST("/items", h.Admin.CostLedger.CreateItem)
		costLedger.PUT("/items/:id", h.Admin.CostLedger.UpdateItem)
		costLedger.DELETE("/items/:id", h.Admin.CostLedger.DeleteItem)
		costLedger.PUT("/settings", h.Admin.CostLedger.UpdateSettings)
		costLedger.POST("/import", h.Admin.CostLedger.Import)
	}
}
