# 项目结构与代码阅读路线

> 核对基线：`pxczxn` 分支，2026-12-11。本文描述仓库当前目录和源码组织；文件数量、业务覆盖率及部署拓扑不作为架构结论。

## 1. 仓库总览

| 路径 | 工程 / 目录职责 | 关键入口或说明 |
|---|---|---|
| [xingyu-server](../../xingyu-server/) | Java 服务端 Maven 多模块工程 | [聚合 POM](../../xingyu-server/pom.xml) |
| [xingyu-web](../../xingyu-web/) | React 社区用户端 | [package.json](../../xingyu-web/package.json)、[main.tsx](../../xingyu-web/src/main.tsx) |
| [xingyu-admin](../../xingyu-admin/) | Vue 管理与运营端 | [package.json](../../xingyu-admin/package.json)、[main.ts](../../xingyu-admin/src/main.ts) |
| [xingyu-uniapp](../../xingyu-uniapp/) | uni-app 移动端工程 | [pages.json](../../xingyu-uniapp/pages.json)、[main.js](../../xingyu-uniapp/main.js) |
| [sql](../../sql/) | 数据库版本迁移脚本 | [README](../../sql/README.md)；当前迁移序列已到 V074，执行规则以该文档为准 |
| [scripts](../../scripts/) | 被版本控制的数据库/开发辅助脚本 | [迁移辅助脚本](../../scripts/ci-apply-migrations.sh)；脚本名称不代表它已由 CI 自动调用 |
| [docs](../) | 项目工程、设计、审计和运维文档 | 当前代码导航位于 [docs/codebase](./)；产品能力见 [产品功能总表](../product/FEATURES.md)，部署要求见 [部署与运维手册](../operations/DEPLOYMENT.md) |
| [maintenance](../../maintenance/) | 维护记录、历史脚本与对账资料 | 与常规数据库迁移分开理解 |
| [.github/workflows](../../.github/workflows/) | GitHub Actions 工作流 | 当前分别维护 Web、Admin、Server 工作流 |

根目录没有统一的 Maven/Gradle/npm workspace 配置。三个前端/后端工程分别维护自己的依赖和构建入口。不要把仓库根目录视为一个可直接执行 `npm install` 的单体前端工程。

## 2. 服务端结构

服务端聚合入口：[xingyu-server/pom.xml](../../xingyu-server/pom.xml)。根 POM 聚合 6 个一级模块；其中 infra、core、api 是 Maven 子聚合模块。

| 一级模块 | 子模块 | 主要职责（按依赖与源码组织概括） |
|---|---|---|
| `xingyu-common` | — | 公共模型、统一响应、异常、通用契约和基础类型 |
| `xingyu-infra` | `xingyu-db`、`xingyu-redis`、`xingyu-oss`、`xingyu-websocket`、`xingyu-sms`、`xingyu-push`、`xingyu-pay`、`xingyu-wechat`、`xingyu-social`、`xingyu-crypto`、`xingyu-mail` | 数据库、缓存、对象存储、实时通信、短信、推送、支付、微信、社交平台、加密和邮件等基础设施适配 |
| `xingyu-core` | `xingyu-system`、`xingyu-file`、`xingyu-gen`、`xingyu-auth`、`xingyu-community`、`xingyu-platform` | 系统管理、文件、代码生成、认证、社区领域和共享平台能力 |
| `xingyu-api` | `xingyu-admin-api`、`xingyu-community-api` | 管理端与社区端 HTTP API 入口 |
| `xingyu-job` | — | Quartz 定时任务模块 |
| `xingyu-starter` | — | 应用启动、配置组装、依赖汇总和可执行 JAR 打包 |

### 2.1 服务端入口与包内分层

- 启动类：[XingyuHubApplication](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/XingyuHubApplication.java)。常规启动时运行 Spring Boot；识别到 bootstrap 运维命令时转交命令入口，不启动 Web 应用。
- API 层：Controller 接收请求、解析参数与身份上下文、组织响应。管理 API 与社区 API 分开维护。
- 业务层：Service 组织业务用例、状态流转和事务边界。
- 持久层：Mapper/Mapper XML 承担数据库访问与条件更新。
- 领域模型：Entity、DTO、VO、枚举和契约分别表达持久化模型、输入输出和共享规则。
- 基础设施：通过 infra 模块连接数据库、Redis、对象存储、WebSocket、支付等外部能力。

以上是代码阅读时的常见职责划分，不代表所有模块严格遵循无反向依赖的教科书式分层。部分基础设施模块存在对 core/system 的依赖，具体边界以 POM 为准。

## 3. 用户端 Web 结构

入口链路：

