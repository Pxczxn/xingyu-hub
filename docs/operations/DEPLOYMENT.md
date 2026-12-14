# 星语部署与运维手册

> 核对基线：`pxczxn` 分支，2026-12-11。本文依据当前仓库的生产配置、Maven/Vite 工程配置、SQL 迁移脚本和 Bootstrap CLI 整理。**本文不是某台生产服务器的现状记录**：仓库未提交 Docker/Compose、Nginx、systemd、TLS 或自动部署配置，实际主机、域名解析、证书、目录、进程管理和存储凭据必须以部署环境为准。

## 1. 部署形态与工程边界

星语后端是模块化单体：多个 Maven 模块最终由 `xingyu-starter` 组装为一个 Spring Boot 应用，不是每个 Maven 模块单独部署的微服务。

生产环境可按以下职责拆分：

| 组件 | 部署产物 | 对外/内部职责 |
|---|---|---|
| Web 用户端 | `xingyu-web/dist/` | React SPA，默认站点根路径 `/` |
| Admin 管理端 | `xingyu-admin/dist/` | Vue SPA，构建基础路径固定为 `/pxczxn-admin/` |
| Server | `xingyu-server/xingyu-starter/target/xingyu-starter-1.0.0.jar` | 单个 Spring Boot 进程，生产端口 7779 |
| MySQL | 外部数据库服务 | 主要业务数据与迁移台账 |
| Redis | 外部 Redis 服务 | Session、缓存及其他运行期状态 |
| 文件存储 | 由管理端文件存储配置维护 | 文件桶、Endpoint、访问策略等不由本手册推定 |

推荐的反向代理职责映射：

| 请求路径 | 目标 |
|---|---|
| `/` | Web 静态构建目录；需支持 SPA history fallback 到 `index.html` |
| `/pxczxn-admin/` | Admin 静态构建目录；需保留该前缀并 fallback 到 Admin 的 `index.html` |
| `/api/v1/` | 反向代理到 Server 的 7779 端口 |
| `/ws/` | 反向代理到 Server 的 7779 端口，并正确转发 WebSocket Upgrade/Connection |

以上是按当前 Vite base、API 前缀和 WebSocket 注册路径整理的**路由要求**，不是仓库内已经存在的 Nginx 配置。不要把 Vite 开发服务器 7777/7778 当作生产静态站点服务器。

## 2. 版本与基础依赖

| 组件 | 仓库依据 | 部署建议/边界 |
|---|---|---|
| Java | 后端使用 Java 21；Server CI 使用 Temurin 21 | 生产使用 JDK 21 运行 |
| Maven | 多模块 Maven 工程；仓库未提供 Maven Wrapper | 构建机需安装 Maven |
| MySQL | SQL 迁移使用 MySQL 语法及 `utf8mb4_0900_ai_ci`；CI 使用 MySQL 8 | 使用 MySQL 8 兼容环境 |
| Redis | Server CI 使用 Redis 7 | 使用独立生产 Redis 实例或独立规划的 DB index |
| Node.js（Web） | `xingyu-web/package.json` 要求 `>=22.12` | Node 24 可满足 Web 要求 |
| Node.js（Admin） | Admin CI 使用 Node 24 | 建议构建机统一使用 Node 24 |
| npm | 两个前端均提交 lockfile | 使用 `npm ci`，不要用未锁定的依赖安装替代 |

生产部署不要复用开发环境的 MySQL/Redis 数据库。生产 Redis 的 `REDIS_DATABASE` 必须明确设置，不能依赖开发配置中的 DB 6 或测试配置中的 DB 7。

## 3. 构建发布产物

### 3.1 Server

在仓库的 `xingyu-server/` 目录执行：

```bash
mvn -B -pl xingyu-starter -am clean package
```

产物：

```text
xingyu-server/xingyu-starter/target/xingyu-starter-1.0.0.jar
```

- `-pl xingyu-starter -am` 会构建启动模块及其所需的 Maven 依赖模块。
- Spring Boot Maven Plugin 会执行 repackage，产出可执行 JAR。
- 发布前应结合 [测试说明](../codebase/TESTING.md) 确认测试状态。当前 Server CI 的 Redis DB 配置存在文档已记录的不一致，不能仅凭 workflow 文件存在就宣称 CI 已通过。

### 3.2 Web

在 `xingyu-web/` 目录执行：

```bash
npm ci
npm run build
```

构建输出目录：`xingyu-web/dist/`。

Web Vite 未设置自定义生产 base，按站点根路径部署。由于使用 React Router history 路由，静态服务器必须将未命中的前端页面路径 fallback 到 Web 的 `index.html`；不能把所有页面路径直接返回 404。

### 3.3 Admin

在 `xingyu-admin/` 目录执行：

