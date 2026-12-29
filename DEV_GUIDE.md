# sub2api 项目开发指南

> 本文档记录项目环境配置、常见坑点和注意事项，供 Claude Code 和团队成员参考。

## 一、项目基本信息

| 项目 | 说明 |
|------|------|
| **上游仓库** | Wei-Shaw/sub2api |
| **Fork 仓库** | bayma888/sub2api-bmai |
| **技术栈** | Go 后端 (Ent ORM + Gin) + Vue3 前端 (pnpm) |
| **数据库** | PostgreSQL 16 + Redis |
| **包管理** | 后端: go modules, 前端: **pnpm**（不是 npm） |

## 二、本地环境配置

### PostgreSQL 16 (Windows 服务)

| 配置项 | 值 |
|--------|-----|
| 端口 | 5432 |
| psql 路径 | `C:\Program Files\PostgreSQL\16\bin\psql.exe` |
| pg_hba.conf | `C:\Program Files\PostgreSQL\16\data\pg_hba.conf` |
| 数据库凭据 | user=`sub2api`, password=`sub2api`, dbname=`sub2api` |
| 超级用户 | user=`postgres`, password=`postgres` |

### Redis

| 配置项 | 值 |
|--------|-----|
| 端口 | 6379 |
| 密码 | 无 |

### 开发工具

```bash
# golangci-lint（CI 用 v2.13，本地建议装同一版以免版本差异带来的噪音）
go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.13

# pnpm (前端包管理)
npm install -g pnpm
```

## 三、本地全栈开发标准流程

> 原则：本地前端只连本地后端，本地后端只连本地 PostgreSQL/Redis；本地测试数据独立，不使用线上数据、线上管理员凭据或线上临时令牌。本地关闭验证码只在 debug 模式生效。

### 1. 首次准备

- macOS 使用 Podman：`brew install podman`；首次运行脚本会自动执行 `podman machine init --cpus 2 --memory 4096 --disk-size 30` 并启动，也可以手动执行 `podman machine init --now` / `podman machine start`；
- 确认 `go` 和 `pnpm` 可用；
- 本地环境文件由脚本首次运行时生成：`deploy/.env.dev.local`（权限 600、已 gitignore），包含随机本地数据库/Redis 密码、本地 JWT 密钥和本地测试管理员；
- 如果 Podman 拉取 Docker Hub 镜像失败，可先从可用镜像源拉取并打成本地名标签：
  ```bash
  podman pull docker.1panel.live/library/postgres:18-alpine
  podman tag docker.1panel.live/library/postgres:18-alpine postgres:18-alpine
  podman pull docker.1panel.live/library/redis:8-alpine
  podman tag docker.1panel.live/library/redis:8-alpine redis:8-alpine
  ```

### 2. 启动（TokenPool 根目录，两个终端）

终端 A：启动本地 PostgreSQL + Redis + Go 后端（`127.0.0.1:8080`）

```bash
python3 scripts/dev_sub2api.py backend
```

终端 B：启动本地 Vite 前端（`127.0.0.1:3000`，`/api` 代理到本地后端）

```bash
python3 scripts/dev_sub2api.py frontend
```

浏览器打开 `http://127.0.0.1:3000`，本地测试账号为 `dev@local.test / dev123456`（仅本地数据库有效，以 `deploy/.env.dev.local` 为准）。

本地后端以 `SERVER_MODE=debug` 运行并开启 `TURNSTILE_DEV_BYPASS=true`，本地登录不校验 Turnstile；**线上是 release 模式，始终强制校验，不受影响**。

### 3. 验证改动

- 改 Go 后端：终端 A `Ctrl-C` 后重新执行 `python3 scripts/dev_sub2api.py backend`，请求直接打到本地 `127.0.0.1:8080`；
- 改前端：保存后 Vite 热更新，页面通过代理访问本地后端；
- 仅改公开前端页面（如 `/docs`，路由 `requiresAuth: false`）时可只启动 Vite 预览（`python3 scripts/dev_sub2api.py frontend`），不必启动本地后端和 Podman；验证完停止该进程，需要时再执行 `python3 scripts/dev_sub2api.py stop`；
- 后端单元测试：`cd sub2api/backend && go test -tags=unit ./...`；
- 本地依赖只使用 `127.0.0.1:15432`（PostgreSQL）和 `127.0.0.1:16379`（Redis）；`.env.dev.local`、`backend/data/`、`deploy/postgres_data/`、`deploy/redis_data/` 均已忽略。

