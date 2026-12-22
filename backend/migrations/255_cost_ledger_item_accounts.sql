-- 成本核算采购项与账号的归属关系（PostgreSQL 15+）
CREATE TABLE IF NOT EXISTS cost_ledger_item_accounts (
    item_id    BIGINT NOT NULL REFERENCES cost_ledger_items(id) ON DELETE CASCADE,
    account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (item_id, account_id)
);

COMMENT ON TABLE cost_ledger_item_accounts IS '采购项与 sub2api 账号的精确归属关系表；同一账号可关联多个采购项（首购、续费）';
COMMENT ON COLUMN cost_ledger_item_accounts.item_id IS '所属采购项 ID';
COMMENT ON COLUMN cost_ledger_item_accounts.account_id IS '对应的 sub2api 账号 ID';
COMMENT ON COLUMN cost_ledger_item_accounts.created_at IS '关联创建时间';

-- 按账号查询首购和续费记录
CREATE INDEX IF NOT EXISTS idx_cost_ledger_item_accounts_account_id
    ON cost_ledger_item_accounts (account_id);
