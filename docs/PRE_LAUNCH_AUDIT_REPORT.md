# 星语社区（xingyu-hub）上线前审计报告

> **审计对象**：`d:/Coding/project/xingyu-hub`（单仓：`xingyu-server` / `xingyu-web` / `xingyu-admin` / `sql`）
> **审计基线**：分支 `pxczxn`（HEAD `1d5bb08`）+ 工作区未提交改动；`docs/PRE_LAUNCH_CHECKLIST.md` 为基准清单
> **审计时间**：2026-12-14
> **审计方式**：静态代码审阅 + 本地实跑验证（编译 / 打包 / 类型检查 / 全量单测 / 构建 / 干净库迁移回放 / 数据库现状比对）
> **审计原则**：不修改业务代码；不输出任何密码、密钥、PIN 的真实值；所有结论附可复现证据

---

## 0. 结论摘要

**最终结论：No-Go（不具备上线条件）。**

本轮共确认 **7 项阻塞上线**、**12 项需修复**、**12 项建议优化**、**11 项需人工确认**。其中 4 项阻塞项为**实跑复现**（非推断）：

| 阻塞项 | 实跑证据 | 影响 |
| :--- | :--- | :--- |
| 后端全量测试失败且中断 | `mvn test` → `Failures: 1, Errors: 1`，`BUILD FAILURE`，`xingyu-job/api/admin-api/community-api/starter` 全部 `SKIPPED` | 24 个模块只跑到第 21 个，**全部 Controller 与集成测试从未执行** |
| Web 全量单测大面积失败 | `npx vitest run` → `312 failed / 2579 passed (2891)`，`57 failed / 263` 文件 | CI `npm test` 必红，无法判断回归 |
| 首屏体积预算击穿 | `npm run check:bundle` → `213.38 kB > 200.00 kB`（`106.7%`）`Bundle budget FAILED` | CI `ci-web.yml` 必红 |
| 迁移台账与真实库结构不一致 | 开发库 `schema_migration` 仅到 `061`，但 `galaxy.status` / `galaxy_member.role=AUTHOR` / `galaxy_audit_log` 等 V075/V076 产物均已存在 | 迁移器一旦启用即重放 V062–V076 → 重复列报错 → 台账 `FAILED` → 后续启动被拒 |

另有 3 项阻塞属于**发布卫生与生产配置**（分支落后 71 commits、`application.yml` 默认 `dev` profile、默认口令组合陷阱），均可静态确认。

> 说明：`xingyu-admin` 的 `npm run build` 在本机因 esbuild 临时文件权限（`Access is denied`）中断，属 Windows 环境问题而非代码问题，已归入「需人工确认」要求在 CI/干净环境复核。

---

## 1. 阻塞上线（P0，必须全部清零）

### B-01 发布基线与远端脱节：落后 71 个提交 + 68 项未提交改动

| 项 | 内容 |
| :--- | :--- |
| **位置** | 仓库根 `.git`；工作区 43 个文件改动（`+1177 / -4087`） |
| **证据** | `git rev-list --left-right --count pxczxn@{upstream}...HEAD` → `71  0`；`git status --short` → 68 条（含 `dump.rdb`、`sql/V075`、`sql/V076`、新增 galaxy 服务包、`xingyu-web/src/features/galaxies/workbench/` 等） |
| **风险** | ① 发布包由「旧基线 + 未提交改动」构成，无法定位发布点、无法回滚；② 远端 71 个提交中可能已含线上热修，本地重写同一处会造成覆盖；③ 大量被删除的评审/设计文档（`docs/audit/*`、`重构/*.md`、`发现页布局规划.md`）与新增代码混在同一工作区，误提交概率高 |
| **修复建议** | ① `git fetch pxczxn` 后先看 `git log --oneline HEAD..pxczxn/pxczxn`，逐条确认「需合入 / 已废弃」；② 以远端为基线 `rebase`（或 `merge --no-ff`）后**重新跑全套门禁**；③ 把 V075/V076 与新 galaxy 代码拆成独立提交，删除类改动单独一个提交；④ 打 `release/2026-12` 标签 |
| **验证方式** | `git rev-list --left-right --count pxczxn@{upstream}...HEAD` → `0  0`；`git status --short` → 仅剩预期文件；`git tag -l "release/*"` 有值 |

---

### B-02 后端全量测试失败，且在 `xingyu-community` 中断，后 6 个模块未执行

| 项 | 内容 |
| :--- | :--- |
| **位置** | `xingyu-core/xingyu-community/src/test/java/.../CommunityAccountMailLogRedactionTest.java:140`<br>`xingyu-core/xingyu-community/src/test/java/.../CommunityAccountPublicUrlMailTest.java:79` |
| **证据（实跑）** | `mvn -o -B test` → `Tests run: 236, Failures: 1, Errors: 1`，`BUILD FAILURE`；Reactor 中 `Xingyu Community FAILURE`，`Xingyu Job / API / Admin API / Community API / Starter` 均 `SKIPPED` |
| **失败详情** | ① `passwordResetFailureLogsDoNotContainRawTokenOrLink:140`：期望日志含 `password reset mail not sent`，实际为空串 → 代码侧日志文案已变更，测试未同步（**断言漂移**）<br>② `passwordResetAndVerificationLinksUsePublicOrigin:79`：`NullPointerException`，`StringRedisTemplate.opsForValue()` 返回 `null` → `mock(StringRedisTemplate.class)` 未打桩，属**测试自身缺陷**（Mockito 不做深度打桩） |
| **风险** | ① 唯一对外暴露的 `starter` 模块与其下全部 Controller、鉴权、事务、集成测试**完全没有跑**，等于上线前没有回归证据；② 两个失败均为确定性失败（纯 Mock 单测，不依赖数据库/网络），CI 上必然同样红 |
| **修复建议** | ① 对齐日志文案：确认代码实际 `log` 语句，若有意改名则同步测试断言（**不要为了过测试改回文案**）；② `CommunityAccountPublicUrlMailTest` 改用 `mock(StringRedisTemplate.class, RETURNS_DEEP_STUBS)` 或显式 `when(redis.opsForValue()).thenReturn(valueOps)`；③ 修完后必须确认 24 个模块全绿，而不是只看 `xingyu-community` |
| **验证方式** | `cd xingyu-server && mvn -B test` → `BUILD SUCCESS`，Reactor 24 个模块无 `SKIPPED`/`FAILURE`；`grep -r "Failures: [1-9]" */target/surefire-reports` 无结果 |

