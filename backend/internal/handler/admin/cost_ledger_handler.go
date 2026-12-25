package admin

import (
	"errors"
	"log"
	"net/http"
	"strconv"

	"github.com/Wei-Shaw/sub2api/internal/pkg/adminaccess"
	"github.com/Wei-Shaw/sub2api/internal/pkg/response"
	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
)

type CostLedgerHandler struct {
	service *service.CostLedgerService
}

func NewCostLedgerHandler(costLedgerService *service.CostLedgerService) *CostLedgerHandler {
	return &CostLedgerHandler{service: costLedgerService}
}

func (h *CostLedgerHandler) Get(c *gin.Context) {
	ledger, err := h.service.Get(c.Request.Context())
	if err != nil {
		writeCostLedgerError(c, "读取成本台账失败", err)
		return
	}
	response.Success(c, ledger)
}

func (h *CostLedgerHandler) GetAccountPayback(c *gin.Context) {
	snapshot, err := h.service.GetAccountPayback(c.Request.Context())
	if err != nil {
		log.Printf("读取账号回本数据失败: %v", err)
		response.InternalError(c, "读取账号回本数据失败")
		return
	}
	response.Success(c, snapshot)
}

func (h *CostLedgerHandler) CreateAccountCost(c *gin.Context) {
	var input service.AccountCostEntryInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	entry, err := h.service.CreateAccountCostEntry(c.Request.Context(), &input)
	if err != nil {
		writeAccountCostError(c, "新增账号成本记录失败", err)
		return
	}
	response.Success(c, entry)
}

func (h *CostLedgerHandler) UpdateAccountCost(c *gin.Context) {
	id, ok := parseCostLedgerID(c)
	if !ok {
		return
	}
	var input service.AccountCostEntryInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	entry, err := h.service.UpdateAccountCostEntry(c.Request.Context(), id, &input)
	if err != nil {
		writeAccountCostError(c, "修改账号成本记录失败", err)
		return
	}
	response.Success(c, entry)
}

func (h *CostLedgerHandler) DeleteAccountCost(c *gin.Context) {
	id, ok := parseCostLedgerID(c)
	if !ok {
		return
	}
	if err := h.service.DeleteAccountCostEntry(c.Request.Context(), id); err != nil {
		writeAccountCostError(c, "删除账号成本记录失败", err)
		return
	}
	response.Success(c, gin.H{"id": id, "message": "账号成本记录已删除"})
}
func (h *CostLedgerHandler) CreateItem(c *gin.Context) {
	var input service.CostLedgerItemInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	item, err := h.service.CreateItem(c.Request.Context(), &input, costLedgerActorUserID(c))
	if err != nil {
		writeCostLedgerError(c, "新增采购项失败", err)
		return
	}
	response.Success(c, item)
}

func (h *CostLedgerHandler) UpdateItem(c *gin.Context) {
	id, ok := parseCostLedgerID(c)
	if !ok {
		return
	}
	var input service.CostLedgerItemInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	item, err := h.service.UpdateItem(c.Request.Context(), id, &input, costLedgerActorUserID(c))
	if err != nil {
		writeCostLedgerError(c, "修改采购项失败", err)
		return
	}
	response.Success(c, item)
}

func (h *CostLedgerHandler) DeleteItem(c *gin.Context) {
	id, ok := parseCostLedgerID(c)
	if !ok {
		return
	}
	if err := h.service.DeleteItem(c.Request.Context(), id); err != nil {
		writeCostLedgerError(c, "删除采购项失败", err)
		return
	}
	response.Success(c, gin.H{"id": id, "message": "采购项已删除"})
}

func (h *CostLedgerHandler) UpdateSettings(c *gin.Context) {
	var input service.CostLedgerSettingsInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	settings, err := h.service.UpdateSettings(c.Request.Context(), &input, costLedgerActorUserID(c))
	if err != nil {
		writeCostLedgerError(c, "修改成本台账设置失败", err)
		return
	}
	response.Success(c, settings)
}

