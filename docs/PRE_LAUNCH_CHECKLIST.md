# 星语社区（`xingyu-hub`）上线前检查与验收清单

> **适用仓库**：`d:/Coding/project/xingyu-hub`（单仓，含 `xingyu-server` / `xingyu-web` / `xingyu-admin` / `sql`）  
> **当前基线**：分支 `pxczxn`（当前落后远端 `pxczxn/pxczxn` 71 commits，含未提交改动）；星系 v2.0 已完成 **Phase 0 + Phase 1**，Phase 2/3 尚未开发。  
> **执行原则**：**所有 P0 门禁 100% 通过**方可上线；P1 必须明确“已修复”或“有书面降级/排期方案”；禁止伪造测试结果，禁止打印或提交 `scripts/local-db.properties` 等本地密钥。

---

## 一、Git 卫生、分支合并与发布物（P0）

| 编号 | 检查问题 | 检查方式 / 命令 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **G-01** | 工作区是否混入运行期垃圾文件或临时设计文档？ | `git status --short` | 根目录无 `dump.rdb`（Redis 持久化文件）；无未归档的临时 HTML/PNG 评审文件（如 `xingyu-web/docs/review-assets/`、`项目全景分析.md` 等决定纳入或清理）；`.gitignore` 已忽略 `dump.rdb` 与 `scripts/local-db.*`（保留 `.example`）。 | 工作区仅包含本次发布代码与文档，无敏感文件、无 `dump.rdb`。 |
| **G-02** | 本地分支 `pxczxn` 落后远端 71 个提交，是否存在冲突或被覆盖的线上修复？ | `git fetch` 后执行 `git log HEAD..origin/pxczxn --oneline` 与 `git merge --no-commit --no-ff` 预检 | 已核对远端 71 个提交，确认哪些需合入、哪些已废弃，无隐性冲突。 | 发布分支已干净合入或基于最新基线 rebase，CI/本地构建通过。 |
| **G-03** | 敏感配置是否曾被追踪或硬编码进源码？ | 搜索 `scripts/local-db.properties`、`password`、`secret`、`smtp`、`accessKey` | 密钥均通过环境变量或外部配置中心注入，`git ls-files` 不包含任何真实密钥文件。 | 零明文密钥入库。 |

---

## 二、数据库迁移与数据一致性（P0）

| 编号 | 检查问题 | 检查方式 / 命令 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **D-01** | `sql/V000`–`V076`（尤其新增的 `V072`–`V076`）在干净库与线上现状库上是否都能顺序执行成功？ | 在独立测试库执行 `scripts/ci-apply-migrations.sh`（或按序回放至 `sql/V076__galaxy_collection_and_submission_v2.sql`） | 全量迁移脚本无语法错误、无重复索引/列冲突、无外键/字符集（`utf8mb4`）不一致。 | 干净库与类生产备份库均 0 报错跑通至 `V076`。 |
| **D-02** | `V075` / `V076` 是否已完成与后端 Entity/Mapper 的字段逐一对齐？ | 启动后端连接已迁移至 `V076` 的库，触发所有新增 Mapper 的读写查询 | 无 `Unknown column`、`Table doesn't exist`、枚举值不匹配（注意历史 `MEMBER` 角色已兼容映射为 `AUTHOR`）。 | 启动及核心读写无 SQL 异常。 |
| **D-03** | 线上已有数据（旧星系成员、旧系列/星册、旧邀请）升级后是否兼容？ | 抽查旧数据调用星系详情、星系工作台、我的书架、系列详情接口 | 旧 `MEMBER` 成员权限正常；无封面星册正常降级展示占位图；无脏状态导致 500。 | 存量数据零 500 报错。 |
| **D-04** | 是否具备数据库上线前快照备份与回滚 SQL？ | 确认生产数据库备份策略（mysqldump / 云快照）及 `V075`–`V076` 回滚预案 | 上线前完成全量快照；新增表/列具备明确回滚方式。 | 备份已验证可恢复。 |

---

## 三、生产配置与基础设施依赖（P0）

