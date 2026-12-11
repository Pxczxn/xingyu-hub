# 技术栈与开发工具链

> 核对基线：`pxczxn` 分支，2026-12-11。版本号优先引用仓库 manifest / POM 中的声明；声明版本不等于运行时解析结果。本文件不代表依赖漏洞扫描、生产环境验收或全量测试重跑。

## 1. 运行时与工程总览

| 工程 | 语言 / 运行时 | 框架与构建 | 关键配置 |
|---|---|---|---|
| 服务端 | Java 21 | Spring Boot 3.2.2、Maven 多模块 | 单一 starter 应用，默认 profile 为 dev |
| 用户端 Web | TypeScript、Node.js >= 22.12 | React 19、React Router 7、Vite 8 | npm 独立工程 |
| 管理端 Admin | TypeScript 5.4.5、Node.js | Vue 3.4、Vue Router 4、Vite 5 | npm 独立工程，构建 base 为 `/pxczxn-admin/` |
| 移动端 | JavaScript、Vue 3 | uni-app、uview-plus | HBuilderX/uni-app 工程；package.json 未声明 npm scripts |

仓库根目录不是统一 npm workspace。Web、Admin 分别安装依赖和运行脚本；服务端在 `xingyu-server/` 下执行 Maven 命令。

## 2. 服务端技术栈

### 2.1 核心技术

| 技术 | 仓库声明 / 用途 |
|---|---|
| Java | 21，编译 source/target 均为 21 |
| Spring Boot | 3.2.2，负责应用启动、依赖注入、Web 与配置体系 |
| Maven | 根 POM 聚合 common、infra、core、api、job、starter |
| MyBatis-Plus | 3.5.5，数据库访问与分页等能力 |
| Sa-Token | 1.37.0，登录态与权限相关能力 |
| MySQL | 关系型业务数据存储；连接池使用 Druid 1.2.23 |
| Redis | 缓存及 Sa-Token Redis 集成等用途 |
| Quartz | 定时任务能力 |
| Lombok | Java 编译期样板代码辅助 |
| Hutool / EasyExcel | 工具与 Excel 处理依赖 |

服务端并非“一个 Maven 模块对应一个服务”。最终可执行应用由 `xingyu-starter` 组装，其主类为 `top.pxczxn.xingyu.XingyuHubApplication`。

### 2.2 Maven 模块

- `xingyu-common`：公共基础与通用契约。
- `xingyu-infra`：db、redis、oss、websocket、sms、push、pay、wechat、social、crypto、mail。
- `xingyu-core`：system、file、gen、auth、community、platform。
- `xingyu-api`：admin-api、community-api。
- `xingyu-job`：Quartz 任务。
- `xingyu-starter`：应用启动与可执行 JAR 组装。

模块关系以 [服务端根 POM](../../xingyu-server/pom.xml) 和各聚合 POM 为准。当前工程存在部分 infra 模块依赖 core/system 的情况，因此不能把目录命名直接解释为严格、单向的 Clean Architecture 依赖规则。

## 3. 用户端 Web 技术栈

### 3.1 运行与 UI

- React / React DOM 19。
- TypeScript；`strict` 等编译约束见 [tsconfig](../../xingyu-web/tsconfig.json)。
- Vite 8，React 插件，开发服务器默认端口 7777。
- React Router DOM 7，使用 data router。
- Radix UI 组件基础、Lucide 图标、Tailwind CSS 3。
- Milkdown Crepe / Kit / React 用于 Markdown 编辑体验。
- remark / rehype / unified 生态用于 Markdown 内容处理。
- dnd-kit 用于拖拽交互。

### 3.2 请求与实时通信

Web API 客户端位于 `src/api/`，当前请求层使用原生 fetch 封装，不应写成 Axios。Vite 开发代理配置：

- `/api/v1` → `http://127.0.0.1:7779`
- `/ws` → `ws://127.0.0.1:7779`

应用根 Provider 当前组合认证状态、社区聊天 WebSocket 和通知 Toast。不要据此假设已接入未出现在 Provider 树中的 Query Client 或全局 Theme Provider。

## 4. 管理端 Admin 技术栈

- Vue 3.4 与 Vue Router 4。
- TypeScript 5.4.5。
- Vite 5，开发端口 7778，构建基础路径 `/pxczxn-admin/`。
- Naive UI 作为主要组件库。
- Pinia + pinia-plugin-persistedstate 负责状态管理及持久化。
- Axios 作为 HTTP 请求客户端。
- ECharts 用于图表；xterm 用于终端类界面。
- 请求运行时包含 XYC1 响应加密会话初始化逻辑，实际是否启用由服务端配置决定，详见 [ARCHITECTURE](./ARCHITECTURE.md) 与 [INTEGRATIONS](./INTEGRATIONS.md)。

