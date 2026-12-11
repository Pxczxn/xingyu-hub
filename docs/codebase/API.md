# 后端 API 总览

> 核对基线：`pxczxn` 分支，2026-12-11。本文按 Controller 的类级/方法级映射和全局 API 前缀整理，是代码导航索引，不是 OpenAPI/Swagger 规范文件，也不是完整的请求/响应字段契约。参数、权限、状态码和 DTO 以对应 Controller、Service 与测试为准。

## 1. 全局前缀规则

[ApiPrefixConfig](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/api/ApiPrefixConfig.java) 按 Controller 所属包自动增加前缀：

| Controller 包 | 完整 API 前缀 | 说明 |
|---|---|---|
| `top.pxczxn.xingyu.admin.*` | `/api/v1/admin` | 管理端 API |
| `top.pxczxn.xingyu.web.*` | `/api/v1` | 社区 API |
| `top.pxczxn.xingyu.api.*` | `/api/v1` | Starter/应用级 API |

完整 URL = 全局前缀 + Controller 类级 `@RequestMapping`（如有）+ 方法级映射。社区 Controller 有些没有类级 `@RequestMapping`，其方法映射直接挂在 `/api/v1` 下。

### 应用级端点

| API 路径 | Controller | 说明 |
|---|---|---|
| `GET /api/v1/health` | HealthController | 返回应用级 `status=UP`，可回显 `X-Request-Id`；不执行 MySQL/Redis 等依赖的深度健康检查。 |

## 2. 社区 API

社区端使用 `satoken` 请求头承载社区 session。公开 GET、可选身份 GET 和必须登录的写操作应按具体路由区分，不能将整个 `/api/v1/**` 简化为全部公开或全部强制登录。

| API 路径前缀 / 路径 | Controller | 主要职责 |
|---|---|---|
| `/api/v1/auth` | CommunityAuthController | 注册、登录、验证码、短信注册、邮箱验证、密码恢复、重新认证、账号停用/恢复流程 |
| `/api/v1/home`、`/api/v1/me/home`、`/api/v1/discover/**` | CommunityHomeController | 首页组合数据、个人首页、发现导航和发现内容 |
| `/api/v1/search` | CommunitySearchController | 全站搜索 |
| `/api/v1/articles/**`、`/api/v1/me/articles/**`、`/api/v1/me/trash` | CommunityArticleController | 文章公开读取、个人文章、草稿、版本、送审、定时送审、回收站 |
| `/api/v1/series/**`、`/api/v1/me/series/**` | CommunitySeriesController | 系列浏览、分类、搜索、创作管理、订阅和阅读进度 |
| `/api/v1/topics/**` | CommunityTopicController | 话题列表、详情、内容和创作者 |
| `/api/v1/creators/**` | CommunityCreatorController | 创作者发现和相关话题 |
| `/api/v1/u/**`、`/api/v1/users/**` | CommunityUserController | 用户公开资料、作品、动态、关注者与关注关系 |
| `/api/v1/me/**` | CommunityMeController | 个人资料、隐私、会话管理、收藏/书架、阅读记录、举报、动态、屏蔽、活动、星系、协作、API Token 等个人中心能力 |
| `/api/v1/likes/**`、`/api/v1/follows/**`、`/api/v1/comments/**`、`/api/v1/bookmarks/**` | CommunitySocialController | 点赞、关注、评论和收藏状态/操作 |
| `/api/v1/moments/**` | CommunityMomentController | 动态列表、详情、创建、编辑和回收 |
| `/api/v1/notifications/**` | CommunityNotificationController | 通知列表、未读数、标记已读和全部已读 |
| `/api/v1/messages/**` | CommunityMessageController | 私聊/群聊会话、消息历史、增量回补、发送、撤回、已读、附件和群管理 |
| `/api/v1/reports/**` | CommunityModerationController | 用户举报、我的举报等 |
| `/api/v1/appeals/**` | CommunityAppealController | 用户申诉 |
| `/api/v1/events/**` | CommunityEventController | 活动详情、活动投稿信息 |
| `/api/v1/guide/**` | CommunityGuideController | 指南页面读取 |
| `/api/v1/announcements/**` | CommunityAnnouncementController | 社区公告读取 |
| `/api/v1/galaxies/**` | CommunityGalaxyController | 星系列表/详情、成员、加入申请、内容推荐、邀请、成员管理和转让 |
| `/api/v1/explore/**` | CommunityExploreController | 探索地图、导航、Feed、个人探索配置和领域申请 |
| `/api/v1/spaces/**`、`/api/v1/me/creation-space/**` | CommunitySpaceController、CommunityCreationSpaceController | 创作空间公开页/作品与个人空间分类管理 |
| `/api/v1/collections/**` | CommunityCollectionController | 收藏集公开读取 |
| `/api/v1/collaboration/**` | CommunityCollaborationController | 协作邀请解析、接受和拒绝 |
| `/api/v1/files/**`、`/api/v1/media/**` | CommunityFileController、CommunityMediaController | 社区文件上传与公开/私有媒体访问 |
| `/api/v1/open/**` | CommunityOpenApiController | API Token 授权的开放接口 |
| `/api/v1/public/config` | CommunityPublicController | 公开站点配置 |
| `/api/v1/articles/{articleId}/seo`、`/api/v1/sitemap.xml`、`/api/v1/feed.xml` | CommunitySeoController | SEO 元信息、站点地图和 Feed XML |

