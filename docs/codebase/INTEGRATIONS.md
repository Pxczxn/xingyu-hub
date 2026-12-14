# 集成、存储与认证边界

> 核对基线：`pxczxn` 分支，2026-12-11。本文记录仓库当前可见的集成实现与配置边界；不代表第三方账号已开通、生产服务可用或安全测试已完成。

## 1. 集成总览

| 接入面 | 当前实现 | 关键边界 |
|---|---|---|
| 管理端 HTTP | `/api/v1/admin/**`；Sa-Token 管理端登录态、角色/权限校验 | 与社区用户 session 分离；具体权限需沿拦截器和注解解析路径核对 |
| 社区 HTTP | `/api/v1/**`；请求头使用 `satoken`，由社区拦截器解析自有 session 并建立 CommunityAuthContext | 不直接复用管理端登录态；部分 GET 支持游客或可选身份 |
| Open API | `/api/v1/open/**`；`Authorization` 携带独立社区 API Token | 通过 Token scope 做二次授权；scope 覆盖面需逐接口核验 |
| Admin 响应加密 | XYC1：ECDH 建立会话、HKDF 派生响应密钥、AES-256-GCM 封装响应 | 当前是管理端响应加密，不是所有端的双向加密 |
| Web 聊天 | `/ws/community/chat?token=...`，客户端有心跳、重连和 REST sequence 回补逻辑 | 多实例、断线重放和服务端部署拓扑仍需运行验证 |
| uni-app 实时通信 | 工程仍使用旧路径 `/ws/message?token=...` | 与 Web 的 socket 路径/协议不是同一套，移动端真机联调状态不能由源码推断 |
| 文件存储 | `sys_file`、`sys_file_config` 元数据；infra 提供本地/对象存储适配 | 生产桶、权限策略、生命周期和供应商配置以真实环境为准 |
| 邮件、短信、支付、微信、社交登录 | infra 中存在相应适配模块和业务入口 | 模块存在不代表商户账号、模板、配额或生产凭据已配置 |
| MySQL | 业务表、迁移台账、可靠事件 outbox、Quartz 持久化数据 | 迁移脚本有不同安全等级；不能混用重建与增量升级工具 |
| Redis | 缓存、会话相关能力及测试隔离配置 | 测试 profile 与测试库重建脚本的 Redis DB 编号目前不一致，见下文 |

## 2. API 与认证

### 2.1 路由前缀来源

[ApiPrefixConfig](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/api/ApiPrefixConfig.java) 根据 Controller 所属 Java 包添加全局前缀：

- `top.pxczxn.xingyu.admin` 下的 REST Controller：`/api/v1/admin`。
- `top.pxczxn.xingyu.web` 与 `top.pxczxn.xingyu.api` 下的 REST Controller：`/api/v1`。

因此 Controller 上的 `@RequestMapping` 通常只是模块内路径，不是完整 URL。完整路径需将全局前缀、类级映射和方法级映射组合起来。接口分类与控制器入口见 [API 总览](./API.md)。

### 2.2 管理端身份

管理端使用 Sa-Token 管理登录态。权限配置位于 [SaTokenConfig](../../xingyu-server/xingyu-core/xingyu-system/src/main/java/top/pxczxn/xingyu/system/config/SaTokenConfig.java)，权限集合实现见 [StpInterfaceImpl](../../xingyu-server/xingyu-core/xingyu-system/src/main/java/top/pxczxn/xingyu/system/config/StpInterfaceImpl.java)。

注意事项：

- 管理端登录、角色、权限和社区用户身份不是同一套模型。
- 社区审核、治理等管理路由有额外的管理员角色限制。
- 历史上 CGLIB 代理场景下权限注解读取曾出现问题；当前配置通过 Spring AnnotationUtils 读取注解，并对部分社区管理路由增加运行时角色断言。
- 菜单显示、前端路由可进入、后端接口授权是三个不同层次。前端导航存在硬编码静态分组，服务端菜单只为缺失路由补充动态路由，不能把“菜单隐藏”当作后端授权。

以上是源码路径说明，不等同于已完成越权渗透测试。权限变更后 SaSession 缓存失效是否覆盖全部场景仍需专门验证。

### 2.3 社区身份与游客请求

社区端由 [CommunityWebConfig](../../xingyu-server/xingyu-api/xingyu-community-api/src/main/java/top/pxczxn/xingyu/web/config/CommunityWebConfig.java) 注册认证拦截器。拦截器负责解析社区 session、校验撤销/过期状态、账号状态和强制改密状态，并建立请求级 CommunityAuthContext。

