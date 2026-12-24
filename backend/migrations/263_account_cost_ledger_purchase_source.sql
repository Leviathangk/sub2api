ALTER TABLE account_cost_ledger
    ADD COLUMN IF NOT EXISTS purchase_source VARCHAR(100) NOT NULL DEFAULT '';

COMMENT ON COLUMN account_cost_ledger.purchase_source IS '本笔买入或续费的购买来源，未填写时为空字符串，与备注独立';