### 社区接口注意事项

- `CommunityWebConfig` 注册社区认证拦截器和 Open API 拦截器；游客可访问的 GET 仍可能解析可选 token，以返回 viewer-scoped 字段。
- `/api/v1/open/**` 使用独立 API Token，不等同普通社区 session。
- 消息相关接口应结合 WebSocket sequence、REST 回补和消息游标一起理解。
- 文章公开读取应沿 ArticleAccessService/AccessPolicy 核验；搜索索引存在独立筛选/刷新逻辑。
- 文章送审、审核通过、发布指针更新、正式版本读取是分离的业务阶段。

## 3. 管理端 API

管理端前缀统一为 `/api/v1/admin`，使用管理端 Sa-Token 登录态。下表是 Controller 的主要类级路由前缀；方法级映射通常提供分页、详情、创建、更新、删除、状态变更或专用动作。

| API 路径前缀 | Controller / 控制器 | 主要职责 |
|---|---|---|
| `/auth` | AdminAuthController | 管理端登录、登出、验证码、个人信息和密码 |
| `/crypto`、`/crypto/session` | CryptoController、CryptoSessionController | 加密配置、公钥和 XYC1 会话握手 |
| `/community/users` | AdminCommunityUserController | 社区用户查询、详情、审核、重置密码和状态恢复 |
| `/community/deactivation` | AdminDeactivationController | 账号停用/恢复申请审核 |
| `/review` | AdminReviewController | 内容审核队列与裁决 |
| `/moderation` | AdminModerationController、AdminModerationQueueController | 治理案件、举报队列、申诉队列与裁决 |
| `/topics` | AdminTopicController | 话题维护、别名、层级调整与合并 |
| `/community/events` | AdminEventController | 活动管理与投稿审核 |
| `/community/galaxies` | AdminGalaxyController | 星系管理、成员/内容/加入申请/内容推荐/建系申请处理 |
| `/community/featured` | AdminFeaturedController | 运营精选 |
| `/community/guide-pages` | AdminGuideController | 指南 CMS |
| `/community/search-index` | AdminSearchIndexController | 搜索索引健康查询和重建 |
| `/operations` | OperationsOverviewController | 运营概览 |
| `/operations/announcements` | AdminAnnouncementController | 运营公告 |
| `/operations/content` | AdminContentAssetController | 文章、动态、系列等内容资产运营状态 |
| `/operations/groups` | AdminGroupController | 群聊运营巡查 |
| `/sys/user`、`/sys/role`、`/sys/menu` | SysUserController、SysRoleController、SysMenuController | 管理员、角色、菜单权限 |
| `/sys/dept`、`/sys/post` | SysDeptController、SysPostController | 组织部门与岗位 |
| `/sys/dict/type`、`/sys/dict/data` | SysDictTypeController、SysDictDataController | 字典类型与字典数据 |
| `/sys/config-group` | SysConfigGroupController | 分组系统配置、支付/邮件/短信测试等 |
| `/system/customer` | SysCustomerController | 客户资料管理 |
| `/sys/file`、`/sys/file-group`、`/sys/file-config` | SysFileController、SysFileGroupController、SysFileConfigController | 文件、分组、存储配置 |
| `/files/**` | FileAccessController | 管理端文件访问入口 |
| `/tool/gen` | GenController | 数据库表导入、代码生成预览/下载/生成/同步 |
| `/sys/notice` | SysNoticeController | 管理端通知发布、收件箱和发送记录 |
| `/sys/chat`、`/chat/group` | SysChatCompatController、SysGroupChatCompatController | 历史消息/群聊兼容路由；不能据路由存在推断旧消息接口仍完整可用 |
| `/dashboard` | DashboardController | 管理端统计数据 |
| `/monitor`、`/monitor/job`、`/monitor/api-access` | MonitorController、SysJobController、ApiAccessLogController | 在线用户、缓存、服务监控、定时任务、API 访问统计 |
| `/monitor/loginlog`、`/monitor/operlog`、`/monitor/server-manager` | SysLoginLogController、SysOperLogController、SysServerController | 登录日志、操作日志和服务器连接配置 |
| `/wechat` | WechatController | 小程序登录/手机号、公众号 OAuth 与菜单管理 |

