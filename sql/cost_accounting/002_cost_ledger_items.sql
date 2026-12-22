-- 成本核算采购成本项（PostgreSQL 15+）
CREATE TABLE IF NOT EXISTS cost_ledger_items (
    id                 BIGSERIAL PRIMARY KEY,
    legacy_id          VARCHAR(100),
    category           VARCHAR(20) NOT NULL,
    name               VARCHAR(200) NOT NULL,
    detail             TEXT NOT NULL DEFAULT '',
    amount_cny         NUMERIC(14, 2) NOT NULL,
    quantity           INTEGER NOT NULL DEFAULT 1,
    cycle_days         INTEGER NOT NULL DEFAULT 30,
    purchased_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    plan_type          VARCHAR(20),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_cost_ledger_items_category
        CHECK (category IN ('account', 'proxy', 'server', 'domain', 'other')),
    CONSTRAINT chk_cost_ledger_items_name_nonempty
        CHECK (btrim(name) <> ''),
    CONSTRAINT chk_cost_ledger_items_amount_positive
        CHECK (amount_cny > 0),
    CONSTRAINT chk_cost_ledger_items_quantity_positive
        CHECK (quantity > 0),
    CONSTRAINT chk_cost_ledger_items_cycle_positive
        CHECK (cycle_days > 0),
    CONSTRAINT chk_cost_ledger_items_plan_type
        CHECK (plan_type IS NULL OR plan_type IN ('plus', 'prolite')),
    CONSTRAINT chk_cost_ledger_items_account_plan
        CHECK (
            (category = 'account' AND plan_type IS NOT NULL)
            OR (category <> 'account' AND plan_type IS NULL)
        )
);

COMMENT ON TABLE cost_ledger_items IS '成本核算采购成本项表（账号批次或基础设施支出）';
COMMENT ON COLUMN cost_ledger_items.id IS '采购项主键';
COMMENT ON COLUMN cost_ledger_items.legacy_id IS '旧浏览器 localStorage 台账 ID，用于一次性导入去重；新数据为空';
COMMENT ON COLUMN cost_ledger_items.category IS '成本类别：account 账号、proxy 代理、server 服务器、domain 域名、other 其他';
COMMENT ON COLUMN cost_ledger_items.name IS '采购项名称';
COMMENT ON COLUMN cost_ledger_items.detail IS '采购明细备注，例如单价或费用说明';
COMMENT ON COLUMN cost_ledger_items.amount_cny IS '采购总支出（人民币元），不是单价';
COMMENT ON COLUMN cost_ledger_items.quantity IS '采购数量；账号批次用于月度理论产出计算';
COMMENT ON COLUMN cost_ledger_items.cycle_days IS '摊销周期（天）';
COMMENT ON COLUMN cost_ledger_items.purchased_at IS '采购或续费发生时间，用于区分同一账号的首次采购与多次续费';
COMMENT ON COLUMN cost_ledger_items.plan_type IS '账号规格：plus 表示 Plus，prolite 表示 Pro 100；非账号项为空';
COMMENT ON COLUMN cost_ledger_items.created_at IS '创建时间';
COMMENT ON COLUMN cost_ledger_items.updated_at IS '最后更新时间';
COMMENT ON COLUMN cost_ledger_items.created_by_user_id IS '创建人用户 ID';
COMMENT ON COLUMN cost_ledger_items.updated_by_user_id IS '最后修改人用户 ID';

-- 旧台账导入幂等：同一 legacy_id 只允许存在一条；新台账 legacy_id 为空不受限制
CREATE UNIQUE INDEX IF NOT EXISTS uq_cost_ledger_items_legacy_id
    ON cost_ledger_items (legacy_id)
    WHERE legacy_id IS NOT NULL;

-- 按成本类别过滤采购项
CREATE INDEX IF NOT EXISTS idx_cost_ledger_items_category
    ON cost_ledger_items (category);

-- 按采购时间查看台账、区分首次采购和续费记录
CREATE INDEX IF NOT EXISTS idx_cost_ledger_items_purchased_at
    ON cost_ledger_items (purchased_at DESC, id DESC);