开发代理将 `/api`、`/druid` 转发到本地服务端，`/ws` 使用 WebSocket 代理。

## 5. uni-app 技术栈

- Vue 3 uni-app 应用入口。
- uview-plus 3.3.36 组件库。
- crypto-js 4.2.0。
- 页面、tabBar 与全局页面样式由 `pages.json`、`App.vue` 管理。
- 平台发行参数位于 `manifest.json`。

当前 `package.json` 仅声明依赖，没有 `scripts` 字段；运行和发行应使用对应 uni-app / HBuilderX 工作流，不要给它编造 npm 命令。

## 6. 开发、质量与测试工具

### 6.1 Web

| 工具 | 用途 |
|---|---|
| TypeScript | 类型检查 |
| ESLint 9 | 代码静态检查 |
| Prettier 3 | 格式检查与格式化 |
| Vitest 3 | 单元/组件测试 |
| Testing Library | React 组件测试 |
| happy-dom | Vitest 当前配置使用的 DOM 环境 |
| Tailwind CSS 3 | 样式工具链 |

常用命令（工作目录：`xingyu-web/`）：

```bash
npm ci
npm run dev
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run check:bundle
```

### 6.2 Admin

常用命令（工作目录：`xingyu-admin/`）：

```bash
npm ci
npm run dev
npm run type-check
npm run test:audit
npm run build
```

注意：`build` 脚本执行 Vite 构建；类型检查需要单独运行 `type-check`。

### 6.3 Server

常用命令（工作目录：`xingyu-server/`）：

```bash
# 构建 starter 及其 Maven 依赖模块
mvn -pl xingyu-starter -am clean package

# 执行 starter 及其依赖模块测试
mvn -pl xingyu-starter -am test
```

服务端测试可能连接测试数据库或依赖外部服务。执行前必须阅读 [TESTING.md](./TESTING.md)，确认隔离测试库、环境变量和数据清理策略；不要在不明数据库上直接运行集成测试。

## 7. 环境配置与端口

### 7.1 开发端口

| 工程 | 默认端口 | 配置来源 |
|---|---:|---|
| Web | 7777 | [vite.config.ts](../../xingyu-web/vite.config.ts) |
| Admin | 7778 | [vite.config.ts](../../xingyu-admin/vite.config.ts) |
| Server | 7779 | [application-dev.yml](../../xingyu-server/xingyu-starter/src/main/resources/application-dev.yml) |

这些是仓库开发配置，不是对生产端口、域名、反向代理或进程管理方式的声明。

### 7.2 服务端 profile

- [application.yml](../../xingyu-server/xingyu-starter/src/main/resources/application.yml) 默认激活 `dev`。
- `dev` profile 从环境变量及可选本地 properties 加载数据库凭据；Redis 默认连接本机配置。
- `prod` profile 要求显式提供数据库连接信息，并通过环境变量配置 Redis 数据库等参数；服务默认绑定回环地址，允许通过 `SERVER_ADDRESS` 覆盖。
- schema migration 在已检查的 dev/prod 配置中均未自动启用。迁移执行方式与风险见 [SQL README](../../sql/README.md)。

不要将本地真实凭据、令牌、私钥或生产环境变量写入文档、提交记录或示例文件。

## 8. 证据与边界

本文件主要依据：

- [服务端根 POM](../../xingyu-server/pom.xml)、[starter POM](../../xingyu-server/xingyu-starter/pom.xml)
- [Web package.json](../../xingyu-web/package.json)、[Web Vite 配置](../../xingyu-web/vite.config.ts)
- [Admin package.json](../../xingyu-admin/package.json)、[Admin Vite 配置](../../xingyu-admin/vite.config.ts)
- [uni-app package.json](../../xingyu-uniapp/package.json)、[pages.json](../../xingyu-uniapp/pages.json)、[manifest.json](../../xingyu-uniapp/manifest.json)
- [服务端运行配置](../../xingyu-server/xingyu-starter/src/main/resources/application.yml)

依赖版本为声明值，未在本轮逐项解析所有传递依赖。未执行全量构建、测试、生产部署或安全扫描；历史测试记录请查看 [TESTING.md](./TESTING.md)，并留意其执行日期。