---

### B-03 Web 全量单测 312 条失败（57 个文件），CI 必红

| 项 | 内容 |
| :--- | :--- |
| **位置** | 典型：`xingyu-web/src/features/studio/pages/studio-page.test.tsx:276`、`:287` |
| **证据（实跑）** | `npx vitest run` → `Test Files 57 failed | 206 passed (263)`，`Tests 312 failed | 2579 passed (2891)`；单文件复跑 `studio-page.test.tsx` → `5 failed | 10 passed (15)`，**可确定性复现** |
| **失败形态** | ① 真实断言漂移：`getByRole("link", { name: /写新文章/ })` 找不到目标（页面结构/文案已改，测试未同步）；② `Test timed out in 5000ms`（异步等待策略不足 + 本机 Windows 环境慢） |
| **风险** | ① `ci-web.yml` 的 `npm test` 必红，门禁无法通过；② 312 条失败中混有真实回归与超时噪声，**无法区分**，等于测试失去信号价值；③ 与 `docs/codebase/CONCERNS.md` 记录的「2536 条通过」相比已明显劣化，说明历史漂移未收口 |
| **修复建议** | ① 先按文件分组统计，把「超时」与「找不到元素」分开处理；② 超时类：`vitest.config.ts` 设 `testTimeout: 15000`，并把 `findBy*` 等待改为显式 `waitFor`；③ 断言类：逐个对照页面现状更新选择器/文案（**改测试不改 UI 语义**）；④ 修完后把 `npm test` 纳入 pre-push，避免再次漂移 |
| **验证方式** | `cd xingyu-web && npx vitest run` → `Test Files 263 passed`、`Tests 2891 passed`、`0 failed` |

---

### B-04 首屏体积预算击穿，CI bundle 门禁必红

| 项 | 内容 |
| :--- | :--- |
| **位置** | `xingyu-web/scripts/check-bundle-budget.mjs`；预算常量 `200 kB gzip`；CI：`.github/workflows/ci-web.yml` 最后一步 `npm run check:bundle` |
| **证据（实跑）** | `npm run check:bundle` → `TOTAL raw 761013 gzip 218504`，`budget 200.00 kB gzip — used 106.7 %`，`FAIL first paint gzip 213.38 kB exceeds the 200.00 kB budget`；`Bundle budget FAILED (1 problem)` |
| **放大项** | `EditorPage-LXZP1TbC.js 1,088.71 kB`（gzip 341.93 kB）、`article-markdown-BCECXEIc.js 324.44 kB`、`index-2yRvoxpP.js 473.24 kB`（gzip 139.76 kB，进首屏） |
| **风险** | 首屏 gzip 超预算 13.4 kB；弱网首屏明显变慢；CI 无法通过 |
| **修复建议** | ① 把 `index` 入口中的重型依赖（`@milkdown/*`、`pinyin-pro`、`highlight.js`）改为按需动态 `import()`；② 编辑器相关（Milkdown）确保只在 `EditorPage` 路由分块内出现；③ 若预算本身需上调，必须写明理由（首屏资源清单 + 实测 LCP），不能为过门禁直接改数字 |
| **验证方式** | `npm run check:bundle` → `Bundle budget OK`；`npm run build` 后人工核对 `dist/assets` 首屏清单与 gzip 合计 |

---

### B-05 数据库迁移台账与真实库结构不一致（V061 vs 实际已含 V075/V076）

| 项 | 内容 |
| :--- | :--- |
| **位置** | `sql/schema_migration`（台账表）、`sql/V062`–`V076`、`xingyu-server/xingyu-infra/xingyu-db/src/main/java/.../SchemaMigrator.java` |
| **证据（实查开发库 `xingyu_hub`）** | 台账 `COUNT(*)=62`，`MIN=000`，`MAX=061`，无 `FAILED`/`RECONCILED` 记录；但实际结构已含 V075/V076 产物：`galaxy.status='ACTIVE'`、`galaxy.default_license='ALL_RIGHTS_RESERVED'`、`galaxy.dissolved_at`、`galaxy.group_conversation_id` 均存在；`galaxy_member` 角色已是 `OWNER=1 / AUTHOR=6`（`MEMBER` 已迁移）；`galaxy_audit_log`、`galaxy_member_ban`、`galaxy_collection`、`galaxy_content_invite`、`galaxy_todo_item` 均已创建 |
| **风险** | ① V062–V076 的 DDL 是**带外执行**的，台账未记录 → 无法证明「库里执行的就是仓库文件」（`SchemaMigrator` 的 checksum 校验完全失效）；② 任何环境一旦开启 `xingyu.schema.migration.enabled=true`（`SchemaMigrator` 默认 `matchIfMissing=true`），会从 V062 重放：`V075` 的 `ALTER TABLE galaxy ADD COLUMN status` → `Duplicate column name 'status'` → 台账写 `FAILED` → 此后每次启动抛 `Migration 075 previously failed`，**必须人工改库才能恢复**；③ 生产若按「类生产备份库」迁移，同样会踩 |
| **修复建议** | ① 生产**保持** `xingyu.schema.migration.enabled=false`，改由 DBA 按 SOP 手工执行 V062–V076；② 执行后**补录台账**（`INSERT ... ON DUPLICATE KEY UPDATE`，`version` 用 3 位补零，`status='SUCCESS'`，`checksum` 取文件 SHA-256）——`SchemaMigrator.sha256` 为该算法的直接证据；③ 或在干净库全量重建（见「已通过项 P-03」）后整体切换，避免长期台账漂移；④ V075/V076 增加回滚 SQL（删列/删表）并入库 |
| **验证方式** | `SELECT COUNT(*), MAX(version) FROM schema_migration;` 应达 `077` / `076`；`SELECT version,status FROM schema_migration WHERE status<>'SUCCESS'` 为空；在预发库把 `enabled` 临时置 `true` 启动一次，日志应为全量 `skipped` 而非重放 |

---

### B-06 `application.yml` 默认 profile 为 `dev`