```bash
npm ci
npm run type-check
npm run build
```

构建输出目录：`xingyu-admin/dist/`。

Admin 的 Vite base 固定为 `/pxczxn-admin/`。静态服务器必须按该前缀部署资源，并为 Admin history 路由配置对应的 SPA fallback。Admin 的 `build` 不代替 `type-check`。

### 3.4 uni-app

当前 `xingyu-uniapp` 是未完成社区认证与消息 API 迁移的历史消息端原型，没有标准 npm scripts，也没有专属 CI。**不要把它列为当前正式生产客户端的可交付构建产物。** 详见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 4. Server 生产配置

生产配置文件：`xingyu-server/xingyu-starter/src/main/resources/application-prod.yml`。

### 4.1 必须提供的环境变量

| 变量 | 是否必需 | 当前配置含义 |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | 必需 | 必须明确为 `prod` |
| `DB_URL` | 必需 | 完整 JDBC URL；生产配置没有默认数据库 URL |
| `DB_USERNAME` | 必需 | MySQL 应用账号 |
| `DB_PASSWORD` | 必需 | MySQL 应用账号密码 |
| `REDIS_DATABASE` | 必需 | 生产专用 Redis DB index；没有默认值 |
| `REDIS_HOST` | 可选 | 默认 `127.0.0.1` |
| `REDIS_PORT` | 可选 | 默认 `6379` |
| `REDIS_PASSWORD` | 可选 | 默认空；是否需要密码取决于 Redis 服务配置 |
| `SERVER_ADDRESS` | 可选 | 默认绑定 `127.0.0.1` |
| `XINGYU_COMMUNITY_PUBLIC_BASE_URL` | 可选 | 公开链接使用的站点根地址，当前默认值为 `https://pxczxn.top` |
| `XINGYU_CORS_ALLOWED_ORIGINS` | 按跨域部署决定 | 精确来源列表；默认空，不应使用通配符 `*` |
| `XINGYU_SCHEMA_MIGRATION_ENABLED` | 可选 | 生产 YAML 默认关闭；仅在受控迁移窗口按需开启 |
| `XINGYU_SCHEMA_MIGRATION_DIR` | 可选 | SQL 迁移目录，默认相对工作目录的 `../sql` |
| `XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD` | 应保持默认 | 默认 `false`；正常生产部署不要开启 |

建议通过 systemd EnvironmentFile、容器 Secret 或部署平台的 Secret 管理能力注入凭据；不要把生产密码写入 Git 跟踪文件、镜像层、命令历史或本手册。

### 4.2 生产 profile 的实际默认值

- Server 端口：`7779`。
- 绑定地址：`127.0.0.1`，可由 `SERVER_ADDRESS` 覆盖。若反向代理与 Server 在同一台机器，通常保持回环绑定即可。
- 数据库连接：`DB_URL`、`DB_USERNAME`、`DB_PASSWORD` 无默认值；缺失时应用无法正常启动，不会回落到开发库。
- Redis：Host/Port 有本机默认值，但 `REDIS_DATABASE` 无默认值；必须显式指定。
- `xingyu.demo-mode=false`。
- SQL monitor 与 Druid Web 监控页在生产配置中关闭。
- CORS 使用精确来源配置；空值或 `*` 不会生成跨域允许头。
- `XINGYU_COMMUNITY_PUBLIC_BASE_URL` 当前默认 `https://pxczxn.top`，域名变化时必须核对并覆盖。

如果 Web/Admin 与 API 使用同源反向代理，浏览器请求通常不需要跨域 CORS；如果前端和 API 使用不同 Origin，则必须按实际 Origin 配置 `XINGYU_CORS_ALLOWED_ORIGINS`。

## 5. 数据库迁移与上线顺序

### 5.1 当前迁移状态与开关

- 当前迁移文件为 `sql/V000__...sql` 至 `sql/V074__...sql`，共 75 个连续版本文件。
- `application-prod.yml` 将 `xingyu.schema.migration.enabled` 设置为 `false`，因此生产 Web 进程默认不会自动执行迁移。
- Server 内有 `SchemaMigrator`。受控启用 `XINGYU_SCHEMA_MIGRATION_ENABLED=true` 后，它会从文件系统读取迁移 SQL，按版本执行并校验 checksum/台账状态。
- 迁移目录默认是相对进程工作目录的 `../sql`。若使用自动迁移，必须确认该目录实际存在且包含当前版本 SQL；不要假设 SQL 文件已打包进可执行 JAR。

### 5.2 生产迁移建议流程

