-- 不把导入时间伪装成购入时间；新账号先占位，后补价格。
ALTER TABLE account_cost_ledger
    ALTER COLUMN purchased_at DROP NOT NULL,
    ALTER COLUMN purchase_price_cny SET DEFAULT 0;
COMMENT ON COLUMN account_cost_ledger.purchased_at IS '购入或续费日期，未确认时为空';
COMMENT ON COLUMN account_cost_ledger.purchase_price_cny IS '本次账号成本（人民币）；0 或历史空值表示待补价，不参与利润判断';