| 编号 | 检查问题 | 检查方式 / 命令 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **I-01** | `application-prod.yml` 的数据库、Redis、JWT、CORS、站点域名是否全量核对？ | 审阅 `xingyu-server/xingyu-starter/src/main/resources/application.yml` 与 `application-prod.yml` | 无 `localhost` / `127.0.0.1` / `dev` 默认值残留；JWT Secret 为高强度随机环境变量；`ddl-auto` 非破坏性；错误堆栈不暴露给前端。 | 所有生产项均有明确来源，无开发配置泄漏。 |
| **I-02** | Redis 高可用与持久化是否就绪？ | 检查生产 Redis 连接、密码、TTL 策略与宕机降级行为 | Redis 已启鉴权且稳定可达（登录态、6 位找回密码验证码 15m TTL + 5 次锁定、限流均强依赖 Redis；Redis 不可用会导致 `/api/v1/auth/login` 500）。 | 生产 Redis 连通、带密码、有监控告警。 |
| **I-03** | 邮件服务（SMTP）是否可真实发送并到达收件箱？ | 实测「忘记密码（6 位验证码 + 链接）」「邮箱验证」「账号停用」邮件发送 | 邮件真实送达，发件人、站点链接域名为生产域名（非 `localhost:7777`），不进垃圾箱。 | 至少 2 个主流邮箱实测送达且链接域名正确。 |
| **I-04** | 文件与图片存储（封面、头像、文章插图）在生产环境是否指向持久化存储？ | 检查 `sys_file_config` 与 `StoredFileStorageService` 生产配置（MinIO / OSS / S3 或持久卷） | 上传后的图片 URL 使用生产域名/CDN，重启服务不丢失；单文件大小/MIME 类型校验生效（如封面 ≤ 2MB、仅 JPG/PNG/WebP）。 | 上传、回显、重启后持久化均通过。 |
| **I-05** | 定时任务（如 `GalaxySubmissionExpireTask`）在多实例部署下是否会重复执行？ | 检查后端部署实例数与 `@Scheduled` 锁策略（ShedLock / Redis 分布式锁 / `xingyu-job`） | 单实例运行无问题；若多实例，必须具备分布式锁或统一由调度中心触发，且业务逻辑幂等。 | 单/多实例下均无重复通知或重复扣减。 |

---

## 四、安全、鉴权与越权审计（P0）

| 编号 | 检查问题 | 检查方式 / 命令 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **S-01** | 非登录类接口响应若包含 `token` 字段，前端是否全部配置 `persistToken: false`？ | 在 `xingyu-web/src/api/` 全局检索 `token` 响应及 `apiRequest` / `client.ts` 调用 | `collaboration.api.ts`、`galaxies.api.ts` 等所有返回业务 `token` 的接口均显式传 `persistToken: false`，不会覆盖当前登录态导致全站 401。 | 100% 排查确认，无登录态覆盖隐患。 |
| **S-02** | 高危操作是否强制校验 `X-Recent-Auth` 近期认证？ | 检查星系转让、解散、账号停用、修改密码、敏感安全设置等后端 Controller/Service | 均调用 `RecentAuthenticationService.requireAndConsumeRecentAuth(...)`，未传或过期返回明确 401/403 错误码；前端统一弹 `ReauthenticateDialog`。 | 所有高危接口无绕过路径。 |
| **S-03** | 4 级星系角色（`OWNER > ADMIN > EDITOR > AUTHOR`）与普通用户是否存在越权？ | 用低权限账号 Token 直接请求高权限接口（审批入群、踢人/封禁、改星系设置、解散、后台 `/api/admin/**`） | 均返回 `403 AUTH_FORBIDDEN`；后台接口严格校验管理员权限。 | 越权测试 100% 拦截。 |
| **S-04** | 公开接口与富文本/Markdown 渲染是否存在 XSS、SQL 注入、越权读取私密内容？ | 检查文章/星册/收藏夹 `PRIVATE` 权限校验；检查 Markdown 渲染器（Milkdown/HTML sanitize）对 `<script>`/`onerror` 的过滤；检查 MyBatis `${}` 使用 | 私密内容非本人不可见（含直链/搜索/列表）；无未转义 `${}` SQL 拼接；XSS payload 被安全转义。 | 无高危/中危安全漏洞。 |
| **S-05** | 限流、防爆破与生产 Actuator/Swagger 暴露面是否收口？ | 检查登录、发邮件验证码、注册、邀请链接预览接口的频率限制；检查生产环境 `/actuator/**`、`/swagger-ui/**`、`/v3/api-docs` 是否关闭或内网隔离 | 登录/发码有限流与失败锁定；生产环境不对外暴露 Swagger 与敏感 Actuator 端点（仅保留必要健康检查 `/actuator/health` 且不暴露细节）。 | 外部不可访问调试/文档/敏感监控端点。 |
| **S-06** | 管理后台默认账号与弱口令是否已清理？ | 检查数据库初始化 SQL 与 `sys_user` 中的管理员账号 | 生产库无 `admin/123456` 等默认弱密码，无测试种子账号残留。 | 仅保留强口令管理员账号。 |