1. 确认目标 MySQL 实例、数据库名、账号权限和当前 `schema_migration` 台账。
2. 备份生产数据库；涉及文件存储变更时，同时确认对象存储/文件桶有可恢复备份。
3. 对照本次发布涉及的 `sql/Vxxx__*.sql`，确认版本、执行前提、数据回填和兼容性。
4. 明确采用受控的 SchemaMigrator 自动迁移，还是经过审查的人工 SQL 执行流程；不要混用两套方式。
5. 若启用 SchemaMigrator，设置 `XINGYU_SCHEMA_MIGRATION_ENABLED=true`，并把 `XINGYU_SCHEMA_MIGRATION_DIR` 指向实际 SQL 目录；迁移完成后检查台账状态与应用日志。
6. 迁移成功后，按既定发布策略将开关恢复为 `false`，再启动/滚动更新正式 Web 进程。
7. 验证关键表、索引、业务数据和主要 API；确认没有 `FAILED` 迁移记录或 checksum 不匹配。

SchemaMigrator 对已有台账记录校验 checksum，并区分 `SUCCESS`、`RECONCILED`、`FAILED`。遇到 checksum mismatch 或历史 `FAILED` 时应停止并调查，不能通过删除台账记录或改写 checksum 来绕过。

### 5.3 两个脚本的适用边界

| 脚本 | 适用范围 | 禁止误用 |
|---|---|---|
| `scripts/ci-apply-migrations.sh` | fresh-only 空数据库迁移；会拒绝含有任何表的已有数据库，并硬拒绝开发库名 `xingyu_hub` | 不用于已有生产数据库的升级 |
| `sql/rebuild-test-db.sh` / `sql/rebuild-test-db.ps1` | 固定测试库 `xingyu_hub_test` 的破坏性重建 | 不用于开发库或生产库；脚本会 DROP/CREATE 测试库并清理指定测试 Redis DB |

不要将测试重建脚本当作生产升级脚本。迁移说明见 [SQL README](../../sql/README.md)。

## 6. 首次管理员授权与 Bootstrap CLI

启动类会识别以下运维命令，并将其交给 Bootstrap CLI 执行；这些命令不启动 Web 容器：

`init`、`recover`、`revoke-recovery`、`grant-admin`。

所有命令都必须显式指定 Spring profile；缺失 profile 会在连接数据库前 fail-fast。**`grant-admin` 只允许显式的 `prod` profile。**

### 6.1 社区管理端授权：grant-admin

当前管理端社区运营权限使用已有社区账号。标准授权命令要求：

- 目标社区账号已经存在，使用其邮箱定位；
- 设置 `XINGYU_DEPLOY_SECRET`；
- 设置 `XINGYU_BOOTSTRAP_COMMUNITY_ACCOUNT` 为该社区账号邮箱；
- 显式指定 `prod` profile。

示例（变量值由部署环境安全注入，不要把真实值写入脚本）：

```bash
XINGYU_DEPLOY_SECRET=<部署密钥> \
XINGYU_BOOTSTRAP_COMMUNITY_ACCOUNT=<已有社区账号邮箱> \
java -jar xingyu-starter-1.0.0.jar grant-admin --spring.profiles.active=prod
```

该命令：
- 不创建社区账号，也不修改社区账号密码；
- 将已有社区账号授予 `admin` 角色；
- 在授权前封存 `sys_user` 中仍匹配已知默认弱口令的历史档案哈希，避免生产 Web 启动守卫拒绝启动；
- 仅允许 prod profile。

**注意：**默认口令哈希封存先于社区账号授权。如果目标邮箱不存在，命令可能在完成封存后因找不到社区账号而失败；先创建/确认社区账号，再重新执行授权命令。

### 6.2 历史平台档案初始化：init

`init` 是历史平台档案初始化，不等同于社区管理端授权。它写入 `sys_user`、`sys_user_role`、`admin_account`，不会授予社区账号的 `admin` 角色。

需要该历史初始化时，必需变量：
- `XINGYU_DEPLOY_SECRET`
- `XINGYU_BOOTSTRAP_PASSWORD`
- `XINGYU_BOOTSTRAP_USERNAME` 可选，默认 `admin`

示例：

```bash
XINGYU_DEPLOY_SECRET=<部署密钥> \
XINGYU_BOOTSTRAP_PASSWORD=<强随机口令> \
java -jar xingyu-starter-1.0.0.jar init --spring.profiles.active=prod
```

首次使用的 `XINGYU_DEPLOY_SECRET` 会以哈希写入 `system_parameter`；后续 Bootstrap 命令必须提供同一部署密钥。请将其作为长期生产 Secret 安全保管。

### 6.3 恢复命令

- `recover` 创建有时效限制的恢复管理员，需要 `XINGYU_DEPLOY_SECRET`、`XINGYU_BOOTSTRAP_PASSWORD` 和 `XINGYU_RECOVERY_REASON`。
- `revoke-recovery` 用于撤销仍有效的恢复授权，需要 `XINGYU_DEPLOY_SECRET`。
- 恢复命令属于应急操作，执行前应记录审批、原因、操作者和影响范围；恢复完成后及时撤销。