### 4. 停止与重置

```bash
python3 scripts/dev_sub2api.py stop   # 停止本地 PostgreSQL/Redis 容器
python3 scripts/dev_sub2api.py reset  # 停止并清空本地库/本地后端数据，下次启动自动重建本地管理员
podman machine stop                   # 开发/上线结束且本机无后续开发任务时执行，停止虚拟机释放内存
```

开发验收完成并部署到 LisaHost 后，若本机暂无后续开发任务，统一执行 `python3 scripts/dev_sub2api.py stop && podman machine stop` 收尾，不让本地容器和 Podman 虚拟机（默认 4 GiB 内存）常驻占用资源。

不要提交 `deploy/.env.dev.local`、`backend/data/`；不要把本地前端代理到线上后端，也不要往本地塞线上管理员会话。

### 5. 本地验收通过后上线

本地验证通过、跑完单测和构建后，按 TokenPool 文档 [本地开发到上线标准流程](../docs/services/sub2api/deploy.md#本地开发到上线标准流程) 执行：检查 `custom/main` 工作区干净并提交 → 用户当轮确认后推送远程 → `python3 scripts/deploy_sub2api.py --server lisahost --dry-run` 预演 → `python3 scripts/deploy_sub2api.py --server lisahost` 部署 → 线上健康/页面/Turnstile 验收。本地 debug 和 `TURNSTILE_DEV_BYPASS` 不会进入线上，禁止线上开启绕过。

## 四、CI/CD 流水线

### GitHub Actions Workflows

| Workflow | 触发条件 | 检查内容 |
|----------|----------|----------|
| **backend-ci.yml** | push, pull_request | 单元测试 + 集成测试 + golangci-lint v2.13 |
| **security-scan.yml** | push, pull_request, 每周一 | govulncheck + gosec + pnpm audit |
| **release.yml** | tag `v*` | 构建发布（PR 不触发） |

### CI 要求

- Go 版本必须是 **1.27.5**：三个 workflow 都用 `go-version-file: backend/go.mod` 取版本，随后硬断言 `go version | grep -q 'go1.27.5'`。升级 Go 时要同时改 `backend/go.mod`、`backend-ci.yml`（两处）、`release.yml`、`security-scan.yml` 里的这句断言，**以及三个 Dockerfile 里的 Go 构建镜像**（`Dockerfile` / `deploy/Dockerfile` 的 `ARG GOLANG_IMAGE`、`backend/Dockerfile` 的 `FROM golang:`）。前者漏了 CI 会在版本校验步骤直接失败；**后者漏了 CI 不会报，而是等到有人用这些 Dockerfile 构建时才失败**（`go.mod requires go >= X (running Y; GOTOOLCHAIN=local)`）。
- 前端使用 `pnpm install --frozen-lockfile`，必须提交 `pnpm-lock.yaml`

### 本地测试命令

```bash
# 后端单元测试
cd backend && go test -tags=unit ./...

# 后端集成测试
cd backend && go test -tags=integration ./...

# 代码质量检查
cd backend && golangci-lint run ./...

# 前端依赖安装（必须用 pnpm）
cd frontend && pnpm install
```

## 五、常见坑点 & 解决方案

### 坑 1：pnpm-lock.yaml 必须同步提交

**问题**：`package.json` 新增依赖后，CI 的 `pnpm install --frozen-lockfile` 失败。

**原因**：上游 CI 使用 pnpm，lock 文件不同步会报错。

**解决**：
```bash
cd frontend
pnpm install  # 更新 pnpm-lock.yaml
git add pnpm-lock.yaml
git commit -m "chore: update pnpm-lock.yaml"
```

---

### 坑 2：npm 和 pnpm 的 node_modules 冲突

**问题**：之前用 npm 装过 `node_modules`，pnpm install 报 `EPERM` 错误。

**解决**：
```bash
cd frontend
rm -rf node_modules  # 或 PowerShell: Remove-Item -Recurse -Force node_modules
pnpm install
```

---

### 坑 3：PowerShell 中 bcrypt hash 的 `$` 被转义

**问题**：bcrypt hash 格式如 `$2a$10$xxx...`，PowerShell 把 `$2a` 当变量解析，导致数据丢失。

**解决**：将 SQL 写入文件，用 `psql -f` 执行：
```bash
# 错误示范（PowerShell 会吃掉 $）
psql -c "INSERT INTO users ... VALUES ('$2a$10$...')"

# 正确做法
echo "INSERT INTO users ... VALUES ('\$2a\$10\$...')" > temp.sql
psql -U sub2api -h 127.0.0.1 -d sub2api -f temp.sql
```

---

### 坑 4：psql 不支持中文路径

**问题**：`psql -f "D:\中文路径\file.sql"` 报错找不到文件。

**解决**：复制到纯英文路径再执行：
```bash
cp "D:\中文路径\file.sql" "C:\temp.sql"
psql -f "C:\temp.sql"
```

---

### 坑 5：PostgreSQL 密码重置流程

**场景**：忘记 PostgreSQL 密码。

**步骤**：
1. 修改 `C:\Program Files\PostgreSQL\16\data\pg_hba.conf`
   ```
   # 将 scram-sha-256 改为 trust
   host    all    all    127.0.0.1/32    trust
   ```
2. 重启 PostgreSQL 服务
   ```powershell
   Restart-Service postgresql-x64-16
   ```
3. 无密码登录并重置
   ```bash
   psql -U postgres -h 127.0.0.1
   ALTER USER sub2api WITH PASSWORD 'sub2api';
   ALTER USER postgres WITH PASSWORD 'postgres';
   ```
4. 改回 `scram-sha-256` 并重启

---

### 坑 6：Go interface 新增方法后 test stub 必须补全

**问题**：给 interface 新增方法后，编译报错 `does not implement interface (missing method XXX)`。

**原因**：所有测试文件中实现该 interface 的 stub/mock 都必须补上新方法。

**解决**：
```bash
# 搜索所有实现该 interface 的 struct
cd backend
grep -r "type.*Stub.*struct" internal/
grep -r "type.*Mock.*struct" internal/

# 逐一补全新方法
```

---

### 坑 7：Windows 上 psql 连 localhost 的 IPv6 问题

**问题**：psql 连 `localhost` 先尝试 IPv6 (::1)，可能报错后再回退 IPv4。

**建议**：直接用 `127.0.0.1` 代替 `localhost`。

---

### 坑 8：Windows 没有 make 命令

**问题**：CI 里用 `make test-unit`，本地 Windows 没有 make。

**解决**：直接用 Makefile 里的原始命令：
```bash
# 代替 make test-unit
go test -tags=unit ./...

# 代替 make test-integration
go test -tags=integration ./...
```

---

### 坑 9：Ent Schema 修改后必须重新生成

**问题**：修改 `ent/schema/*.go` 后，代码不生效。

**解决**：
```bash
cd backend
go generate ./ent  # 重新生成 ent 代码（json.RawMessage 字段会生成为同类型的 jsontext.Value，属预期）
git add ent/       # 生成的文件也要提交
```

---

### 坑 10：前端测试看似正常，但后端调用失败（模型映射被批量误改）

**典型现象**：
- 前端按钮点测看起来正常；
- 实际通过 API/客户端调用时返回 `Service temporarily unavailable` 或提示无可用账号；
- 常见于 OpenAI 账号（例如 Codex 模型）在批量修改后突然不可用。

**根因**：
- OpenAI 账号编辑页默认不显式展示映射规则，容易让人误以为“没映射也没关系”；
- 但在**批量修改同时选中不同平台账号**（OpenAI + Antigravity/Gemini）时，模型白名单/映射可能被跨平台策略覆盖；
- 结果是 OpenAI 账号的关键模型映射丢失或被改坏，后端选不到可用账号。

**修复方案（按优先级）**：
1. **快速修复（推荐）**：在批量修改中补回正确的透传映射（例如 `gpt-5.3-codex -> gpt-5.3-codex-spark`）。
2. **彻底重建**：删除并重新添加全部相关账号（最稳但成本高）。

**关键经验**：
- 如果某模型已被软件内置默认映射覆盖，通常不需要额外再加透传；
- 但当上游模型更新快于本仓库默认映射时，**手动批量添加透传映射**是最简单、最低风险的临时兜底方案；
- 批量操作前尽量按平台分组，不要混选不同平台账号。

---

### 坑 11：本地调试被 Turnstile 拦住

**问题**：本地 `pnpm dev` 访问 `localhost` 时，公开设置里的 Cloudflare Turnstile 已开启；localhost 不在 Turnstile 允许域名里，验证码无法通过，登录和第三方登录都没法调试。

**解决**：

1. 前端本地开发（`pnpm dev`）已自动屏蔽 Turnstile/腾讯/阿里云验证码展示和站点密钥，不需要改生产配置；需要本地调试真实验证码时设置 `VITE_DEV_KEEP_CAPTCHA=true` 恢复。
2. 后端本地调试使用 `SERVER_MODE=debug` 并设置 `TURNSTILE_DEV_BYPASS=true`（`deploy/docker-compose.dev.yml` 已默认配置），`VerifyCaptcha` / `VerifyActionCaptchaIfEnabled` 会直接放行；**release 模式始终忽略该开关，不能当生产绕过用**。
3. 直接按本文档「三、本地全栈开发标准流程」用 `python3 scripts/dev_sub2api.py backend` 和 `python3 scripts/dev_sub2api.py frontend` 启动本地全栈即可，前端会自动代理本地后端。
4. 不要把本地前端直接代理到线上后端再指望绕过验证码：线上是 `release` 模式，仍强制校验 Turnstile；本地调试必须使用本地后端 debug 模式。

---

### 坑 12：PR 提交前检查清单

提交 PR 前务必本地验证：

- [ ] `go test -tags=unit ./...` 通过
- [ ] `go test -tags=integration ./...` 通过
- [ ] `golangci-lint run ./...` 无新增问题
- [ ] `pnpm-lock.yaml` 已同步（如果改了 package.json）
- [ ] 所有 test stub 补全新接口方法（如果改了 interface）
- [ ] Ent 生成的代码已提交（如果改了 schema）

## 六、常用命令速查

### 数据库操作

```bash
# 连接数据库
psql -U sub2api -h 127.0.0.1 -d sub2api

# 查看所有用户
psql -U postgres -h 127.0.0.1 -c "\du"

# 查看所有数据库
psql -U postgres -h 127.0.0.1 -c "\l"

# 执行 SQL 文件
psql -U sub2api -h 127.0.0.1 -d sub2api -f migration.sql
```

### Git 操作

```bash
# 同步上游
git fetch upstream
git checkout main
git merge upstream/main
git push origin main

# 创建功能分支
git checkout -b feature/xxx

# Rebase 到最新 main
git fetch upstream
git rebase upstream/main
```

### 前端操作

```bash
# 安装依赖（必须用 pnpm）
cd frontend
pnpm install

# 开发服务器
pnpm dev

# 构建
pnpm build
```

### 后端操作

```bash
# 运行服务器
cd backend
go run ./cmd/server/

# 生成 Ent 代码
go generate ./ent

# 运行测试
go test -tags=unit ./...
go test -tags=integration ./...

# Lint 检查
golangci-lint run ./...
```

## 七、项目结构速览

```
sub2api-bmai/
├── backend/
│   ├── cmd/server/          # 主程序入口
│   ├── ent/                 # Ent ORM 生成代码
│   │   └── schema/          # 数据库 Schema 定义
│   ├── internal/
│   │   ├── handler/         # HTTP 处理器
│   │   ├── service/         # 业务逻辑
│   │   ├── repository/      # 数据访问层
│   │   └── server/          # 服务器配置
│   ├── migrations/          # 数据库迁移脚本
│   └── config.yaml          # 配置文件
├── frontend/
│   ├── src/
│   │   ├── api/             # API 调用
│   │   ├── components/      # Vue 组件
│   │   ├── views/           # 页面视图
│   │   ├── types/           # TypeScript 类型
│   │   └── i18n/            # 国际化
│   ├── package.json         # 依赖配置
│   └── pnpm-lock.yaml       # pnpm 锁文件（必须提交）
└── .claude/
    └── CLAUDE.md            # 本文档
```

## 八、参考资源

- [上游仓库](https://github.com/Wei-Shaw/sub2api)
- [Ent 文档](https://entgo.io/docs/getting-started)
- [Vue3 文档](https://vuejs.org/)
- [pnpm 文档](https://pnpm.io/)
