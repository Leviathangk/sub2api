//go:build !payback_preview

package service

const paybackPreview = false

// 先按账号、请求分组归并，再按归一化邮箱归集；不按当前分组重算历史计费。
const paybackActivitySQL = `
WITH identities AS (
 SELECT id,lower(coalesce(nullif(trim(credentials->>'email'),''),nullif(trim(extra->>'email'),''),
              nullif(trim(extra->>'email_address'),''))) AS email,
        coalesce(credentials->>'plan_type',extra->>'plan_type','') AS plan,status,schedulable,deleted_at
 FROM accounts
), current_accounts AS (
 SELECT DISTINCT ON(email) email,plan,status,schedulable FROM identities
 WHERE deleted_at IS NULL AND email IS NOT NULL ORDER BY email,id DESC
), amounts AS (
 SELECT account_id,group_id,count(*) AS requests,sum(total_cost) AS standard,sum(actual_cost) AS billed,
        sum(rate_multiplier) AS rates
 FROM usage_logs WHERE actual_cost>0 GROUP BY account_id,group_id
), by_email AS (
 SELECT i.email,u.group_id,sum(u.requests) AS requests,sum(u.standard) AS standard,sum(u.billed) AS billed,
        coalesce(sum(u.billed)/nullif(sum(u.standard),0),sum(u.rates)/sum(u.requests)) AS multiplier
 FROM amounts u JOIN identities i ON i.id=u.account_id WHERE i.email IS NOT NULL GROUP BY i.email,u.group_id
)
SELECT coalesce(c.email,u.email) AS email,c.plan,c.status,c.schedulable,g.name AS group_name,
       u.multiplier,u.requests,u.standard,u.billed,u.group_id
FROM current_accounts c FULL JOIN by_email u ON u.email=c.email LEFT JOIN groups g ON g.id=u.group_id`
