---
name: sub2api-cost-ledger
description: Manage the Sub2API cost accounting purchase ledger (成本核算采购台账). Use when the user asks to add, view, update, delete, or renew procurement cost items, record what was bought, quantity and total price, or run cost ledger commands. Triggers include 录入采购成本、记一笔成本、记采购台账、新增成本项、修改成本项、删除成本项、查看采购台账、补充续费成本.
---

# Sub2API Cost Ledger

Use the bundled CLI in TokenPool root instead of ad hoc SQL or direct database writes.

```bash
python3 scripts/sub2api_cost_ledger.py <command> [options]
```

Default mode calls LisaHost through SSH and the server-side scoped admin key. For local development use `--local` (uses `127.0.0.1:8080` and `deploy/.env.dev.local`, no production data).

## Workflow

1. Parse the user's request into: category, quantity, total CNY, purchase/renewal date (default today), cycle days (default 30), optional detail. Project base name is auto-generated from plan/category (quantity is stored separately and combined by the front end as `<name> × <quantity>`); pass `--name` only when the user explicitly asks for a custom base name.
2. For `account` category also collect `plan_type` (`plus` / `prolite`) and optional account ID range or list. Do not guess account IDs.
3. Run the write command **without** `--yes` first. It only previews; read the auto-calculated unit price and binding summary back to the user.
4. After the user confirms, rerun the same command with `--yes`.
5. Run `list` (or inspect the command output) to verify the item was written.

Never calculate the unit price as the authoritative value: the API/front end calculates `amount_cny / quantity` and the CLI displays it. Do not directly edit PostgreSQL.

## Commands

Add procurement or renewal:

```bash
python3 scripts/sub2api_cost_ledger.py add \
  --category account \
  --quantity 40 \
  --amount-cny 404 \
  --cycle-days 30 \
  --purchased-at 2026-12-22 \
  --plan-type plus \
  --account-range 38-77 \
  --detail "续费/采购备注"
```

Add non-account cost (no `plan_type` / account binding):

```bash
python3 scripts/sub2api_cost_ledger.py add \
  --category proxy \
  --quantity 10 \
  --amount-cny 198.01 \
  --cycle-days 30
```

Other commands:

```bash
python3 scripts/sub2api_cost_ledger.py list
python3 scripts/sub2api_cost_ledger.py update --id 3 --amount-cny 420 --yes
python3 scripts/sub2api_cost_ledger.py delete --id 3 --yes
python3 scripts/sub2api_cost_ledger.py settings
```

Use local test mode by adding `--local` to any command. Do not print, copy, or commit server key files.

## Field Hints

| User wording | CLI |
|---|---|
| 项目名称 | 默认只存基础名称（如 `Plus`、`静态住宅代理 IP`），页面组合为 `名称 × 数量`；`--name` 可显式覆盖基础名 |
| 多少个 | `--quantity` |
| 一共多少钱 | `--amount-cny` |
| 今天 / 某天买的、续费 | `--purchased-at YYYY-MM-DD` |
| 账号规格 Plus / Pro 100 | `--plan-type plus` / `prolite` |
| 账号 ID 范围或列表 | `--account-range 38-77` or `--account-ids 38,39` |
| 摊销周期，未说默认 30 天 | `--cycle-days` |

Account items may be saved before account IDs are known; they show “未绑定账号” and do not participate in batch production calculation until bound.