| 项 | 内容 |
| :--- | :--- |
| **位置** | `xingyu-server/xingyu-starter/src/main/resources/application.yml:1-3`（全文仅 3 行：`spring.profiles.active: dev`） |
| **证据** | 该文件内容为 `spring: / profiles: / active: dev`；`项目全景分析.md` 亦记录「profile 默认 dev」 |
| **风险** | 生产启动脚本一旦漏设 `SPRING_PROFILES_ACTIVE=prod`，应用会按 **dev** 启动：`jdbc:mysql://localhost:3306/xingyu_hub`、Redis `database: 6` 无密码、**Druid 监控页 `/druid/*` 开启**、CORS `allowAnyOrigin + allowCredentials(true)`、`logging.level=debug`、SQL 监控开启。虽然 dev 数据源的 `DB_PASSWORD` 占位符会 fail-fast，但**只要环境里恰好存在 `DB_PASSWORD`（同上机部署极易发生），就会带着放宽的 CORS 与开放的监控页对外服务** |
| **修复建议** | 删除 `application.yml` 中的 `active` 默认值（保留 `application.name` 等公共项），启动脚本显式传入 `--spring.profiles.active=prod`；若希望缺省安全，可改为 `active: ${SPRING_PROFILES_ACTIVE:prod}` 并让 dev 显式指定 |
| **验证方式** | 不设 `SPRING_PROFILES_ACTIVE` 启动 → 应使用 prod 配置或直接失败；启动日志 `The following 1 profile is active: "prod"`；`curl -I http://host/druid/index.html` → 404/403 |

---

### B-07 默认口令组合陷阱：管理端建号/导入回落 `123456`，触发下次生产启动被守卫拒绝

| 项 | 内容 |
| :--- | :--- |
| **位置** | `xingyu-core/xingyu-system/src/main/java/.../service/impl/SysUserServiceImpl.java:58,122`（`DEFAULT_PASSWORD = "123456"`，`create()` 中 `StringUtils.hasText(user.getPassword()) ? ... : DEFAULT_PASSWORD`）<br>`xingyu-core/xingyu-system/src/main/java/.../excel/SysUserImportListener.java:34`（同一常量）<br>`xingyu-core/xingyu-platform/src/main/java/.../security/DefaultAdminPasswordGuard.java:126-149`（`SELECT username, password FROM sys_user WHERE password IS NOT NULL`，**扫全表**） |
| **证据** | 三处常量与扫描 SQL 可直接对读；`DefaultAdminPasswordGuard` 在命题命中时抛 `IllegalStateException("生产环境启动中止...")` |
| **风险** | 运营在后台新建归档账号时不填密码（或 Excel 导入），库里即落 `123456` 的 bcrypt。**当时能正常使用，但下一次生产重启会直接启动失败**，且报错提示的是「grant-admin」路径，与真实原因（建号未设密码）不吻合，排障成本极高；这类「延迟爆炸」故障最容易被误判为发版事故 |
| **修复建议** | ① `create()` 改为强制要求初始密码（或生成随机高熵密码并通过安全渠道下发），并置 `mustChangePassword`（`requiresPasswordChange` 机制已存在，可直接复用）；② `SysUserImportListener` 同样改为随机密码 + 首登强制改；③ 若必须保留默认值，把该值加入 `xingyu.security.default-admin-passwords` 并在文档写明「建号后必须在下次重启前改密」——**不推荐**此方案 |
| **验证方式** | 管理端建一个不填密码的用户 → 断言接口返回 400 或密码为随机值；随后重启 prod profile 实例，`DefaultAdminPasswordGuard` 应通过（日志 `默认口令守卫通过`） |

> 补充：口令守卫本身设计正确（`@Profile("prod")` + `@ConditionalOnWebApplication` + 显式 CLI 指引），问题出在**上游仍能写入默认口令**，属「守卫与建号逻辑未闭环」。

---

## 2. 需修复（P1，必须有明确修复或书面降级方案）