func (h *CostLedgerHandler) Import(c *gin.Context) {
	var input service.CostLedgerImportInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数格式错误")
		return
	}
	result, err := h.service.Import(c.Request.Context(), &input, costLedgerActorUserID(c))
	if err != nil {
		writeCostLedgerError(c, "导入成本台账失败", err)
		return
	}
	response.Success(c, result)
}

func parseCostLedgerID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		response.BadRequest(c, "采购项 ID 无效")
		return 0, false
	}
	return id, true
}

func costLedgerActorUserID(c *gin.Context) *int64 {
	subject, ok := middleware.GetAuthSubjectFromContext(c)
	if !ok || subject.UserID <= 0 {
		return nil
	}
	id := subject.UserID
	return &id
}

func writeAccountCostError(c *gin.Context, fallback string, err error) {
	switch {
	case errors.Is(err, service.ErrAccountCostLedgerValidation):
		response.BadRequest(c, err.Error())
	case errors.Is(err, service.ErrAccountCostLedgerNotFound):
		response.NotFound(c, err.Error())
	default:
		log.Printf("%s: %v", fallback, err)
		response.InternalError(c, fallback)
	}
}
func writeCostLedgerError(c *gin.Context, fallback string, err error) {
	switch {
	case errors.Is(err, service.ErrCostLedgerValidation):
		response.BadRequest(c, err.Error())
	case errors.Is(err, service.ErrCostLedgerConflict):
		response.Error(c, http.StatusConflict, err.Error())
	case errors.Is(err, service.ErrCostLedgerNotFound):
		response.NotFound(c, err.Error())
	default:
		log.Printf("%s: %v", fallback, err)
		response.InternalError(c, fallback)
	}
}

func (h *CostLedgerHandler) ChangeLifecycle(c *gin.Context) {
	actor := costLedgerActorUserID(c)
	// 现有全功能管理 Key 与下架脚本同级，允许调用生命周期接口；仍受路由的 stepUpAuth 门控。
	fullAccess := false
	if principal := adminaccess.FromContext(c.Request.Context()); principal != nil && principal.Policy.FullAccess && principal.CreatorID > 0 {
		fullAccess = true
		if actor == nil {
			creatorID := principal.CreatorID
			actor = &creatorID
		}
	}
	role, _ := middleware.GetUserRoleFromContext(c)
	if actor == nil || (!fullAccess && (role != service.RoleAdmin || c.GetString("auth_method") != "jwt")) {
		response.Forbidden(c, "仅限管理员登录后操作")
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	var in service.LifecycleChange
	if err != nil || id <= 0 || c.ShouldBindJSON(&in) != nil {
		response.BadRequest(c, "请检查账号、操作及原因")
		return
	}
	result, err := h.service.ChangeLifecycle(c.Request.Context(), id, *actor, in)
	switch {
	case errors.Is(err, service.ErrLifecycleConflict):
		response.Error(c, http.StatusConflict, err.Error())
	case errors.Is(err, service.ErrLifecycleInvalid), errors.Is(err, service.ErrRelistUnavailable):
		response.BadRequest(c, err.Error())
	case err != nil:
		response.InternalError(c, "操作未确认，请刷新后核对账号状态")
	default:
		response.Success(c, result)
	}
}

func (h *CostLedgerHandler) ReportMissingLogin(c *gin.Context) {
	if adminaccess.RestrictedFromContext(c.Request.Context()) == nil {
		response.Forbidden(c, "仅限授权恢复脚本")
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	var in service.MissingLoginReport
	if err != nil || id <= 0 || c.ShouldBindJSON(&in) != nil {
		response.BadRequest(c, "请检查账号及轮次")
		return
	}
	err = h.service.ReportMissingLogin(c.Request.Context(), id, in)
	switch {
	case errors.Is(err, service.ErrLifecycleConflict), errors.Is(err, service.ErrLifecycleInvalid):
		response.NotFound(c, "账号不存在或不可操作")
	case err != nil:
		response.InternalError(c, "上报失败，请刷新后核对")
	default:
		response.Success(c, gin.H{"reported": true})
	}
}
