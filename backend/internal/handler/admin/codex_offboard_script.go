package admin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
)

func (h *CostLedgerHandler) PreviewCodexOffboarding(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	rows, err := h.service.PreviewCodexOffboarding(c.Request.Context())
	if err != nil {
		writeOffboardError(c, err)
		return
	}
	response.Success(c, gin.H{"items": rows})
}

func (h *CostLedgerHandler) ConfirmCodexOffboarding(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	var in struct {
		Snapshot string `json:"snapshot"`
		Reason   string `json:"reason"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(c.Writer, c.Request.Body, 1024))
	dec.DisallowUnknownFields()
	if err != nil || id <= 0 || c.ContentType() != "application/json" || dec.Decode(&in) != nil || dec.Decode(new(any)) != io.EOF || in.Reason != "revoked" || len(in.Snapshot) != 64 {
		response.BadRequest(c, "仅允许确认指定撤销账号的原始预览")
		return
	}
	result, err := h.service.ConfirmCodexOffboarding(c.Request.Context(), id, in.Snapshot)
	if err != nil {
		writeOffboardError(c, err)
		return
	}
	response.Success(c, result)
}

func writeOffboardError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, service.ErrOffboardPermission):
		response.Forbidden(c, "需要已授权的全功能管理密钥")
	case errors.Is(err, service.ErrLifecycleConflict):
		response.Error(c, http.StatusConflict, "账号或预览已变化，请重新核对")
	case errors.Is(err, service.ErrLifecycleInvalid):
		response.BadRequest(c, "下架参数无效")
	default:
		response.InternalError(c, "下架结果未确认，请先核对，不要重试")
	}
}