| 编号 | 问题 | 位置 | 风险影响 | 修复建议 | 验证方式 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R-01** | 管理端类型检查 3 个文件 6 处报错（实测） | `xingyu-admin/src/views/community/deactivation/index.vue:94`（TS18049×2 + TS2339×2）<br>`xingyu-admin/src/views/monitor/cache/index.vue:78`（TS6133 `h` 未使用）<br>`xingyu-admin/src/views/system/config/index.vue:1778`（TS2550 `replaceAll`） | `ci-admin.yml` 的 `npm run type-check` 必红；`replaceAll` 报错暴露 `tsconfig` 的 `lib` 低于 ES2021，会掩盖同类新语法问题 | ① `deactivation` 用 `isVNode(node) && Array.isArray(node.children)` 收窄后再取 `children`；② `cache` 删除未使用的 `h` 导入；③ `config` 把 `tsconfig` 的 `lib`/`target` 提到 `ES2022`（或该处改 `split().join()`） | `cd xingyu-admin && npx vue-tsc --noEmit` → 0 error |
| **R-02** | 生产未开启优雅停机 | `application-prod.yml`（全文无 `server.shutdown`） | 发布/重启时在途请求被硬切：图片上传中断、投稿/审核事务被打断、支付回调失败 | 增加 `server.shutdown: graceful` 与 `spring.lifecycle.timeout-per-shutdown-phase: 30s`；发布脚本用 `SIGTERM` 而非 `kill -9` | 发布压测：持续请求下重启，观察无 502/连接重置 |
| **R-03** | 反向代理下真实客户端 IP 丢失 | `CommunityAuthController.java:64` 用 `request.getRemoteAddr()` 做 `hashIp()`；而 `LogAspect.java:189`、`ApiAccessCollectInterceptor.java:84`、`IpUtils.java:32` 用 `X-Forwarded-For`；prod 未配 `server.forward-headers-strategy` | 经同机 Nginx 反代后，**登录 IP 恒为 `127.0.0.1`**：安全事件溯源（`auth_security_event.ip_hash`）失效、IP 维度风控失效、访问日志污染；且同一套系统里两套 IP 取值口径并存 | ① prod 增 `server.forward-headers-strategy: framework`；② Nginx 传 `X-Forwarded-For` / `X-Forwarded-Proto`；③ 统一到 `IpUtils` 一处取值，`CommunityAuthController` 改用它 | 经 Nginx 请求 `/api/v1/auth/login`，查 `auth_security_event` 落库 IP 为真实公网 IP；`LogAspect` 与安全事件取到的 IP 一致 |
| **R-04** | 全仓无日志落盘与滚动配置 | 无 `logback-spring.xml`（`find . -name "logback*"` 无结果）；`application-prod.yml:92-95` 仅 `logging.level` | 只能依赖 journald/容器日志：日志随容器销毁而丢失、无大小/天数上限（磁盘打满风险）、无独立 5xx 错误文件可供采集 | 新增 `logback-spring.xml`：`RollingFileAppender`（`maxFileSize 100MB`、`maxHistory 30`、`totalSizeCap 3GB`），单独 `error` appender；dev 保留 console | 跑一天后 `logs/` 有滚动文件；人为打满验证按大小切分；确认 `totalSizeCap` 生效 |
| **R-05** | admin/system 域异常一律返回 HTTP 200，且透出内部异常文案 | `xingyu-common/.../GlobalExceptionHandler.java:110-114`（`handleRuntimeException` → `Result.fail(e.getMessage())`，无 `@ResponseStatus`） | ① 监控与 Nginx 无法按 5xx 统计/告警（`O-02`「5xx 突增可被发现」不成立）；② `e.getMessage()` 可能带 SQL 片段、类名、内部路径，构成信息泄漏 | ① 5xx 场景返回真实 500（`ResponseEntity` 或 `@ResponseStatus`），4xx 保留 envelope；② 对外固定文案，`log.error("系统异常", e)` 落全栈；③ 与社区域 `CommunityApiExceptionHandler`（已返回真实状态码）统一口径 | 构造一个 `NullPointerException` 接口 → `curl -i` 应见 `HTTP/1.1 500` 且 body 无堆栈；Nginx 日志出现 500 |
| **R-06** | 单请求体上限 500MB，与实际业务不匹配 | `application-prod.yml:12-15`（`max-file-size: 500MB` / `max-request-size: 500MB`）；`application-test.yml` 同 | 500MB 请求可耗尽堆外内存/临时目录磁盘；与业务实际（封面、头像、插图）差两个数量级；Nginx 与后端上限不一致时表现为「413 或长时间挂起」 | ① 按用途分级（如封面/头像 5MB、插图 20MB、消息附件 50MB），在 `FileContentValidator` 之外再加一层 controller 级校验；② Nginx `client_max_body_size` 与后端**取同值**；③ `server.tomcat.max-swallow-size` 一并收紧 | 上传 6MB 封面 → 400（而非 500/超时）；上传 10MB 触发 Nginx 413 且后端不产生半截文件 |
| **R-07** | 第三方凭据以明文存于 `sys_config` JSON | `SystemConfigHelper.java:640-652`（`getString(GROUP_EMAIL,"password")` 直接读 JSON）；`SysConfigGroupController` 仅对 `encryptPrivateKey` 做「保留旧值/移除」处理 | SMTP 授权码、短信/推送/Pay 类 `accessKeySecret` 随库导出、备份、只读账号一并泄漏；数据库一旦被读即等于凭据失守 | ① 敏感 key 白名单化：落库前 AES-GCM 加密（密钥来自环境变量/KMS），读取时解密；② 管理端回显统一脱敏为 `******`，留空表示不修改；③ 逐步迁移到环境变量注入，DB 只存非敏感项 | 查库 `SELECT config_value FROM sys_config_group` 中 email 组不含明文授权码；管理端打开配置页密码框为空且保存后原值不变 |
| **R-08** | 缺隐私政策与用户协议页面 | `xingyu-web/src/router/routes.tsx`（111 条路由中仅 `/rules`、`/guide`）；全站无 `privacy`/`terms` 文案 | 公开社区收集邮箱 + 密码 + 浏览行为，按《个人信息保护法》需在收集前明示并取得同意；应用商店/小程序审核亦会卡此项 | ① 新增 `/privacy`、`/terms` 静态页并加入页脚；② 注册页加「已阅读并同意」勾选（未勾选禁止提交）；③ 文案与 `星语社区-品牌语言与场景文案规范` 保持一致 | 注册流程不勾选无法提交；页脚两链接可达且非 404 |
| **R-09** | `dump.rdb` 未被忽略，`review-assets/` 未被忽略 | `.gitignore`（无 `dump.rdb` 规则，`git check-ignore dump.rdb` exit=1）；`xingyu-web/docs/review-assets/`（`git check-ignore` exit=1，处于 `??` 状态） | `dump.rdb` 是 Redis 持久化文件，误提交会把内存快照（可能含会话/验证码）带入仓库；`review-assets/` 为大体积评审图，污染仓库 | `.gitignore` 增加 `/dump.rdb`、`/xingyu-web/docs/review-assets/`；本地删除 `dump.rdb`（it 仅 18 字节空快照，删除无影响）；`review-assets/` 决定「入库归档」或「移出仓库」二选一并在 README 说明 | `git status --short` 不再出现 `?? dump.rdb`；`git check-ignore -v dump.rdb` 有命中 |
| **R-10** | 敏感文件驻留仓库根目录（未入库，但风险在盘上） | 根目录：`pxczxn.pem`（SSH 私钥，`.gitignore:53 *.pem` 已忽略）、`测试账号.txt`（含明文账号口令，`.gitignore:206` 已忽略）、`scripts/local-db.env`、`scripts/local-db.properties`、`scripts/local-test-db.env` | 已用 `git ls-files` 确认**均未被追踪**（仅 `local-db.properties.example` 入库），风险可控；但 `git add -f`、打包整目录上传、IDE 索引外发都可能造成泄漏。私钥与生产账号口令落在仓库目录内属高危习惯 | ① 私钥移出仓库目录（`~/.ssh/`），口令文件移入系统凭据管理器；② 在 `.gitignore` 顶部加显著注释说明「本目录禁止存放凭据」；③ 上线前轮换 `测试账号.txt` 中的口令与 `pxczxn.pem` 对应密钥 | `ls` 仓库根不再有 `*.pem` 与凭据 txt；`git ls-files | grep -Ei "pem|local-db|测试账号"` 仅剩 `.example` |
| **R-11** | `V048` 迁移对客户端字符集敏感 | `sql/V048__rules_copy_points_to_real_report_appeal_paths.sql:20-24`（`WHERE body = '<中文>'`） | 用 GBK 客户端执行（Windows 中文环境 `mysql` 默认）报 `ERROR 1267 Illegal mix of collations (utf8mb4_0900_ai_ci,IMPLICIT) and (gbk_chinese_ci,COERCIBLE)`——**本轮实测复现**。仓库脚本 `ci-apply-migrations.sh:76`、`rebuild-test-db.sh:98` 均已带 `--default-character-set=utf8mb4`，故脚本路径安全；**但任何手工 `mysql < V048` 的发布动作都会失败** | ① SOP 中强制 `--default-character-set=utf8mb4`；② 更彻底：把比较显式加 `COLLATE utf8mb4_0900_ai_ci`（或在 `UPDATE` 前 `SET NAMES utf8mb4`，该文件已有 `SET NAMES`，但字面量 collation 仍由连接决定） | 用 GBK 客户端执行该文件应成功；`bash sql/rebuild-test-db.sh` 全绿 |
| **R-12** | 管理端仍引用 Vite 默认图标；「创作中心」旧术语残留 | `xingyu-admin/index.html:5`（`href="%BASE_URL%vite.svg"`）<br>`xingyu-web/src/features/studio/components/WorkbenchShell.tsx:10`、`src/features/studio/pages/StudioCategoriesPage.tsx:41`（「创作中心」） | 默认 Vite 图标暴露脚手架痕迹（`P-03`）；术语与 `P-02`「统一为星坊」冲突 | 换品牌 `favicon.svg`；两处文案改「星坊」并同步测试快照 | `grep -rn "创作中心" xingyu-web/src` 为空；浏览器标签页显示品牌图标 |