- 一部分公开 GET 允许不带 token；如果带了有效 token，则响应可包含 viewer-scoped 字段（例如关注、收藏或未读状态）。
- 可选 token 无效时，部分公开读取会退化为游客上下文；需要身份的写操作应明确拒绝。
- 请求结束后清理请求级身份上下文。
- 文件上传、私有媒体读取、消息、个人中心等路由需要特别核对是否进入社区认证拦截器范围。

不要仅凭 Controller 方法中出现 `requireUser()` 就假定拦截器一定生效；排查时要同时检查全局路径、拦截器匹配和测试覆盖。

### 2.4 Open API Token

Open API 走独立的 `CommunityOpenApiInterceptor`，从 Authorization 头解析 API Token 并设置 Open API 上下文；Controller 再通过 scope 校验授权。例如 [CommunityOpenApiController](../../xingyu-server/xingyu-api/xingyu-community-api/src/main/java/top/pxczxn/xingyu/web/controller/CommunityOpenApiController.java) 中读取个人资料和文章接口分别检查 `read:profile`、`read:articles`。

API Token 不应与普通社区登录 token 混用。Token 只保存哈希/前缀等信息的设计和实际撤销语义，需查看对应 Service 与表结构。

## 3. 管理端 XYC1 响应加密

相关代码：

- 前端协议：[protocol.ts](../../xingyu-admin/src/utils/crypto/protocol.ts)
- 前端会话：[session.ts](../../xingyu-admin/src/utils/crypto/session.ts)
- 前端请求：[request.ts](../../xingyu-admin/src/utils/request.ts)
- 后端响应密码模块：[Xyc1ResponseCipher.java](../../xingyu-server/xingyu-infra/xingyu-crypto/src/main/java/top/pxczxn/xingyu/crypto/engine/Xyc1ResponseCipher.java)
- 后端 Advice：[EncryptResponseBodyAdvice.java](../../xingyu-server/xingyu-infra/xingyu-crypto/src/main/java/top/pxczxn/xingyu/crypto/advice/EncryptResponseBodyAdvice.java)

当前协议的主要步骤为 ECDH 会话协商、HKDF 派生响应密钥、AES-256-GCM 加密响应数据；信封包含会话/请求标识、时间戳、nonce 和 AAD。是否启用由服务端配置决定。

**重要限制：**

1. 该能力主要针对管理端响应；社区 Controller 被排除在该 Advice 的加密范围之外。
2. 请求体解密 Advice 尚未实现完整解密流程。
3. 缺少加密会话头时存在跳过响应加密的处理分支。
4. 不能据此推断所有请求均加密，也不能宣称防重放、前向安全、密钥轮换和端到端安全已经完整验收。

## 4. WebSocket 与消息兼容边界

| 客户端 | 连接路径 | 代码位置 | 注意事项 |
|---|---|---|---|
| Web | `/ws/community/chat?token=...` | [ChatSocketProvider](../../xingyu-web/src/features/chat/ChatSocketProvider.tsx) | 由 Provider 统一管理连接；客户端实现心跳、重连及 REST sequence 回补 |
| uni-app | `/ws/message?token=...` | [websocket.js](../../xingyu-uniapp/utils/websocket.js) | 使用旧消息通道；需要与当前服务端握手和消息协议逐项对账 |

uni-app 当前仍调用已停用的 `/api/v1/app/auth/login` 与旧管理端 `/api/v1/admin/sys/chat/**`、`/api/v1/admin/chat/group/**` 兼容 API。AppAuthController 的登录/资料/密码/头像入口返回停用错误；SysChatCompatController 和 SysGroupChatCompatController 对消息、群聊接口返回迁移提示、空数据或 no-op。客户端请求封装还发送 `Authorization`，而当前社区 API 读取 `satoken`。因此 uni-app 当前不能视为已接入社区账号和消息系统。详见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 5. 数据存储

### 5.1 MySQL

MySQL 是主要业务数据存储。典型数据包括管理端用户/角色/菜单/日志、社区账号/session、内容/社交/消息/活动/星系/治理/协作、文件元数据、可靠事件 outbox 和 Quartz 持久化任务数据。

当前迁移脚本序列为 V000–V074（75 个版本文件），详见 [SQL README](../../sql/README.md) 与 [数据库数据字典](../../sql/DATA-DICTIONARY.md)。

### 5.2 Redis：测试隔离配置存在不一致

当前开发配置使用 Redis DB 6；[application-test.yml](../../xingyu-server/xingyu-starter/src/test/resources/application-test.yml) 仍将测试应用连接固定为 DB 7。