---

## 五、自动化编译、类型检查与全量测试门禁（P0）

| 编号 | 检查问题 | 检查方式 / 命令 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | 后端全量编译与**全部**单元测试是否通过？ | `cd xingyu-server; mvn test`（及 `mvn clean package -DskipTests` 打出可运行生产包） | 所有 24 个模块 `BUILD SUCCESS`，**0 failures / 0 errors**（不只跑星系单测，需覆盖全量）。 | 后端全量测试 100% 绿灯，生产 JAR 正常产出。 |
| **T-02** | Web 前端（`xingyu-web`）类型检查、全量单测与生产构建是否通过？ | `cd xingyu-web; npm run typecheck; npx vitest run; npm run build` | `typecheck` 0 errors；**全量 Vitest 用例** 0 失败（前期多页重构导致的历史漂移用例需全部修绿）；`npm run build` 0 报错且无致命 chunk 异常。 | Typecheck + 全量 Vitest + 生产构建全绿。 |
| **T-03** | 管理后台（`xingyu-admin`）类型检查与生产构建是否通过？ | `cd xingyu-admin; npx vue-tsc --noEmit; npm run build` | 修复已知 3 处既有 TS 报错（`deactivation/index.vue`、`monitor/cache/index.vue`、`system/config/index.vue`）或确认不影响生产构建，确保 `npm run build` 0 报错。 | `npm run build` 0 报错，强烈建议 `vue-tsc` 清零。 |

---

## 六、核心业务链路端到端冒烟（E2E Smoke）（P0 / P1）

> 在**生产镜像/预发环境**（非 mock）按真实用户视角逐条走通：

| 编号 | 业务模块 | 必测路径 | 预期答案 | 级别 |
| :--- | :--- | :--- | :--- | :--- |
| **E-01** | 认证与账号安全 | 注册 → 邮箱验证 → 登录 → 退出 → 忘记密码（6 位验证码重置 + 链接重置）→ 登录后 `/settings/security/password` 修改密码（验证其他设备下线）→ 新密码登录 | 全链路 200，无 500，密码框睁眼/闭眼图标正常切换。 | **P0** |
| **E-02** | 星坊创作与文章编辑器 | 新建文章（富文本/源码切换、表格、图片上传、话题弹窗、封面上传）→ 保存草稿 → 提交审核/发布 → 文章详情页展示 | 无格式错乱，图片可访问，详情页加载星系归属卡片正常。 | **P0** |
| **E-03** | 星册编辑器与书架 | 新建星册（含封面上传、重名校验）→ 添加已有文章 & 创建新章节 → 调整顺序 → 公开页订阅 → `/me/bookshelf` 书架查看 | 封面、章节顺序、书架两栏书册包装与跳转均正确。 | **P0** |
| **E-04** | 星系（Phase 0 + 1） | 申请创建星系 → Admin 后台审批通过 → 进入 `/galaxies/:slug/workbench`（概览/内容/治理/设置）→ 生成站外邀请链接 → 另一账号打开 `/galaxy-invites/:token` 接受加入 → 投稿文章到星系 → 审核通过 → 撤回/退出 → 暂停/恢复/转让星系（含 `X-Recent-Auth`） | 状态流转无并发脏写、过期邀请状态正确落库、4 级权限与审计日志记录准确。 | **P0** |
| **E-05** | 协作邀请 | 在星坊发起作品级协作邀请 → 被邀请人接受 → 确认发起人与被邀请人登录态均未被覆盖 | 无 401 掉线，协作权限生效。 | **P0** |
| **E-06** | 个人互动与收纳 | 收藏夹（弹窗新建/弹窗编辑/移出条目）→ 我的喜欢（筛选/卡片）→ 关注/粉丝（关注与取关）→ 私信 & 通知悬浮卡 | 无空路由跳转、无原始枚举（`ARTICLE`/`SERIES`/`MOMENT`）裸露，时间统一为相对时间/`YYYY/MM/DD`。 | **P1** |
| **E-07** | 管理后台（`xingyu-admin`） | 管理员登录 → 星系管理 3 个 Tab（星系与内容 / 建系申请审批 / 入群审批与成员）→ 冻结/解冻/Slug 重定向 → 驳回必填原因校验 | 驳回原因为空时前端与后端均拦截，操作立即生效。 | **P0** |