---

## 3. 建议优化（P2，不阻塞，但有明确收益）

| 编号 | 问题 | 位置 | 建议 |
| :--- | :--- | :--- | :--- |
| **A-01** | 鉴权拦截器把整个路径前缀的 GET 视为公开读 | `CommunityAuthInterceptor.java:84-118`：`isPublicRead()` 对 `uri.startsWith("/api/v1/series")`、`/galaxies`、`/topics`、`/creators` 一律返回 `true`（仅「有 token 就带上身份」） | 现状**已核对是安全的**：`GalaxyWorkbenchService.getOverview`（成员校验）、`GalaxyMembershipService.listBans`（≥ADMIN）、`GalaxyAuditService.listForMember` 均在 service 层做了角色校验。但这是「靠下游客栈自觉」，**任何新增 GET 若以为拦截器会挡，就会静默变公开**。建议改为「具体 endpoint 白名单」（如 `^/api/v1/galaxies$`、`^/api/v1/galaxies/[^/]+$`），并对带 `requireUser()` 的 GET 加单测守卫 |
| **A-02** | 健康检查只返回常量 `UP` | `xingyu-starter/src/main/java/.../HealthController.java:14-23` | 不校验 DB/Redis → 就绪探针无意义（DB 挂了仍报 UP）。建议拆 `/health/live`（进程存活）与 `/health/ready`（DB `SELECT 1` + Redis `PING`），readiness 失败返回 503 |
| **A-03** | 未引入 Actuator，缺 JVM/连接池/线程指标 | `pom.xml`（无 `spring-boot-starter-actuator`） | 生产 Druid 监控页已正确关闭（`application-prod.yml:31-34`），但也没有替代指标出口。建议引入 actuator 且**仅暴露 `health`**（`management.endpoints.web.exposure.include: health`），并绑内网端口或加 IP 白名单 |
| **A-04** | Sa-Token 配置来源为数据库，多端共用一个 token | `SaTokenConfigLoader.java:32-51`；默认值 `tokenTimeout=86400`、`tokenActiveTimeout=86400`、`isConcurrent=true`、`isShare=true`、`tokenStyle=uuid`（`SystemConfigHelper.java:383-434`） | `isShare=true` 表示同一账号多设备共用同一 token，改密后 `revokeOtherSessions` 无法真正区分设备。若产品要求「逐设备会话管理」，需 `isShare=false`；若接受现状，应把该取向写入安全设计说明，避免后续误判为缺陷 |
| **A-05** | 定时任务无分布式锁 | `GalaxySubmissionExpireTask`（15min）、`ScheduledArticlePublishTask`（60s）、`ApiAccessLogFlushTask`（30s）、`ReliableEventConsumer`（5s） | **已核对均靠幂等兜底**：`expirePendingBefore` 是条件 `UPDATE ... WHERE status='PENDING'`；`submitScheduledDraft` 为原子认领（条件 UPDATE 清列 + 同事务）；`ReliableEventConsumer` 有租约栅栏（`V053` + `reclaimExpiredLeases`）。故多实例安全，但建议在运维手册显式写明「依赖幂等，不依赖唯一调度」，并补充「实例数 > 1 时」的验证记录 |
| **A-06** | 管理端用 `v-html` 渲染指南内容 | `xingyu-admin/src/views/community/guides/index.vue:98,248`（`previewHtml = renderGuideMarkdownPreview(form.value.body)`） | 仅管理员可写，属自助型 XSS，风险低；但一旦「星系公告/合集简介」等用户可写内容复用到该组件即升级为存储型。建议统一接入 sanitize（`DOMPurify`）后再 `v-html` |
| **A-07** | 两套错误响应契约并存 | 社区域 `ProblemDetails` + 真实 HTTP 状态（`CommunityApiExceptionHandler`）；admin/system 域 `Result` envelope + HTTP 200（`GlobalExceptionHandler`） | 本身各有历史原因，但**新接口极易选错**。建议在 `docs/codebase/ARCHITECTURE.md` 固化「`/api/v1/**`（社区）= ProblemDetails；`/api/v1/admin/**` = Result」并加 lint/单测守卫 |
| **A-08** | 依赖版本偏旧，存在已知问题面 | `pom.xml`：Spring Boot `3.2.2`（2023-12 发布，OSS 维护窗口已结束）、Sa-Token `1.37.0`、Hutool `5.8.25`、EasyExcel `3.3.3`、Druid `1.2.23` | `3.2.2` 对应的 Spring Framework 6.1.3 / Tomcat 10.1.18 已有多轮安全修复（URL 解析、DoS 类）。建议升级至 3.3.x/3.4.x 最新补丁，并接入 `owasp-dependency-check` 或 `mvn versions:display-dependency-updates` 形成基线。**注意**：`mockito/byte-buddy` 已为 JDK21 特意覆盖（`pom.xml` 注释），升级时勿回退 |
| **A-09** | 文档口径过期 | `项目全景分析.md`（「V000–V074」实际已到 V076）、`docs/codebase/CONCERNS.md`（引用不存在的 `.github/workflows/ci.yml`；「Web 2536 测试通过」与实测 312 失败不符；`SaTokenConfig:111-116` 宽泛 origin 已被 `CorsPolicy` 修复） | 更新文档，避免下一位维护者按过期结论决策。**建议在报告合入时同步修订这三处** |
| **A-10** | 联调残留文件入库 | `xingyu-server/create.json`、`xingyu-server/login.json`（均为 401/500 响应样本，`git ls-files` 确认已追踪） | 删除；若需保留契约样例，移入 `xingyu-server/src/test/resources/http-samples/` |
| **A-11** | `xingyu-uniapp` 指向 localhost 与已下线的旧聊天接口 | `xingyu-uniapp/utils/request.js`、`api.js`、`websocket.js`（`CONCERNS.md` 已记录）；后端 `SysChatCompatController:26-29` 对发送返回「已迁移」 | 若本次不发小程序，在发布说明中明确「`xingyu-uniapp` 未纳入本次发布」；若要发，先决定「下线聊天」还是「迁移到 `/api/v1/messages`」，不要在兼容层上补功能 |
| **A-12** | 前端无 `.env` 文件，API 基地址依赖同源部署 | `xingyu-web/src/api/client.ts:25`（`import.meta.env.VITE_API_BASE_URL ?? ""`）；`xingyu-admin` `baseURL: '/api/v1/admin'`、`base: '/pxczxn-admin/'` | 当前设计（同源 + Nginx 反代）是合理的，但**必须在部署文档写死三条约束**：① web 部署在站点根；② admin 部署在 `/pxczxn-admin/`；③ API 经同源 `/api/v1` 反代。否则跨域与 404 会同时出现 |