但 [rebuild-test-db.sh](../../sql/rebuild-test-db.sh) / PowerShell 版本的重建脚本要求显式设置 `TEST_REDIS_DB`，并只允许 9–15；它清理的是该变量指定的 Redis DB。**这与测试应用实际连接 DB 7 不一致**：仅运行重建脚本并不意味着 DB 7 被清空。CI workflow 目前也没有设置 `TEST_REDIS_DB`，而脚本在该变量为空时会 fail-fast。

因此当前 CI 的测试库重建步骤与脚本/测试 profile 之间存在需要对齐的配置问题。文档先记录实际配置，不擅自替代码选择 DB 编号。修复时应统一：测试应用连接的 DB、重建脚本清理的 DB、CI 显式环境变量三者必须相同。

### 5.3 文件存储

V052 为 `sys_file` 增加文件配置关联、业务用途、公开/私有可见性、所有者和生命周期字段，并为 `sys_file_config` 增加公私桶元数据。文件发布/提升路径应结合 File Service、PublicationService 和存储适配器一起阅读。

数据库字段存在不代表线上桶已经创建或访问策略已配置。生产 bucket 名、endpoint、密钥、CORS、CDN 和生命周期策略均需以部署配置核实。

## 6. 凭据与环境配置

- dev profile 从环境变量及可选本地 properties 读取数据库凭据；本地真实配置应放在 Git 忽略文件中。
- prod profile 要求提供 DB_URL、DB_USERNAME、DB_PASSWORD 和 Redis DB 等必要参数；服务端默认绑定回环地址，可由 SERVER_ADDRESS 覆盖。
- test profile 使用独立的测试数据库配置和测试账号；测试数据库重建脚本另需管理员凭据。
- 不要把真实密码、Token、RSA 私钥、对象存储密钥或第三方凭据写入仓库文档和示例。

生产配置启用了默认管理员口令守卫策略，但守卫在真实部署中的触发效果仍需部署验收。配置控制器中关于 RSA 私钥迁出配置 JSON 的待办也应继续跟踪。

## 7. 可靠事件与失败语义

可靠事件相关实现位于 [ReliableEventConsumer](../../xingyu-server/xingyu-core/xingyu-platform/src/main/java/top/pxczxn/xingyu/core/event/ReliableEventConsumer.java)、[ReliableEventMapper](../../xingyu-server/xingyu-core/xingyu-platform/src/main/java/top/pxczxn/xingyu/core/event/ReliableEventMapper.java) 和租约恢复组件。

当前代码事实：

- 消费轮询默认 5 秒一次，批次大小 20。
- 认领租约为 30 秒。
- poll 开始时先恢复过期 PROCESSING 租约。
- 未超过最大尝试次数的过期记录回退到 FAILED，并设置 60 秒后重试；达到上限的记录进入 ISOLATED。
- 结果更新带 lease_until 条件作为 fencing，失去租约的 worker 不能覆盖新 worker 的结果。

因此旧版文档中“PROCESSING 永远无法过期重领”的描述已过时。V053 增加 `(status, lease_until)` 索引，配合当前 Mapper 的回收逻辑。

仍然存在的语义边界：Handler 副作用与最终 SUCCESS 状态写入不是一个可证明的 exactly-once 整体事务。事件重试可能再次运行已执行过的 Handler；处理器应考虑幂等或重复执行。

## 8. 可观测性与未验证项

- dev 开启 Druid 与 SQL monitor；prod 配置关闭 Druid Web 监控页及 SQL monitor。
- 管理端有 API 访问统计、操作日志、登录日志、服务器监控等代码入口。
- 可靠事件可按状态统计积压，并提供索引健康/重建入口。
- 外部供应商可用性、真实生产凭据、集中日志、分布式 trace、告警投递、SLO、多实例 WebSocket 和生产存储策略未在本轮实测。

## 9. 主要证据

- [API 前缀](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/api/ApiPrefixConfig.java)
- [社区认证拦截器配置](../../xingyu-server/xingyu-api/xingyu-community-api/src/main/java/top/pxczxn/xingyu/web/config/CommunityWebConfig.java)
- [管理端 Sa-Token 配置](../../xingyu-server/xingyu-core/xingyu-system/src/main/java/top/pxczxn/xingyu/system/config/SaTokenConfig.java)
- [Web 请求客户端](../../xingyu-web/src/api/client.ts)
- [Admin 请求客户端](../../xingyu-admin/src/utils/request.ts)
- [uni-app 请求客户端](../../xingyu-uniapp/utils/request.js)
- [可靠事件消费者](../../xingyu-server/xingyu-core/xingyu-platform/src/main/java/top/pxczxn/xingyu/core/event/ReliableEventConsumer.java)
- [SQL 迁移目录](../../sql/README.md)
