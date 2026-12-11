# 测试与验证说明

> 核对基线：`pxczxn` 分支，2026-12-11。此文档区分“当前 CI 配置”“历史确切测试记录”和“尚未验证范围”。历史通过结果不代表本次整理时重新执行过测试。

## 1. 当前 CI 工作流

仓库当前有三份独立 GitHub Actions 工作流：

| 工作流 | 触发路径 | 当前执行步骤 |
|---|---|---|
| [ci-web.yml](../../.github/workflows/ci-web.yml) | `xingyu-web/**` 与自身工作流文件 | Node 22、npm ci、typecheck、lint、format:check、Vitest、build、bundle budget |
| [ci-admin.yml](../../.github/workflows/ci-admin.yml) | `xingyu-admin/**` 与自身工作流文件 | Node 24、npm ci、vue-tsc type-check、test:audit、Vite build |
| [ci-server.yml](../../.github/workflows/ci-server.yml) | `xingyu-server/**`、`sql/**`、`scripts/**`、`.gitattributes` 与自身工作流文件 | Ubuntu 24.04、Temurin JDK 21、MySQL 8、Redis 7、重建测试库、Maven 全量测试 |

三份 workflow 均支持 workflow_dispatch。CI 的路径过滤意味着只修改未列入 paths 的文件时，不一定触发相应工作流；当前没有 uni-app 专属 CI 工作流。

### 1.1 当前 Server CI 的 Redis 配置问题

当前 `ci-server.yml` 在执行 `bash sql/rebuild-test-db.sh` 前，没有设置 `TEST_REDIS_DB`；而重建脚本要求该变量必须显式设置为 9–15，否则在执行 SQL 前 fail-fast。按当前仓库文件直接执行，CI 重建步骤存在失败条件。

此外，`application-test.yml` 将测试应用连接固定为 Redis DB 7，而重建脚本清理的是 `TEST_REDIS_DB` 指定的 9–15 之一。即使给 CI 补上变量，如果不同时调整测试 profile 或脚本，清理目标仍与应用实际使用的 Redis DB 不一致。

这是当前配置之间的真实不一致，不能把 CI 描述为已验证稳定通过。需要统一测试应用 Redis DB、重建脚本清理 DB 和 CI 环境变量，再重新运行 workflow 验证。

**工作流文件存在不等于最近一次运行成功。** 本次只核对了工作流定义，没有读取或验证最新 GitHub Actions run 状态。

## 2. 各工程测试入口

### 2.1 Web

工作目录：`xingyu-web/`

```bash
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run check:bundle
```

- 测试框架：Vitest 3、Testing Library。
- DOM 环境：当前 Vitest 配置使用 happy-dom。
- 测试文件按 `src/**/*.{test,spec}.{ts,tsx}` 规则发现。
- 常见测试对象：API client、路由守卫、认证状态、编辑器、页面组件与领域逻辑。

### 2.2 Admin

工作目录：`xingyu-admin/`

```bash
npm ci
npm run type-check
npm run test:audit
npm run build
```

- 类型检查：vue-tsc。
- `test:audit`：Node 内置 node:test，当前脚本运行 `tests/admin-data-audit.test.mjs`。
- 仓库还存在 dashboard-source 与 governance-status.logic 等其他测试文件，但它们不在当前 `test:audit` npm script 中；如需运行，应按测试文件显式执行。
- `build` 不自动等同于 `type-check`，两者需分别执行。

### 2.3 Server

工作目录：`xingyu-server/`

```bash
# 执行 starter 及其依赖模块测试
mvn -B test -Dstyle.color=never

# 定向测试示例
mvn test -Dtest=测试类名 -Dsurefire.failIfNoSpecifiedTests=false -pl xingyu-starter -am
```

后端测试包含单元测试和真实 MySQL/Redis 依赖的集成测试。定向测试使用 `-pl xingyu-starter -am` 时会一并构建所需模块，避免误用本地仓库中的旧模块 JAR。

### 2.4 uni-app

当前 `xingyu-uniapp/package.json` 未声明标准 npm test/build scripts，仓库也没有专属 CI 工作流。HBuilderX 构建、微信/其他小程序平台运行、Android/iOS 真机、WebSocket 和文件上传等需要单独安排平台验收。

## 3. 测试数据库与隔离

后端集成测试使用独立 test profile，MySQL 目标数据库为 `xingyu_hub_test`，测试账号与开发账号分离。测试前应检查：

- `TEST_DB_URL`、`TEST_DB_USERNAME`、`TEST_DB_PASSWORD` 指向隔离测试库。
- 数据库守卫确认测试连接目标，不允许误连开发库。
- schema migration 在测试 profile 中关闭，测试库结构由重建脚本准备。
- 全量测试前应重建测试库，避免搜索索引、业务种子和跨测试类数据互相污染。
- 当前 `application-test.yml` 的 Redis DB 是 7；测试库重建脚本却要求 `TEST_REDIS_DB` 在 9–15，并只清理该变量指定的 DB。两者必须先统一，不能默认脚本已经清理了测试应用实际连接的 Redis。
- 重建脚本还会 DROP/CREATE 固定测试 MySQL 数据库；执行前必须确认目标主机、MySQL 管理员凭据和 Redis DB。