---

## 4. 需人工确认（本环境无法验证，必须在生产/预发取证）

| 编号 | 待确认项 | 为什么必须人工确认 | 取证方法 / 通过标准 |
| :--- | :--- | :--- | :--- |
| **C-01** | 生产 Redis 可用性、密码与 DB 下标 | `application-prod.yml:40-54` 中 `password: ${REDIS_PASSWORD:}` **默认空**、`database: ${REDIS_DATABASE}` **无默认值**（缺失即启动失败）。而登录失败锁定、6 位找回验证码（15m TTL + 5 次锁定）、限流**全部强依赖 Redis**，Redis 不可用将导致 `/api/v1/auth/login` 直接 500 | 生产 `redis-cli -a *** PING` → PONG；`INFO keyspace` 确认 DB 下标；断网演练：停 Redis 观察是否仅登录受影响、是否有明确告警。**必须开密码且绑内网** |
| **C-02** | SMTP 真实送达与链接域名 | 邮件配置存于 `sys_config` 的 `email` 组（`SystemConfigHelper:640-665`），代码只负责发；域名取自 `xingyu.community.public-base-url`（prod 默认 `https://pxczxn.top`） | 用 QQ / 163 / Gmail 各发一封「忘记密码」「邮箱验证」「账号停用」；检查发件人、链接域名、是否进垃圾箱；确认 `public-base-url` 无尾斜杠问题（`PublicUrlMailTest` 已对 `https://pxczxn.top/` 做前缀断言） |
| **C-03** | 文件/图片存储是否指向持久化存储 | `StoredFileStorageService` 支持 MinIO/OSS/COS/S3/本地（`xingyu-infra/xingyu-oss`），生效配置来自 `sys_file_config` 表；仓库内无生产配置 | 上传封面 → 记录 URL 域名 → **重启服务** → 再次访问仍可读；确认 bucket 为公共读 + CDN；确认 `maxUploadBytes()` 的实际取值与 R-06 收紧后一致 |
| **C-04** | 生产 CORS 是否配置 | `application-prod.yml:79` `allowed-origins: ${XINGYU_CORS_ALLOWED_ORIGINS:}` **默认空**；`CorsPolicy.decide(true, "")` → 不允许任何跨域来源且 `allowCredentials=false` | 若 web/admin 与 API **同源**（推荐，Nginx 同域反代）：保持为空即正确。若不同源（如 `www.` 与 `api.`）：必须显式列出精确 origin，否则全站请求被浏览器拦截。**上线前用真实域名跑一次登录 + 一个带凭据的请求** |
| **C-05** | Nginx 反代与 SPA 路由配置 | 仓库内**无任何** Dockerfile / docker-compose / nginx.conf（`find` 无结果） | 需确认：① `try_files $uri /index.html`（否则刷新 `/galaxies/foo/workbench`、`/galaxy-invites/xxx` 404）；② `/api/` 反代到 `127.0.0.1:7779`；③ `/ws` 带 `Upgrade`/`Connection` 头；④ `client_max_body_size` 与 R-06 对齐；⑤ admin 在 `/pxczxn-admin/` 且同样 `try_files`；⑥ HTTPS 强制跳转。建议把配置**入库**（`deploy/nginx.conf`）以纳入评审 |
| **C-06** | 数据库快照与回滚 SQL | `V075` 为 `ALTER TABLE ... ADD COLUMN` + `CREATE TABLE`，`V076` 为新建 3 表 + 1 处 `ALTER`。回滚需「删列 + 删表」，仓库内无对应 down 脚本 | 上线前完成全量快照并**演练一次恢复**；准备 `V075/V076` 的逆向 SQL（注意 `galaxy_member.role` 的 `MEMBER→AUTHOR` 数据迁移**不可逆**，回滚会丢失原角色语义，需在预案中写明） |
| **C-07** | 生产迁移的执行方式 | `application-prod.yml:71-75`：`migration.enabled: false`、`dir: ../sql`。即**生产不自动迁移**，必须人工执行；而 `dir` 是相对路径，若临时开启迁移又缺少 `../sql` 目录，`SchemaMigrator.resolveMigrationDir()` 会抛 `IllegalStateException: Migration directory not found` 导致**启动即失败** | 二选一并写进 SOP：① **推荐**人工执行（配合 B-05 的台账补录）；② 临时开启自动迁移，则必须保证工作目录旁存在 `sql/`，且先解决 B-05 的台账漂移 |
| **C-08** | 服务绑定地址与部署拓扑 | `application-prod.yml:4` `address: ${SERVER_ADDRESS:127.0.0.1}` | 默认只绑回环 = **必须同机 Nginx**。若容器化/独立机器部署，必须覆盖 `SERVER_ADDRESS=0.0.0.0`，否则外部完全不可达（且现象是「端口没监听」而非报错，易误判） |
| **C-09** | `xingyu-admin` 生产构建 | 本机 `npm run build` 在 `vite:esbuild-transpile` 阶段失败：`remove ...esbuild-xxx: Access is denied`（Windows 临时文件锁/杀软），`4993 modules transformed` 后中断 | 在 CI（ubuntu）或干净环境复跑 `npm run build` 与 `npm run type-check`；若 CI 通过则本次可放行，但需记录「本机不可复现」 |
| **C-10** | 部署实例数与定时任务并发 | 代码侧靠幂等兜底（见 A-05），但实例数是部署决策 | 确认单实例 or 多实例；多实例需额外验证「投稿过期不重复通知」「计划发布不重复送审」「outbox 不重复消费」三处 |
| **C-11** | 端到端冒烟（E-01 ~ E-07） | 清单要求「生产镜像/预发环境、非 mock」；本环境未具备（生产域名、真实 SMTP、对象存储均不可用） | 按清单逐条走：注册→验证→登录→改密→新密码登录；发文→草稿→发布→详情；星册→章节→书架；建系申请→审批→工作台→邀请链接→投稿→审核→暂停/恢复/转让（含 `X-Recent-Auth`）；协作邀请不掉登录态；收藏夹/关注/私信；admin 三个 Tab。**每项记录请求 ID 与截图** |