### 6.4 默认管理员口令守卫

生产 Web 启动时，`DefaultAdminPasswordGuard` 会检查 `sys_user` 是否仍使用配置中的已知默认口令。命中时 Web 进程会 fail-fast 停止启动。

- 正常流程是先完成必要的管理员授权/档案口令封存，再启动 Web。
- 不要为了启动成功而切换到 dev/test profile。
- 不要把 `XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD=true` 当作常规修复；它是明确风险下的临时应急开关，默认必须关闭。

## 7. 反向代理与文件存储检查

仓库没有提交生产 Nginx/Caddy 配置。部署时至少核对：

- Web 根路径和 Admin `/pxczxn-admin/` 的静态目录、SPA fallback 与资源 URL。
- `/api/v1/` 代理到 Server，并保留原始路径和必要请求头。
- `/ws/` 开启 WebSocket Upgrade 转发；只配置普通 HTTP proxy 不足以保证实时消息连接。
- TLS 证书、HTTPS 重定向、安全响应头、请求体大小限制和超时由实际代理层配置。
- 生产 CORS 来源与浏览器实际 Origin 一致；同源部署不需要为了方便开放通配符。
- Druid 监控页在生产配置中关闭，不应额外暴露 `/druid/`。
- `sys_file_config` 中的存储 Endpoint、Bucket、公私可见性、密钥、CORS、CDN 和生命周期策略应逐项核对；数据库里有配置记录不代表远端桶已创建或策略正确。
- 上传大小限制在生产配置中为 500MB；代理层限制不得无意中低于产品允许的上传大小，也不应盲目放大。

## 8. 发布后检查清单

- [ ] Server 使用 `prod` profile，监听地址/端口与反向代理一致。
- [ ] DB_URL、DB_USERNAME、DB_PASSWORD 和 REDIS_DATABASE 已注入，连接目标确认为生产资源。
- [ ] 生产数据库迁移版本与 `schema_migration` 台账一致，无未处置的 `FAILED` 或 checksum mismatch。
- [ ] 默认管理员口令守卫通过；未通过设置应急绕过变量来掩盖问题。
- [ ] Web 根路径静态资源可加载，刷新深层路由不会 404。
- [ ] Admin `/pxczxn-admin/` 资源和深层路由正常。
- [ ] `/api/v1/auth/captcha` 等公开 API 可经反向代理访问；社区登录、管理端登录分别验证。
- [ ] 管理端加密握手与响应解密正常。
- [ ] 社区消息 WebSocket `/ws/community/chat` 可在有效社区会话下建立连接。
- [ ] 文件上传、私有文件读取、邮件/短信等实际启用的外部服务完成真实联调。
- [ ] CORS、TLS、日志采集、备份和告警策略按生产环境验收。

应用提供 `GET /api/v1/health`（`HealthController`），返回应用级 `status=UP`，可回显请求头 `X-Request-Id`。该端点不主动检查 MySQL、Redis 或文件存储连通性，因此它只能作为轻量应用存活探测，不能单独代表依赖就绪或完整业务可用。仓库未配置 Actuator health group。

## 9. 回滚与事故处置

1. 回滚前端时，恢复上一版 Web/Admin 静态构建产物。
2. 回滚 Server 时，恢复上一版 JAR 与匹配的配置/Secret 版本。
3. 数据库迁移不保证可逆；不要仅凭存在少量 `sql/rollback/` 文件就推断所有迁移都有安全回滚脚本。
4. 若迁移已改变结构或数据，优先按事先演练过的备份恢复方案处理；不要在生产库直接删除迁移台账或手工改 checksum。
5. 文件存储若发生迁移/删除，还需单独恢复对象存储或文件桶数据。
6. Redis 保存会话和缓存状态；重启/清理前评估登录态、消息推送和业务缓存影响，不要把测试环境的 FLUSHDB 操作带到生产。

## 10. 仓库未提供的生产信息

以下内容不在当前仓库中，必须由实际部署环境补齐，不能从开发端口或历史部署记录推断：

- 生产主机、SSH 用户、部署目录、进程管理器和自动重启策略；
- Nginx/Caddy/负载均衡配置、TLS 证书和 CDN；
- 生产 MySQL/Redis 地址、库名、账号、密码和备份保留策略；
- 文件存储供应商、Endpoint、Bucket、密钥和访问策略；
- SMTP、短信供应商等第三方生产凭据；
- 日志采集、监控告警、SLO、健康探针和灾难恢复演练结果。

---

> **部署原则：先确认目标环境和备份，再迁移数据库；先完成管理员安全初始化，再开放 Web；静态资源、API、WebSocket 和文件存储分别验收。**