重建脚本与变量要求详见 [SQL README](../../sql/README.md)。**不要在未确认连接目标时运行测试重建脚本。**

## 4. 最近有记录的历史测试基线

以下数字来自文档中保留的历史执行记录，并非 2026-12-11 当天重新运行。

| 工程 | 历史结果 | 记录时间 | 限制 |
|---|---:|---|---|
| Server | 370 tests，0 failures、0 errors、0 skipped，BUILD SUCCESS | 2026-10-29 | 当时 fresh test DB；不是当前分支最新提交的重新验证 |
| Web | 223 个测试文件 / 2617 个测试通过 | 2026-10-29 | 记录的全量测试通过；日志仍包含部分网络拒绝与 React/KaTeX 警告 |
| Admin | test:audit 5/5；另有 dashboard-source + governance-status.logic 6/6 | 2026-10-20 | 第二组不是当前 CI 的 test:audit 脚本内容 |
| uni-app | 无可引用的完整测试结果 | — | 未纳入当前 CI |

### 4.1 后端历史记录

2026-10-29 的记录包含 fresh `xingyu_hub_test` 上全量 Maven 测试通过。此前 2026-10-21 的记录还包含可靠事件租约恢复、索引链路、文章可见性一致性等定向集成测试。相关执行细节和测试类名称保留在旧记录中，但这些数字不应被描述为当前分支刚刚跑过。

### 4.2 Web/Admin 历史记录

Web 在 2026-10-29 的历史记录为 223 个测试文件、2617 个测试通过；更早的 2026-10-20 记录为 218 个文件、2536 个测试通过。历史日志指出部分测试仍出现 `ECONNREFUSED :3000`、React act 警告和 KaTeX quirks-mode 警告。测试通过不代表所有网络调用都被隔离。

Admin 在 2026-10-20 有 5 项审计测试通过，以及另外 6 项 dashboard 源码/治理逻辑测试通过。源码字符串断言只能证明指定文本存在，不能证明页面运行、权限和数据库联动正确。

## 5. 覆盖范围与质量信号

| 验证维度 | 当前仓库证据 | 本次状态 |
|---|---|---|
| Web 类型、Lint、格式、单测、构建、Bundle | ci-web.yml + npm scripts | 已核对配置，未在本轮执行 |
| Admin 类型、审计测试、构建 | ci-admin.yml + npm scripts | 已核对配置，未在本轮执行 |
| Server Maven 测试 | ci-server.yml + test profile | 已核对配置；发现 Redis DB 配置不一致，未在本轮执行 |
| SQL fresh rebuild | rebuild-test-db scripts | 已核对脚本逻辑；发现 Redis DB 配置不一致，未在本轮执行 |
| 浏览器端到端 | 项目有历史 Playwright/浏览器验证记录 | 未在本轮执行 |
| HTTP 权限/越权 | Controller、Interceptor、Sa-Token 配置及部分测试 | 未对全接口执行安全测试 |
| 事务原子性/并发 | 代码中存在事务、条件更新和 lease fencing | 未做本轮专项实验 |
| uni-app 多平台/真机 | HBuilderX 工程 | 未验证 |
| 第三方供应商 | infra 适配器和配置 | 未进行真实供应商联调 |

测试数量不等于需求覆盖率。仓库没有在本轮可引用的完整覆盖率阈值/报告；不能根据测试文件数量推断安全性或业务完整度。

## 6. 建议的验证顺序

1. 修改前先确认当前分支、工作区和目标测试环境。
2. 小范围后端逻辑优先跑对应模块单测，再跑相关集成测试。
3. 涉及数据库结构时，在隔离测试库执行迁移并核对表、索引和 checksum。
4. Web 修改至少跑受影响测试、typecheck；涉及公共组件/路由时补充相邻领域回归。
5. Admin 修改分别执行 type-check、相关 node:test 和 build。
6. 跨端接口修改同时检查 Controller、认证拦截器、Service 授权、前端请求头和响应解析。
7. 只有真实执行并记录命令、环境、commit 和结果后，才更新“最近验证结果”。

## 7. 证据入口

- [Web workflow](../../.github/workflows/ci-web.yml)
- [Admin workflow](../../.github/workflows/ci-admin.yml)
- [Server workflow](../../.github/workflows/ci-server.yml)
- [Web package.json](../../xingyu-web/package.json)
- [Admin package.json](../../xingyu-admin/package.json)
- [Server test profile](../../xingyu-server/xingyu-starter/src/test/resources/application-test.yml)
- [TestDatabaseGuard](../../xingyu-server/xingyu-starter/src/test/java/top/pxczxn/xingyu/TestDatabaseGuard.java)
- [测试库重建脚本](../../sql/rebuild-test-db.sh)
- [迁移说明](../../sql/README.md)