---

## 5. 已通过项（本轮实测确认，可作为放行依据）

| 项 | 结论 | 证据 |
| :--- | :--- | :--- |
| **P-01 后端编译** | 通过 | `cd xingyu-server && mvn -o -q -DskipTests compile` → `EXIT=0`（13s） |
| **P-02 后端生产打包** | 通过 | `mvn -o -q -DskipTests package` → `EXIT=0`，产出 `xingyu-starter/target/xingyu-starter-1.0.0.jar`（146,725,375 bytes，Spring Boot fat jar） |
| **P-03 干净库迁移全量回放** | 通过（含 1 个字符集前提） | 新建空库 `xingyu_migrate_probe`，按序执行 `sql/V000`–`V076` 共 **77 个**文件 → **77/77 成功**（其中 `V048` 需 `--default-character-set=utf8mb4`，见 R-11）；最终 **132 张表**，`galaxy*` 15 张表齐全（含 `galaxy_audit_log`、`galaxy_member_ban`、`galaxy_collection`、`galaxy_collection_item`、`galaxy_content_invite`、`galaxy_todo_item`、`galaxy_slug_redirect`）。探针库已清理 |
| **P-04 迁移脚本版本连续性** | 通过 | `V000`–`V076` 无缺号（77 个文件对应 77 个连续版本）；字符集统一 `utf8mb4`（93 处 `CHARSET=` 全为 `utf8mb4`）+ `COLLATE=utf8mb4_0900_ai_ci`（93 处） |
| **P-05 迁移器可靠性设计** | 通过（设计层面） | `SchemaMigrator`：`GET_LOCK` 单物理连接贯穿「加锁→执行→记账→释放」；checksum 校验先于状态短路（防止 `RECONCILED + 错 checksum` 被放过）；三种状态显式 switch，未知状态 fail-fast；台账表不存在时直接抛错而非当新库 |
| **P-06 Web 类型检查** | 通过 | `cd xingyu-web && npm run typecheck`（`tsc --noEmit`）→ 0 error（14s） |
| **P-07 Web 生产构建** | 通过 | `npm run build`（含 `tsc --noEmit` 前置）→ `✓ built in 7.53s`，仅 chunk >500kB 警告（已在 B-04 单列） |
| **P-08 前后端接口兼容性** | 通过（纯增量） | `git diff -U0 -- xingyu-server/xingyu-api` 中 `@*Mapping` 变更**全部为新增**（`/{galaxyId}/freeze`、`/unfreeze`、`PATCH /{galaxyId}/slug`、`/{slug}/invites/link`），无删除/重命名；DTO 变更亦为新增字段（`GalaxyView +status/defaultLicense`、`GalaxyInviteView +token/maxUses/usedCount`、`GalaxyContentSubmission +expiresAt/closedReason`）→ 旧客户端不受影响 |
| **P-09 `persistToken` 覆盖** | 通过 | `GalaxyInviteView` 新增 `token` 字段（属业务 token，非会话），前端对应接口均已显式 `persistToken: false`：`listInvites`、`createInvite`、`createLinkInvite`、`previewLinkInvite`（`xingyu-web/src/api/galaxies/galaxies.api.ts:180-205`）；`api-tokens`、`collaboration`、`account` 同样覆盖；且有针对性单测（`client.test.ts:81-105`） |
| **P-10 高危操作再认证** | 通过 | `requireAndConsumeRecentAuth` 覆盖：星系解散（`GalaxyDirectoryService:71`）、星主转让（`GalaxyMembershipService:92`）、账号停用（`CommunityAccountService:1347`，含管理员走「邮件验证码」双因子分支）；修改密码走**原密码校验 + `revokeOtherSessions`**（`CommunityAccountService:453-472`），语义上强于 grant |
| **P-11 生产 CORS 收口** | 通过 | `CorsPolicy.decide(true, raw)`：生产模式下 `*` 与含 `*` 的 origin 被丢弃，未配置则**不放行任何来源**；`SaTokenConfig:139-160` 已按 decision 分支处理，不再无条件 `allowedOriginPatterns("*")+credentials`（`CONCERNS.md` 记录的旧问题已修复） |
| **P-12 上传安全校验** | 通过 | `FileContentValidator`：扩展名白名单（图片 `jpg/jpeg/png/gif/webp`）+ 显式拒绝 `svg/html/htm` + **图片内容解码校验**（`ImageIO.read` 为 null 即拒绝，防伪装扩展名）+ 大小上限；附件走独立白名单（`MESSAGE_ATTACHMENT_EXTENSIONS`，含 office/pdf/zip，仍排除 svg/html）；controller 额外做「只能往自己文章上传」的归属校验（`CommunityFileController:60-74`） |
| **P-13 社区域异常状态码** | 通过 | `CommunityApiExceptionHandler` 返回 `ResponseEntity.status(code.getStatus())` + `ProblemDetails`，5xx 打 `log.error`；`DuplicateKeyException` 有专门映射（避免并发写 500） |
| **P-14 登录限流与验证码防爆破** | 通过（代码层面） | 登录失败计数走 Redis `increment` + 锁定（`CommunityAccountService:328,797,1239`，锁定提示带剩余分钟）；6 位找回验证码错误累计 `>=5` 次即 `clearPasswordResetCode`，计数 key TTL 15 分钟（`CommunityAccountService:795-802`）——与清单 I-02 描述一致 |
| **P-15 权限下沉到 Service 层** | 通过（抽样核对） | `GalaxyWorkbenchService.getOverview:68-88`（非成员 403）、`GalaxyMembershipService.listBans:170-175`（`requireAtLeast(ADMIN)`）、`updateMemberRole`/`banMember`/`transfer` 均先 `requireMember` 再校验角色；工作台待办按角色裁剪（`pendingJoinRequests` 仅 ≥ADMIN、`pendingSubmissions` 仅 ≥EDITOR） |
| **P-16 前端 XSS 面** | 通过（web 端） | `xingyu-web` 全仓 `dangerouslySetInnerHTML` 出现 **0 次**；Markdown 走 `remark → rehype-react`（React 元素渲染，非 HTML 注入），未引入 `rehype-raw`；无 `dompurify` 依赖但也不需要。唯一 `v-html` 在 admin 指南页（见 A-06，管理员可写、自助型） |
| **P-17 密钥入库检查** | 通过 | `git ls-files` 中无 `dump.rdb`、无 `*.pem`、无 `测试账号.txt`、无 `scripts/local-db.properties`（仅 `.example`）；`application-prod.yml` 中 DB/Redis/CORS 全部为 `${ENV}` 占位，无明文；`application-dev.yml` 的密码默认值是显式无效占位符（`__SET_DB_PASSWORD__`）而非可用口令 |
| **P-18 默认口令守卫设计** | 通过（机制本身） | `@Profile("prod") + @ConditionalOnWebApplication + @Order(LOWEST)`；命中即抛异常并给出**可复制执行**的 `grant-admin` 命令；只对 `$2*` bcrypt 校验（历史脏数据不致启动失败）；`XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD` 绕过会打 warn（配套问题见 B-07） |
| **P-19 前端路由兜底** | 通过 | `routes.tsx:1241` `<Route path="*" element={<NotFound />} />`；`/rules`（:683）、`/guide`（:681）、`/guide/:slug`（:682）均存在；`index.html` 有品牌 `<title>星语 · Xingyu</title>` 与 `/favicon.svg` |
| **P-20 菜单空壳入口隐藏** | 通过 | `UserMenu.tsx` 中「我的群聊」「关系请求」已按 2026-12-11 决策**注释隐藏**（路由与后端保留），符合 `P-01` 要求 |
| **P-21 CI 门禁覆盖度** | 通过（结构） | `ci-server.yml`（MySQL 8 + Redis 7 service、重建测试库、`mvn test`、60min 超时）、`ci-web.yml`（typecheck/lint/format/test/build/bundle 六步）、`ci-admin.yml`（`npm ci` → `type-check` → `test:audit` → `build`）；均配 `concurrency: cancel-in-progress` |
| **P-22 实体与迁移字段对齐** | 通过（V075/V076 抽样） | `Galaxy`（`status/defaultLicense/groupConversationId/dissolvedAt`）、`GalaxyContent`（`sourceType`）、`GalaxyContentSubmission`（`expiresAt/closedReason`）与 `V075/V076` 的 DDL 逐字段对应；`galaxy` 包下 8 个 entity/mapper 与新表一一匹配 |