---

## 七、部署架构、可观测性与回滚预案（P1）

| 编号 | 检查问题 | 检查方式 | 预期答案 | 可上线标准（Gate） |
| :--- | :--- | :--- | :--- | :--- |
| **O-01** | Nginx / 反向代理与 HTTPS 配置是否完整？ | 检查 `xingyu-web` / `xingyu-admin` 的 SPA `try_files $uri /index.html`、`/api/` 反向代理、WebSocket（如有）、`client_max_body_size`（≥ 10MB 兼容图片上传）、HTTPS 证书与强制跳转 | 刷新任意深层路由（如 `/galaxies/foo/workbench`、`/galaxy-invites/xxx`）不返回 404；上传不触发 413。 | 路由刷新与上传实测通过。 |
| **O-02** | 日志、错误监控与健康检查是否接入？ | 检查后端日志滚动（logback，防止打满磁盘）、Nginx 访问/错误日志、进程守护（systemd / Docker restart policy）与告警 | 日志有大小/天数上限；进程异常退出可自动拉起；5xx 突增可被发现。 | 基础日志滚动 + 健康检查已就位。 |
| **O-03** | 发布与回滚步骤是否演练过？ | 确认旧版 JAR / 前端 dist 保留策略与回滚命令 | 发现 P0 故障时，5–10 分钟内可切回旧版前端与后端包。 | 具备明确回滚 SOP。 |

---

## 八、产品范围边界与体验收尾（P1 / P2）

| 编号 | 检查问题 | 预期答案 | 级别 |
| :--- | :--- | :--- | :--- |
| **P-01** | **星系 v2.0 范围确认**：Phase 2（共创、决议、素材中心、治理案件、注销 5 项前置校验）与 Phase 3（活动、贡献荣誉、日统计、Open API）尚未开发，上线版本是否明确屏蔽相关未实现入口？ | 前端无指向未实现 Phase 2/3 功能的死按钮或 404 链接；用户菜单中空壳入口（`我的群聊`、`关系请求`）保持隐藏。 | **P0** |
| **P-02** | **全站术语一致性**：是否残留旧词「系列」「创作中心」「动态」「普通用户」？ | 全局搜索 `xingyu-web/src` 确认面向用户的文案统一为「星册」「星坊」「此刻」「星友」（代码内部枚举保持 `SERIES`/`MOMENT` 不变）。 | **P1** |
| **P-03** | **基础门面与兜底页**：404 页、空态页、Favicon、页面 `<title>`、隐私政策/社区规则/指南页是否完整？ | 无默认 Vite 图标/标题，`/rules`、`/guide` 等页脚链接全部有效。 | **P1** |
| **P-04** | **多端与浏览器兼容**：主流桌面浏览器（Chrome/Edge/Safari）及常见分辨率（1280px / 1440px / 移动端基本可读）是否无布局错位？ | 顶部导航、工作台吸顶栏、弹窗与表格无严重溢出或遮挡。 | **P2** |

---

## 给下一个 AI 的直接交接指令（可直接复制）

```text
请以这份《上线前检查与验收清单》为基准，对 d:/Coding/project/xingyu-hub 执行上线前全面审计与修复：
1. 严格按 P0 -> P1 顺序逐项核查（G/D/I/S/T/E/O/P），禁止跳过测试、禁止伪造结果、禁止输出 scripts/local-db.properties 中的密码。
2. 优先修复阻塞 P0 的问题（特别是：清理 dump.rdb 并核对分支同步、全量跑通 `mvn test`、修绿 `xingyu-web` 全量 Vitest 用例与 `npm run build`、核查 `xingyu-admin` 的 3 处 vue-tsc 报错与构建、复核 V075-V076 迁移与 application-prod.yml 安全项）。
3. 完成后输出一份《上线前 Go / No-Go 验收报告》，逐条标注【通过 / 未通过 / 需人工在生产环境确认】，并给出最终是否可上线的明确结论与剩余风险清单。
```