### 管理端权限注意事项

- 登录认证、角色权限、按钮权限和后端数据范围是不同层次。
- 前端静态导航不等于服务端权限配置；隐藏菜单不构成安全边界。
- 社区管理路由有额外角色断言；系统管理路由的权限注解仍需结合 Sa-Token 配置阅读。
- 本文未对所有接口逐个做匿名、低权限、跨用户 ID 和越权请求测试。

### 3.1 旧聊天兼容路由状态

`/sys/chat/**` 与 `/chat/group/**` 仍然注册，但属于 Mars 旧版兼容层：私聊发送、群聊创建/发送返回迁移失败；历史、联系人、群成员和消息列表返回空数据；部分清理/屏蔽/群管理操作仅返回空成功，不代表社区消息数据已变更。不要将这些 HTTP 200/空成功当作消息业务成功。详见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 4. 应用级与旧 App 接口

| 完整路径 | Controller | 当前状态 |
|---|---|---|
| `GET /api/v1/health` | HealthController | 健康状态响应，可回显请求头中的 X-Request-Id |
| `POST /api/v1/app/auth/login` | AppAuthController | 旧 App 登录已停用，返回“App 登录已停用，请使用社区账号登录” |
| `POST /api/v1/app/auth/sms-code` | AppAuthController | 旧短信验证码入口仍有实现；不代表 App 登录链路可用 |
| `GET/PUT /api/v1/app/auth/profile`、`POST /api/v1/app/auth/password`、`POST /api/v1/app/auth/upload-avatar` | AppAuthController | 旧 App 资料/密码/头像接口返回停用错误 |
| `POST /api/v1/app/auth/logout` | AppAuthController | 仍调用管理端 Sa-Token logout，不等同社区 session logout |
| 命令行参数（非 HTTP 路径） | BootstrapMain | 启动类识别特定业务命令后转交 CLI；必须按命令要求显式指定 profile，不注册为 Web API |

uni-app 当前仍调用上述旧 App 接口；页面迁移状态见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 5. API 契约核对方式

新增或修改接口时，至少同步核对：

1. 全局前缀、类级映射、方法级 HTTP 动词和路径。
2. 请求参数来源（path/query/header/body）与必填规则。
3. 身份体系：管理端 Sa-Token、社区 session、Open API Token 或游客。
4. 资源归属校验：当前用户是否有权读取/修改目标 ID。
5. 状态前置条件与重复提交语义。
6. 分页/游标语义、排序稳定性和批量加载策略。
7. 统一响应结构、异常映射和客户端实际解析方式。
8. 对应 Controller/Service 测试，以及必要的前端 API 契约测试。

本文件不替代逐接口参数/响应字段文档。涉及复杂状态机的接口应在对应领域文档或测试中说明，不要只在本表增加一个 URL 就认为契约已完整。
