package admin

import (
	"net/http"
	"strconv"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/gin-gonic/gin"
)

// SubscriptionExpiry 仅向完整管理员返回到期时间；不接受客户端提供的代理地址或凭据。
func (h *OpenAIOAuthHandler) SubscriptionExpiry(c *gin.Context) {
	ctx := c.Request.Context()
	if adminaccess.RestrictedFromContext(ctx) != nil {
		response.Forbidden(c, "需要完整管理权限")
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	pid, proxyErr := strconv.ParseInt(c.Query("proxy_id"), 10, 64)
	if err != nil || proxyErr != nil || id <= 0 || pid <= 0 {
		response.BadRequest(c, "请指定账号和预期代理")
		return
	}
	account, err := h.adminService.GetAccount(ctx, id)
	if err != nil {
		response.ErrorFrom(c, err)
		return
	}
	expiry, err := h.openaiOAuthService.BoundSubscriptionExpiry(ctx, account, pid)
	if err != nil {
		response.Error(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Header("Cache-Control", "no-store")
	response.Success(c, gin.H{"account_id": id, "proxy_id": pid, "active_until": expiry.UTC()})
}