```text
src/main.tsx
  └─ app/App.tsx
       ├─ React Router（router/routes.tsx）
       └─ AppProviders
            ├─ AuthProvider
            ├─ ChatSocketProvider
            └─ NotificationToastProvider
```

主要目录：

| 路径 | 职责 |
|---|---|
| `src/features/` | 按业务领域组织页面、组件和领域状态；当前包含文章、认证、聊天、消息、发现、星系、活动、个人资料、创作空间等领域 |
| `src/api/` | HTTP API 客户端和按领域组织的请求封装 |
| `src/app/` | 应用根组件和全局 Provider |
| `src/router/` | React Router 路由定义 |
| `src/components/` | 跨领域共享 UI 组件 |
| `src/layouts/` | 页面布局和外层框架 |
| `src/lib/` | 通用工具和基础设施封装 |
| `src/styles/` | 全局样式与设计基础 |
| `src/assets/`、`public/` | 静态资源 |

路径别名 `@/` 指向 `src/`，以 [tsconfig](../../xingyu-web/tsconfig.json) 和 [Vite 配置](../../xingyu-web/vite.config.ts) 为准。路由、页面清单和功能状态应以后续 Web 专项审计为准；本文件不把目录存在等同于功能完整。

## 4. 管理端 Admin 结构

入口链路：

```text
src/main.ts
  ├─ createApp(App.vue)
  ├─ Pinia + persisted-state
  ├─ Vue Router
  ├─ Naive UI
  └─ initCryptoRuntime() / site config
```

主要目录：

| 路径 | 职责 |
|---|---|
| `src/views/` | 管理页面，按 community、system、monitor、log、message、org、tool 等领域组织 |
| `src/api/` | 管理端 API 请求封装 |
| `src/router/` | 静态路由、权限守卫和服务端菜单动态路由合并 |
| `src/stores/` | Pinia 状态管理 |
| `src/layout/` | 管理端页面框架 |
| `src/utils/` | 请求、加密、格式化等工具 |
| `src/components/` | 可复用管理组件 |
| `src/styles/` | 全局样式与主题 |

管理端侧栏/静态路由并非完全由后端菜单生成：前端有静态路由，服务端菜单用于补充动态路由及权限信息。不要将“动态菜单”误解为全部页面均由数据库配置。

## 5. uni-app 结构

入口文件为 `main.js` 与 `App.vue`，页面注册在 `pages.json`，平台构建配置在 `manifest.json`。

当前 pages.json 注册 10 个页面，底部 tabBar 为消息、通讯录、我的。该工程以 Vue 3、uni-app 和 uview-plus 为基础，但目前仍是历史消息端原型：App 登录 API 已停用，私聊/群聊请求指向旧管理端兼容接口，认证头和社区 API 约定不一致，WebSocket 也未迁移到当前社区消息通道。具体状态见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 6. 数据库与维护资料

- `sql/Vxxx__*.sql`：按版本顺序维护的数据库变更脚本。当前仓库迁移版本已到 V074；完整清单、执行约束和历史脚本说明见 [sql/README.md](../../sql/README.md)。
- `scripts/`：少量纳入版本控制的脚本和示例配置。真实本地凭据不应提交。
- `maintenance/reconciliation/`：历史数据/台账核对工作资料，不等同于常规 schema migration。
- `maintenance/legacy-scripts/`：遗留维护脚本，运行前必须阅读对应 README 和脚本内容。

## 7. 推荐阅读顺序

1. [根 README](../../README.md)：先了解工程组成与本地启动入口。
2. [STACK.md](./STACK.md)：确认语言、框架、依赖和工具链。
3. [ARCHITECTURE.md](./ARCHITECTURE.md)：理解模块化单体、领域边界和核心业务链路。
4. [API.md](./API.md)：按控制器和路由族查找后端接口入口。
5. [INTEGRATIONS.md](./INTEGRATIONS.md)：追踪认证、缓存、消息、外部服务等集成。
6. [TESTING.md](./TESTING.md)：了解各工程的测试入口和历史验证边界。
7. [CONCERNS.md](./CONCERNS.md)：查看已知风险与待处理事项。
8. [数据库数据字典](../../sql/DATA-DICTIONARY.md)：按领域查表和迁移来源。

## 8. 维护约定

- 目录职责变化时更新本文件；功能页面清单变化不应只靠目录统计推断。
- Maven 模块新增/删除时，以根 POM 和子聚合 POM 为准。
- SQL 迁移版本以实际文件为准，避免把旧扫描报告中的最大版本当作当前版本。
- 端口、代理、构建基础路径以各工程配置为准；生产部署信息放在部署运维文档中，不在此处猜测。
