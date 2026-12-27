package admin

import (
	"log"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
)

// GetWeeklyUsage 先幂等结算 7d 已满的周实际用量，再返回台账。
func (h *CostLedgerHandler) GetWeeklyUsage(c *gin.Context) {
	if adminaccess.RestrictedFromContext(c.Request.Context()) != nil {
		response.Forbidden(c, "仅限管理员访问")
		return
	}
	ctx := c.Request.Context()
	if _, err := h.service.SettleWeeklyUsage(ctx); err != nil {
		log.Printf("结算周实际用量失败: %v", err)
		response.InternalError(c, "读取周实际用量失败")
		return
	}
	rows, err := h.service.ListWeeklyUsage(ctx, service.WeeklyUsageFilter{
		Platform: c.Query("platform"),
		PlanType: c.Query("plan_type"),
	})
	if err != nil {
		log.Printf("读取周实际用量失败: %v", err)
		response.InternalError(c, "读取周实际用量失败")
		return
	}
	response.Success(c, rows)
}