---

## 6. 上线放行路径（建议执行顺序）

```
阶段 1：清阻塞（预计 1–2 人日）
  1. B-01  git fetch → 核对 71 个远端提交 → rebase/merge → 重新跑门禁
  2. B-02  修 2 个后端测试 → mvn test 24 模块全绿
  3. B-03  按失败类型分组修 312 条前端测试 → vitest 全绿
  4. B-04  拆首屏 chunk 或书面调预算 → check:bundle OK
  5. B-06  application.yml 去掉 dev 默认 profile
  6. B-07  建号/导入改随机密码 + 强制改密

阶段 2：补 P1（预计 2–3 人日）
  7. R-01 admin vue-tsc 清零（CI 已跑该步，必红）
  8. R-02 ~ R-06 生产配置：graceful / forward-headers / logback / 500 语义 / 上传上限
  9. R-07 SMTP 等凭据加密落库
 10. R-08 隐私政策 + 用户协议（合规硬要求）
 11. R-09/R-10 清理 dump.rdb、私钥、凭据文件
 12. R-11 V048 字符集加固；R-12 品牌 favicon 与术语

阶段 3：DB 与部署（预计 1 人日 + 演练）
 13. B-05  生产迁移按 SOP 手工执行 V062–V076 → 补录台账 → 校验 MAX(version)=076
 14. C-06  快照 + 恢复演练 + V075/V076 逆向 SQL（注明 MEMBER→AUTHOR 不可逆）
 15. C-05  Nginx 配置入库（try_files / api / ws / body size / https / admin 子路径）
 16. C-08  确认 SERVER_ADDRESS 与部署拓扑；C-07 确认迁移执行方式

阶段 4：预发验收（1 人日）
 17. C-01 ~ C-04  Redis / SMTP / 存储 / CORS 逐项取证
 18. C-11  E-01 ~ E-07 端到端冒烟，记录请求 ID
 19. 输出 Go/No-Go 报告，P0 全清 + P1 全「已修复或有书面降级」方可放行
```

---

## 7. 剩余风险声明

1. 本报告**未覆盖**：生产实际数据库（仅有本地开发库）、真实第三方服务（SMTP/OSS/Redis 生产实例）、并发与容量压测、浏览器兼容性（`P-04` 的 1280/1440/移动端布局）、以及 uni-app 端。
2. `xingyu-uniapp` 未纳入本轮验证；若本次发布包含小程序，需单独审计（`CONCERNS.md` 已记录其 chat 能力实际为兼容层空壳）。
3. 依赖漏洞扫描（CVE）**未执行**：本环境无法联网拉取 NVD/OSV。`A-08` 的版本偏旧结论基于发布日期与 Spring 官方 OSS 支持窗口的公开事实，具体 CVE 影响需用 `owasp-dependency-check` 或 `npm audit` 复核。
4. 本报告为**上线前静态+本地实跑**审计，不等同于 OWASP 全量安全审计；`S-03`（越权穷举）、`S-04`（SQL 注入/XSS payload 实测）等需在预发用低权限账号逐接口验证。
5. 所有「需人工确认」项（C-01 ~ C-11）在未取证前，均应视为**未通过**。

---

*报告生成：栈师（资深全栈开发工程师） · 2026-12-14 · 未修改任何业务代码*
