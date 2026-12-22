# 星语社区（Xingyu Hub）

> **在线访问**：🌐 [https://pxczxn.top](https://pxczxn.top)

星语社区是一个以内容创作、阅读、社区互动与社区治理为核心的多端社区平台，采用**前后端分离 + 后端模块化单体**架构。仓库包含 Spring Boot 服务端、React 用户端、Vue 管理端，以及保留的 uni-app 旧消息端原型。

本项目由个人独立完成全栈设计与开发（产品、后端、双前端、数据库、部署运维），同时作为**个人全栈作品集项目**持续维护。

<p align="center">
  <img src="./docs/readme-assets/web-home.png" width="49%" alt="社区首页" />
  <img src="./docs/readme-assets/web-discover.png" width="49%" alt="发现与榜单" />
  <img src="./docs/readme-assets/web-moments.png" width="49%" alt="此刻动态" />
  <img src="./docs/readme-assets/admin-dashboard.png" width="49%" alt="管理运营台" />
</p>

> 本文基于 `pxczxn` 分支当前源码、配置与文档整理；具体接口契约、运行参数与部署细节以源码和对应专题文档为准。

---

## 目录

- [项目组成](#项目组成)
- [核心特性](#核心特性)
- [系统架构](#系统架构)
- [后端模块结构](#后端模块结构)
- [技术栈](#技术栈)
- [开发环境与本地启动](#开发环境与本地启动)
- [生产部署要点](#生产部署要点)
- [CI 工作流](#ci-工作流)
- [文档导航](#文档导航)
- [重要边界与已知事项](#重要边界与已知事项)

---

## 项目组成

| 目录 | 定位 | 技术方向 | 主要职责 |
|---|---|---|---|
| [xingyu-server](./xingyu-server/) | 统一服务端 | Java 21、Spring Boot 3.2.2、Maven | 提供社区 API、管理 API、Open API、WebSocket 实时消息、Quartz 定时任务与可靠事件消费 |
| [xingyu-web](./xingyu-web/) | 社区用户端 | React 19、TypeScript、Vite 8、Tailwind CSS | 承载首页内容流、发现、文章阅读、创作中心、系列、星系、动态、活动、私信、通知与个人设置 |
| [xingyu-admin](./xingyu-admin/) | 管理与运营端 | Vue 3.4、TypeScript 5.4、Vite 5、Naive UI | 承载社区内容审核、治理队列、活动/星系/话题运营、系统权限、文件配置与运行监控 |
| [xingyu-uniapp](./xingyu-uniapp/) | 移动端原型 | uni-app、Vue 3、uview-plus | 保留的旧消息端原型（认证与消息 API 尚未迁移至当前社区体系，详见[交付审计](./docs/audit/2026-12-11-uniapp-delivery-audit.md)） |
| [sql](./sql/) | 数据库迁移 | MySQL 8 SQL | 基线化迁移脚本（`V000` + 合并基线 `V001`，原 `V001`–`V076` 共 77 份历史迁移已归档至 `sql/archive/`）、数据字典与重建/诊断脚本 |
| [scripts](./scripts/) | 辅助脚本 | Shell、示例配置 | 受版本控制的全新空库迁移脚本与本地配置示例 |
| [docs](./docs/) | 工程文档 | Markdown | 架构、技术栈、API、集成、测试、部署、产品功能总表与审计报告 |
| [maintenance](./maintenance/) | 维护资料 | Markdown、Shell、MJS | 历史台账核对、遗留维护脚本与对账记录 |
| [.github/workflows](./.github/workflows/) | CI 配置 | GitHub Actions | Web、Admin、Server 三条独立工作流 |

---

## 核心特性

### 社区用户端（`xingyu-web`）

按 `src/features/` 划分为 28 个业务领域（112 个 Route 声明、93 个非测试页面 TSX）：

- **内容发现与阅读**：游客/登录态双首页信息流、发现与榜单、全站搜索、文章详情阅读、公开系列与章节阅读器。
- **创作与协作**：基于 Milkdown 的 Markdown / 富文本双模式编辑器（支持草稿私密图鉴权预览）、工作草稿与正式版本分离、送审与定时送审、回收站、系列管理、创作空间分类、协作邀请与多人草稿编辑。
- **社区互动与组织**：动态（Moments）、话题目录与详情、创作者发现、关注/粉丝、点赞/评论/收藏夹/书架、星系（生命周期与多级角色、内容合集、加入/申请/邀请/成员管理/内容推荐）、活动（报名/投稿）。
- **实时通信与通知**：单标签页共享社区 WebSocket（`/ws/community/chat`），支持心跳、重连、REST sequence 增量回补，以及通知中心与实时 Toast。
- **治理、引导与账号安全**：公告、指南、社区规则、推荐反馈、举报与申诉、新手引导、隐私/会话/屏蔽管理、API Token（Open API）、数据导出、敏感操作重新认证（含星主转让等高危操作）与账号停用/删除。
- **多端响应式体验**：桌面与移动端自适应布局，支持移动端顶栏/账户菜单、通知与私信抽屉化、动态详情 Modal 整合及指南目录横滚。

### 管理与运营端（`xingyu-admin`）

按 `src/views/` 划分为 15 个目录（42 个 Vue 文件）：

- **社区运营与治理**：内容审核队列与裁决、举报与申诉治理队列、社区用户管理与停用审核、文章/动态/系列内容资产运营、话题/活动/星系/精选/公告/指南 CMS、群聊巡查。
- **系统与组织管理**：管理员/角色/菜单、部门与岗位、字典管理、分组系统配置（支持站点 Logo 公开资源直传）、客户资料、文件与存储配置。
- **监控与审计**：运营仪表盘、在线用户、缓存与服务监控、API 访问日志、登录/操作日志、Quartz 定时任务、搜索索引健康与重建、代码生成工具。
- **全端响应式适配**：移动端侧栏抽屉、通用响应式列表组件 `AdminResponsiveTable`（小屏点击行通过 Modal 展示完整列与操作）、筛选/详情 Modal 整合及 `useChartResize` ECharts 自适应。

---

## 系统架构

服务端采用**模块化单体**架构：多个 Maven 子模块最终由 `xingyu-starter` 组装为单一 Spring Boot 进程部署，并非独立微服务集群。

```text
React Web (7777) ── /api/v1 & /ws ─────────┐
                                           │
Vue Admin (7778) ── /api, /druid & /ws ────┼──> Spring Boot Starter (7779)
                                           │       ├─ Admin API      (/api/v1/admin/**)
uni-app (旧原型) ── 旧兼容接口 / /ws/message ─┘       ├─ Community API  (/api/v1/**)
                                                   ├─ Open API       (/api/v1/open/**)
                                                   ├─ Core 领域服务 / Infra 基础设施适配
                                                   ├─ MySQL 8 (业务表 / Outbox / Quartz)
                                                   ├─ Redis (缓存 / Sa-Token 会话)
                                                   ├─ WebSocket (/ws/community/chat)
                                                   └─ Quartz 定时任务 & 可靠事件消费者
```

关键设计约束：

- **双身份体系**：社区用户会话（`satoken` 请求头）与管理端平台账号（Sa-Token 管理端登录态）完全分离；Open API（`/api/v1/open/**`）使用独立 `Authorization` Token 与 scope 校验。
- **草稿、送审与发布分离**：编辑草稿（`WorkingDraft`）采用 `lock_version` 乐观并发控制；送审时冻结为不可变正式版本（`FormalRevision`）；审核批准后由 `PublicationService` 更新发布指针。公开阅读经由 `ArticleAccessService` / `AccessPolicy` 统一判定。
- **定时发布语义**：定时任务到期后触发的是草稿送审流程，而非跳过审核直接公开发布。
- **可靠事件 Outbox 与租约恢复**：轮询默认 5 秒、批次 20、认领租约 30 秒，支持过期租约回收与 `lease_until` fencing；处理器仍需按 at-least-once 语义保证幂等。
- **管理端响应加密（XYC1）**：基于 ECDH + HKDF + AES-256-GCM 封装管理端响应；社区接口排除在外，且请求体解密尚未实现（当前缺会话头时为 fail-open 降级明文）。
- **文件上传与媒体可见性隔离**：公开站点资源（如站点 Logo）经 `/sys/file/upload/public-image` 归档至 `public/{category}/yyyy/MM/dd/` 并通过 `/api/v1/media/public/{id}` 匿名访问；上传内容统一经过魔数校验（含 WebP 头部检测），本地存储读写共用当前启用的存储根目录解析；私信附件强制归属与用途校验，非安全图片下载强制 `Content-Disposition: attachment` 与 `X-Content-Type-Options: nosniff`；私密文章发布时不会将草稿图提升为公开。

---

## 后端模块结构

聚合入口为 [xingyu-server/pom.xml](./xingyu-server/pom.xml)，包含 6 个一级模块：

| 一级模块 | 子模块 | 职责 |
|---|---|---|
| `xingyu-common` | — | 公共模型、统一响应、异常、访问策略与通用契约 |
| `xingyu-infra` | `db`、`redis`、`oss`、`websocket`、`sms`、`push`、`pay`、`wechat`、`social`、`crypto`、`mail` | 数据存储、缓存、实时通信、加密及第三方服务适配 |
| `xingyu-core` | `system`、`file`、`gen`、`auth`、`community`、`platform` | 系统管理、文件、代码生成、认证、社区领域与可靠事件等平台能力 |
| `xingyu-api` | `xingyu-admin-api`、`xingyu-community-api` | 管理端与社区端 HTTP Controller，前缀由 `ApiPrefixConfig` 自动挂载 |
| `xingyu-job` | — | Quartz 定时任务 |
| `xingyu-starter` | — | 启动类（`XingyuHubApplication` / `BootstrapMain`）、配置组装与可执行 JAR 打包 |

> 注：当前部分 `infra` 模块（如 `pay`、`push`、`sms`、`social`、`wechat`）存在对 `core/system` 的依赖，分层并非严格单向。

---

## 技术栈

| 工程 | 运行时 / 语言 | 核心框架与关键依赖 |
|---|---|---|
| **xingyu-server** | Java 21、Maven | Spring Boot 3.2.2、MyBatis-Plus 3.5.5、Sa-Token 1.37.0、Druid 1.2.23、MySQL 8、Redis、Quartz、Hutool 5.8.25、EasyExcel 3.3.3、Lombok 1.18.30 |
| **xingyu-web** | Node.js >= 22.12、TypeScript 5.3 | React 19、React Router 7、Vite 8、Tailwind CSS 3、Radix UI、Lucide React、Milkdown、remark/rehype/unified、dnd-kit、Vitest 3、ESLint 9、Prettier 3 |
| **xingyu-admin** | Node.js、TypeScript 5.4.5 | Vue 3.4、Vue Router 4、Vite 5、Naive UI 2.37、Pinia 2.1、Axios 1.6、ECharts 6、xterm 6、jsencrypt |
| **xingyu-uniapp** | JavaScript / Vue 3 | uni-app、uview-plus 3.3.36、crypto-js 4.2.0（HBuilderX 工作流，无标准 npm scripts） |

根目录**不是**统一的 npm/Maven workspace；三个前后端工程各自独立安装依赖与构建。

---

## 开发环境与本地启动

### 1. 环境准备

- **服务端**：JDK 21、Maven、MySQL 8、Redis
- **用户端 Web**：Node.js >= 22.12、npm
- **管理端 Admin**：Node.js、npm
- **移动端 uni-app**：HBuilderX（如需打开旧原型）

### 2. 数据库与迁移

应用默认在 `dev` / `prod` / `test` 配置中**关闭**启动时自动迁移（`xingyu.schema.migration.enabled: false`）。

- 当前顶层活跃迁移文件为 **`V000__schema_migration.sql` 与合并基线 `V001__xingyu_baseline_schema_and_seed.sql`**（原 `V001`–`V076` 共 77 份历史迁移已按序合并并归档至 `sql/archive/`），后续新增迁移请从 `V002__描述.sql` 开始。
- 全新空库可使用 [scripts/ci-apply-migrations.sh](./scripts/ci-apply-migrations.sh)（脚本会拒绝 `xingyu_hub` 与非空库，仅适用于全新空库）。
- 执行任何迁移或重建脚本前，请务必阅读 [SQL 迁移说明](./sql/README.md)。

### 3. 启动服务端（`xingyu-server`）

默认激活 `dev` profile，监听端口 **`7779`**。数据库凭据通过环境变量或被 Git 忽略的本地配置提供（参考 `scripts/local-db.properties.example`）。

```bash
cd xingyu-server
mvn -pl xingyu-starter -am clean package
java -jar xingyu-starter/target/xingyu-starter-1.0.0.jar
```

开发模式仅运行单元/定向测试示例：

```bash
mvn -pl xingyu-core/xingyu-community -Dtest='XxxTest' test
```

> 后端全量集成测试依赖独立测试库 `xingyu_hub_test` 与测试 Redis DB，运行前请阅读 [测试说明](./docs/codebase/TESTING.md)。

### 4. 启动用户端 Web（`xingyu-web`）

开发服务器监听端口 **`7777`**，默认将 `/api/v1` 和 `/ws` 代理到 `127.0.0.1:7779`。

```bash
cd xingyu-web
npm ci
npm run dev
```

常用校验与构建命令：

```bash
npm run typecheck      # TypeScript 类型检查
npm run lint           # ESLint 检查
npm run format:check   # Prettier 格式检查
npm test               # Vitest 测试
npm run build          # tsc --noEmit && vite build
npm run check:bundle   # 产物体积预算检查
```

### 5. 启动管理端 Admin（`xingyu-admin`）

开发服务器监听端口 **`7778`**，构建基础路径固定为 **`/pxczxn-admin/`**，默认将 `/api`、`/druid`、`/ws` 代理到 `localhost:7779`。

```bash
cd xingyu-admin
npm ci
npm run dev
```

常用校验与构建命令：

```bash
npm run type-check     # vue-tsc 类型检查
npm run test:audit     # Node 内置审计测试
npm run build          # Vite 构建（不包含类型检查，需单独执行 type-check）
```

### 6. 打开移动端原型（`xingyu-uniapp`）

使用 HBuilderX 打开 `xingyu-uniapp/` 目录。页面注册见 [pages.json](./xingyu-uniapp/pages.json)，平台参数见 [manifest.json](./xingyu-uniapp/manifest.json)。该工程未声明标准 npm scripts，请勿照搬 Web/Admin 的 npm 启动方式。

---

## 生产部署要点

完整流程与 Bootstrap CLI（首次管理员授权等）见 [部署与运维手册](./docs/operations/DEPLOYMENT.md)。

- **服务端**（`--spring.profiles.active=prod`）：默认绑定 `127.0.0.1:7779`（可通过 `SERVER_ADDRESS` 覆盖）；必须显式提供 `DB_URL`、`DB_USERNAME`、`DB_PASSWORD`、`REDIS_DATABASE`（生产默认无回退值，缺失即拒绝启动），以及按需配置 `REDIS_HOST`、`REDIS_PORT`、`REDIS_PASSWORD`、`XINGYU_COMMUNITY_PUBLIC_BASE_URL`、`XINGYU_CORS_ALLOWED_ORIGINS`（同域部署留空）。
- **静态产物路径**：
  - `xingyu-web/dist/` 部署到站点根目录（资源引用 `/assets/*`）。
  - `xingyu-admin/dist/` 必须部署到站点根下 `pxczxn-admin/` 目录。
- **反向代理要点**：配置 SPA `try_files` 回退、`/api/` 反代至后端 `7779`、`/ws/` 反代并透传 `Upgrade` / `Connection` 请求头。
- **健康检查**：`GET http://127.0.0.1:7779/api/v1/health`（应用级存活响应 `status=UP`，不检查 MySQL/Redis 深度连通性）。
- **线上参考**：生产环境即 [https://pxczxn.top](https://pxczxn.top)（Nginx + systemd + Let's Encrypt，ICP 备案：浙ICP备2026115896号）。

---

## CI 工作流

仓库维护三条独立 GitHub Actions 工作流（均支持 `workflow_dispatch`）：

| 工作流 | 触发路径 | 主要步骤 |
|---|---|---|
| [ci-web.yml](./.github/workflows/ci-web.yml) | `xingyu-web/**` | Node 22、`npm ci`、typecheck、lint、format:check、Vitest、build、bundle budget |
| [ci-admin.yml](./.github/workflows/ci-admin.yml) | `xingyu-admin/**` | Node 24、`npm ci`、vue-tsc、test:audit、Vite build |
| [ci-server.yml](./.github/workflows/ci-server.yml) | `xingyu-server/**`、`sql/**`、`scripts/**` | JDK 21、MySQL 8、Redis 7、测试库重建、Maven 全量测试 |

> 注意：`ci-server.yml` 当前与 `sql/rebuild-test-db.sh`、`application-test.yml` 在 `TEST_REDIS_DB`（DB 7 vs 允许范围 9–15）上存在已知配置不一致，详见[测试说明](./docs/codebase/TESTING.md)。

---

## 文档导航

| 类别 | 文档 | 说明 |
|---|---|---|
| 工程与架构 | [项目结构](./docs/codebase/STRUCTURE.md) | 仓库目录、工程入口与推荐阅读顺序 |
| | [技术栈](./docs/codebase/STACK.md) | 运行时、框架、依赖与工具链 |
| | [系统架构](./docs/codebase/ARCHITECTURE.md) | 模块化单体、文章创作审核发布链路与设计约束 |
| | [API 总览](./docs/codebase/API.md) | 社区端 / 管理端 / Open API 路由族与认证边界 |
| | [集成说明](./docs/codebase/INTEGRATIONS.md) | 认证、XYC1 加密、WebSocket、存储与可靠事件 |
| | [测试说明](./docs/codebase/TESTING.md) | CI 配置、测试入口、隔离策略与历史基线 |
| | [风险与待办](./docs/codebase/CONCERNS.md) | 已知风险、技术债与安全/性能关注点 |
| 数据库 | [数据库迁移说明](./sql/README.md) | 迁移版本、执行约束与重建脚本安全边界 |
| | [数据库数据字典](./sql/DATA-DICTIONARY.md) | 表级业务用途、关键关联与版本索引 |
| 产品与运维 | [产品功能总表](./docs/product/FEATURES.md) | Web / Admin / uni-app 功能域与交付状态 |
| | [部署与运维手册](./docs/operations/DEPLOYMENT.md) | 生产配置、迁移顺序、Bootstrap CLI 与反代要求 |
| | [交接文档 (2026-12-14)](./docs/HANDOVER-2026-12-14.md) | 近期发布产物、修复清单与上线检查表状态 |
| 专项审计 | [Web 路由审计](./docs/audit/2026-12-11-web-route-audit.md) | 用户端路由与认证边界 |
| | [Web 品牌文案审计](./docs/audit/2026-12-11-web-brand-copy-audit.md) | 页面文案与品牌规范差异 |
| | [Admin 页面与权限审计](./docs/audit/2026-12-11-admin-route-permission-audit.md) | 管理端路由、静态菜单与权限边界 |
| | [uni-app 交付状态审计](./docs/audit/2026-12-11-uniapp-delivery-audit.md) | 移动端旧原型现状与发行阻碍 |

---

## 重要边界与已知事项

- Web、Admin、uni-app 是三个独立前端工程，并非统一 workspace。
- `uni-app` 目前为历史消息端原型，仍指向旧 App 认证和旧管理端兼容聊天接口，不可视为已交付移动端。
- 后端定时发布任务当前到期后进入送审流程，而非直接跳过审核发布。
- 前端隐藏菜单或按钮不构成安全边界；最终权限与资源归属由服务端拦截器及 Service 层校验。
- 请勿将真实数据库凭据、私钥、令牌或本地配置文件提交到 Git。

---

## 版本与维护

本 README 于 2026-12-23 基于 `pxczxn` 分支源码与配置更新（数据库迁移已合并为 `V000` + `V001` 基线，原 `V001`–`V076` 归档于 `sql/archive/`），同步双端响应式适配与文件上传安全改造。若工程入口、模块边界、启动命令、迁移版本或配置发生变更，请同步更新本文件及 `docs/codebase/` 下对应文档。
