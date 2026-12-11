# 星语社区（Xingyu Hub）

星语是一个以内容创作、阅读、社区互动和社区治理为核心的多端社区平台。仓库包含 Spring Boot 服务端、React 用户端、Vue 管理端，以及保留的 uni-app 旧消息端原型。

> 本 README 描述仓库当前可见的工程结构与开发入口，不代表生产环境部署验收，也不承诺各端功能完全对等。具体实现以源码和配置为准。

## 项目组成

| 工程 | 技术方向 | 主要职责 |
|---|---|---|
| [xingyu-server](./xingyu-server/) | Java 21、Spring Boot 3.2.2、Maven | 统一后端进程，提供社区与管理 API、领域服务、基础设施适配和后台任务 |
| [xingyu-web](./xingyu-web/) | React 19、TypeScript、Vite 8 | 社区用户端，承载内容发现、阅读、创作、互动、消息及个人设置等体验 |
| [xingyu-admin](./xingyu-admin/) | Vue 3、TypeScript、Vite 5、Naive UI | 管理与运营端，承载系统管理、内容审核、社区治理和运营工具 |
| [xingyu-uniapp](./xingyu-uniapp/) | uni-app、Vue 3、uview-plus | 旧消息端原型，保留消息/群聊/通讯录/资料页面；认证与消息 API 尚未迁移到当前社区体系，见交付审计 |
| [sql](./sql/) | MySQL SQL | 版本化数据库迁移脚本及数据库相关说明 |
| [docs](./docs/) | Markdown | 架构、技术栈、代码结构、测试、集成和设计文档 |
| [maintenance](./maintenance/) | 运维/维护脚本与记录 | 历史台账核对、遗留脚本等维护资料 |

后端采用**模块化单体**组织：多个 Maven 模块最终由 `xingyu-starter` 组装为一个 Spring Boot 应用，并非每个 Maven 模块独立部署的微服务。

## 开发环境

| 工程 | 环境要求 / 依赖 |
|---|---|
| 服务端 | JDK 21、Maven；MySQL、Redis |
| 用户端 | Node.js >= 22.12、npm |
| 管理端 | Node.js、npm；建议使用与仓库 lockfile 兼容的 npm 版本 |
| uni-app | HBuilderX / uni-app 对应开发工具链；工程未声明标准 npm scripts |

服务端开发配置默认使用 `dev` profile。数据库账号密码通过环境变量或仓库忽略的本地配置文件提供；不要把真实凭据提交到 Git。

## 本地启动

### 服务端

在 `xingyu-server/` 目录执行：

```bash
mvn -pl xingyu-starter -am clean package
java -jar xingyu-starter/target/xingyu-starter-1.0.0.jar
```

开发 profile 默认端口为 `7779`。启动前需准备 MySQL、Redis，并按 `application-dev.yml` 的配置机制提供数据库凭据。仓库中的 `scripts/local-db.properties.example` 是本地配置示例；复制为被 Git 忽略的本地配置后再填写真实值。

数据库 schema 自动迁移在当前配置中默认关闭。请先阅读 [SQL 迁移说明](./sql/README.md)，确认目标数据库、迁移基线和脚本适用条件后再执行迁移；不要把迁移脚本直接用于不明状态的生产库。

### 用户端 Web

在 `xingyu-web/` 目录执行：

```bash
npm ci
npm run dev
```

Vite 默认端口为 `7777`，并将 `/api/v1` 与 `/ws` 代理到本地服务端 `127.0.0.1:7779`。常用验证命令：

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run check:bundle
```

### 管理端 Admin

在 `xingyu-admin/` 目录执行：

```bash
npm ci
npm run dev
```

Vite 默认端口为 `7778`，构建基础路径为 `/pxczxn-admin/`。常用验证命令：

```bash
npm run type-check
npm run test:audit
npm run build
```

管理端 `build` 脚本本身不等于类型检查；需要时单独运行 `type-check`。

### uni-app

使用 HBuilderX 打开 `xingyu-uniapp/` 工程，根据目标平台运行或发行。页面注册见 [pages.json](./xingyu-uniapp/pages.json)，平台配置见 [manifest.json](./xingyu-uniapp/manifest.json)。该工程当前没有标准 npm scripts，不要照搬 Web/Admin 的 npm 启动方式。

## 文档导航

| 文档 | 内容 |
|---|---|
| [项目结构](./docs/codebase/STRUCTURE.md) | 仓库目录、工程入口、后端模块边界与阅读路线 |
| [技术栈](./docs/codebase/STACK.md) | 运行时、框架、主要依赖、开发工具链和命令 |
| [系统架构](./docs/codebase/ARCHITECTURE.md) | 模块化单体结构、核心业务链路、关键设计约束 |
| [API 总览](./docs/codebase/API.md) | 管理端/社区端 Controller 路由族和认证边界 |
| [集成说明](./docs/codebase/INTEGRATIONS.md) | 外部基础设施、认证、存储和消息集成 |
| [测试说明](./docs/codebase/TESTING.md) | 当前 CI 配置、测试入口和历史验证记录 |
| [部署与运维手册](./docs/operations/DEPLOYMENT.md) | 生产 profile、构建产物、数据库迁移、Bootstrap CLI 和反向代理要求 |
| [产品功能总表](./docs/product/FEATURES.md) | Web、Admin、uni-app 功能域与跨端交付状态 |
| [风险与待办](./docs/codebase/CONCERNS.md) | 已知风险、限制与后续关注事项 |
| [数据库迁移](./sql/README.md) | 迁移版本、执行约束和数据库维护脚本 |
| [数据库数据字典](./sql/DATA-DICTIONARY.md) | 表级业务用途、关键关联和版本索引 |
| [Web 路由审计](./docs/audit/2026-12-11-web-route-audit.md) | 当前 Web 路由、页面入口和认证边界 |
| [Web 品牌文案审计](./docs/audit/2026-12-11-web-brand-copy-audit.md) | 页面文案与品牌规范的差异记录 |
| [Admin 页面与权限审计](./docs/audit/2026-12-11-admin-route-permission-audit.md) | 管理端路由、静态菜单、动态路由和权限边界 |
| [uni-app 交付状态审计](./docs/audit/2026-12-11-uniapp-delivery-audit.md) | 移动端页面、认证、消息 API 与发行阻碍 |

## 重要边界

- Web、Admin、uni-app 是三个独立前端工程，不是统一的前端 workspace。
- uni-app 当前是旧消息端原型，认证和消息 API 尚未迁移，不应视为已交付移动端；不能据其页面数量推断 Web 功能覆盖率。
- 服务端后台任务随主应用进程运行；Maven 模块是代码组织边界，不代表独立部署单元。
- 开发端口、代理和 profile 默认值来自仓库配置；生产域名、反向代理、进程管理、证书和真实运行状态必须以部署环境为准。
- 测试记录可能是某次历史执行结果。除非明确标注本次执行，不应把历史通过记录理解为当前分支刚刚完成的测试。

## 版本与维护

本 README 根据 `pxczxn` 分支在 2026-12-11 的源码与配置整理。若工程入口、模块边界、启动命令或配置发生变化，应同步更新本文件及对应的 `docs/codebase/` 文档。
