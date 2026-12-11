# uni-app 交付状态审计（2026-12-11）

> 核对基线：`pxczxn` 分支，2026-12-11。范围为 `xingyu-uniapp` 当前页面注册、应用入口、请求/认证/加密/WebSocket 客户端、服务端对应兼容入口。本文是源码静态核对，不代表 HBuilderX 编译、微信开发者工具、真机或平台审核已经执行。

## 1. 结论

<badge color="danger">当前不可视为可交付的消息客户端</badge>

uni-app 目前保留了 10 个页面、3 个 tabBar 入口和一套消息/群聊/个人资料 UI，但核心 API 仍指向旧版 App 登录和 Mars 管理端聊天兼容接口。当前服务端已经停用 App 登录，并将旧聊天表迁出；兼容 Controller 对发送、列表、历史、群聊等接口返回失败、空数据或 no-op。

因此准确状态应标记为：**保留的 uni-app 历史消息端原型，页面与部分客户端逻辑存在，但认证、消息 API 和当前社区消息体系尚未完成迁移对接。** 不能因为页面存在或 WebSocket 路径仍注册，就认定消息、群聊和个人资料功能已经可用。

## 2. 页面与导航现状

当前 `pages.json` 注册 10 个页面：

| 页面路径 | 页面职责 | tabBar |
|---|---|---|
| `pages/index/index` | 消息列表/最近联系人入口 | 是：消息 |
| `pages/login/index` | 登录 | 否 |
| `pages/chat/index` | 私聊页面 | 否 |
| `pages/contacts/index` | 通讯录 | 是：通讯录 |
| `pages/group-chat/index` | 群聊页面 | 否 |
| `pages/group/create` | 创建群聊 | 否 |
| `pages/group/detail` | 群设置/成员管理 | 否 |
| `pages/profile/index` | 我的/个人资料 | 是：我的 |
| `pages/profile/edit` | 编辑资料 | 否 |
| `pages/profile/password` | 修改密码 | 否 |

tabBar 为消息、通讯录、我的三项。页面文件数量不等于功能已验收：聊天、群聊和资料页的实际可用性受下方 API 兼容问题影响。

## 3. 认证链路：当前服务端已停用 App 登录

uni-app 的 `utils/api.js` 将微信登录指向：

```text
POST /api/v1/app/auth/login
```

但服务端 [AppAuthController](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/api/controller/AppAuthController.java) 的 `login`、`profile`、`updateProfile`、`password`、`uploadAvatar` 均返回：

```text
App 登录已停用，请使用社区账号登录
```

当前社区账号登录入口在 `POST /api/v1/auth/login`，由 [CommunityAuthController](../../xingyu-server/xingyu-api/xingyu-community-api/src/main/java/top/pxczxn/xingyu/web/controller/CommunityAuthController.java) 处理；它返回社区 session token，并通过 `satoken` 响应头提供 token。

但 uni-app 当前 API 封装没有切换到该登录流程：

- `wxLogin` 仍请求已停用的 `/api/v1/app/auth/login`。
- `getAppProfile`、`updateAppProfile`、`uploadAvatar`、`changeAppPassword` 仍请求已停用的 AppAuthController 路由。
- `getUserInfo`、`getProfile`、`updateProfile`、`changePassword` 指向 `/api/v1/auth/info`、`/profile`、`/password`；当前 CommunityAuthController 并未声明这些旧方法路径。
- `logout` 指向 `/api/v1/app/auth/logout`，该旧入口仍调用管理端 Sa-Token logout，不等同社区账号的社区 session logout。

**交付影响：** 新安装用户无法通过当前登录页建立可用的社区 session；本地残留 token 也不能证明其属于当前社区身份体系。

## 4. 请求头与服务端身份不匹配

[utils/request.js](../../xingyu-uniapp/utils/request.js) 当前把本地 token 放入：

```text
Authorization: <token>
```

当前社区 API 的 `CommunityAuthInterceptor` 从 `satoken` 请求头读取社区 session；Web 客户端也按社区约定发送 `satoken`。uni-app 请求封装没有设置该请求头。

这意味着即使手动写入一个有效社区 token，当前请求封装仍未按社区 API 的认证协议发送它。切换社区登录流程时必须同时统一 token 存储、请求头、401 处理、登出和 WebSocket 握手，不能只替换登录 URL。

## 5. 消息与群聊 API：仍指向旧兼容层

`utils/api.js` 当前大量请求管理端旧路径：

- 私聊：`/api/v1/admin/sys/chat/**)
- 群聊：`/api/v1/admin/chat/group/**)
- 文件：`/api/v1/admin/sys/file/upload`
- 通知：`/api/v1/admin/sys/notice/my`

服务端当前兼容实现明确标记为旧版 Mars API：

### 5.1 私聊兼容层

[SysChatCompatController](../../xingyu-server/xingyu-api/xingyu-admin-api/src/main/java/top/pxczxn/xingyu/admin/controller/message/SysChatCompatController.java)：

- `send` 返回“私聊功能已迁移，请使用社区消息 API”。
- `history`、`contacts`、`blacklist` 返回空集合/空分页。
- `unread-count` 返回 0。
- `online`、`blocked` 返回 false。
- `read`、`clear`、`block`、`unblock` 返回空成功，不执行当前社区消息业务。

### 5.2 群聊兼容层

[SysGroupChatCompatController](../../xingyu-server/xingyu-api/xingyu-admin-api/src/main/java/top/pxczxn/xingyu/admin/controller/message/SysGroupChatCompatController.java)：

- `create` 和 `sendMessage` 返回“群聊功能已迁移，请使用社区消息 API”。
- `list`、`members`、`messages` 返回空集合/空分页。
- `detail` 返回 404 群聊不存在。
- `update`、`dissolve`、`quit`、成员增删、转让群主等兼容方法返回空成功，不代表真正修改社区会话数据。

这些接口的“200/空成功”不能被客户端当作真实业务成功。当前 UI 可能出现创建成功、退出成功等假阳性状态，但后端数据并未按社区会话模型变更。

## 6. WebSocket：旧通道仍注册，但不是当前社区消息通道

服务端 [WebSocketConfig](../../xingyu-server/xingyu-api/xingyu-admin-api/src/main/java/top/pxczxn/xingyu/admin/websocket/WebSocketConfig.java) 同时注册：

| 路径 | Handler | 握手身份 | 当前定位 |
|---|---|---|---|
| `/ws/message` | MessageWebSocketHandler | 通用 Sa-Token `StpUtil.getLoginIdByToken` | 旧管理端消息通道 |
| `/ws/community/chat` | CommunityChatWebSocketHandler | CommunitySession，读取 query token 或 `satoken` header | 当前社区私聊/群聊推送 |
| `/ws/ssh` | SshWebSocketHandler | 管理端 token + SSH 握手校验 | 管理端终端 |

uni-app 当前连接 `/ws/message?token=...`，不是当前社区消息通道 `/ws/community/chat`。新社区 WebSocket 的消息事件结构、用户 ID 和认证上下文都不同。

旧 `MessageWebSocketHandler` 维护单用户单连接，新的 `CommunityChatWebSocketHandler` 支持同用户多 session，并将实时推送定位为辅助通道；消息写入和离线补齐由社区 HTTP API/sequence 处理。uni-app 当前没有接入这一套 sequence 回补协议。

## 7. 文件上传、通知与加密

- 文件上传仍走 `/api/v1/admin/sys/file/upload`，不是当前社区文件上传 API `/api/v1/files`。
- 通知仍走管理端 `/api/v1/admin/sys/notice/my`，不是当前社区通知中心 API `/api/v1/notifications`。
- `utils/crypto.js` 仍使用旧式静态 AES 配置和 CryptoJS CTR 解密；代码会剥离 GCM tag，但不执行 GCM tag 认证校验。它不是 Admin 当前 XYC1 ECDH/HKDF/AES-GCM 会话协议的等价实现，不能把该解密逻辑视为完整的认证加密。
- 加密配置从 `/api/v1/admin/crypto/config` 读取；该接口属于管理端加密配置，不能据此证明社区 API 响应需要或支持同一套静态 AES 密钥。

## 8. 运行与发行阻碍

| 项目 | 当前配置 | 交付影响 |
|---|---|---|
| API Base URL | `http://localhost:7779` 写死在 request.js | 真机/生产环境不能使用设备自己的 localhost 访问开发电脑或生产服务 |
| Crypto Base URL | `http://localhost:7779` 再次写死 | 与 API 地址一样缺少环境配置 |
| 认证头 | `Authorization` | 与当前社区 API 的 `satoken` 不一致 |
| 微信 AppID | manifest 顶层及 mp-weixin appid 均为空 | 未配置真实小程序身份，不能直接作为正式发行包 |
| URL 校验 | mp-weixin `urlCheck: false` | 开发配置，正式发布前需按平台要求配置合法域名并启用校验 |
| package scripts | 未声明 scripts | 不能通过 npm run dev/build/test 启动；需 HBuilderX/uni-app CLI 工具链 |
| 自动化测试 | 无专属 CI workflow、无可引用的完整测试结果 | 未建立稳定的自动化交付门禁 |
| 全局标题/主题 | `pages.json` 标题仍为“ Mars办公 ”，使用微信绿与灰底 | 存在旧项目品牌残留，需视觉统一 |
| 平台权限 | manifest 声明多项 Android 权限、微信 userLocation/chooseAddress 信息 | 发行前需按实际功能核对最小权限与隐私合规 |

## 9. 当前交付状态

| 子系统 | 源码状态 | 可交付判断 |
|---|---|---|
| 页面壳与 tabBar | 10 页注册、3 个 tabBar | 存在 |
| 登录 | 页面存在，但调用的 App 登录 API 已停用 | 不可用 |
| 私聊 | 页面存在，调用旧兼容 API 返回失败/空数据 | 不可用 |
| 群聊 | 页面存在，调用旧兼容 API 返回失败/空数据/no-op | 不可用 |
| 通讯录 | 页面存在，依赖旧 chat users/group list API | 数据链路未迁移 |
| 个人资料 | 页面存在，App profile API 已停用 | 不可用 |
| 修改密码 | 页面存在，App password API 已停用 | 不可用 |
| 文件上传 | 指向旧管理端文件接口 | 未迁移 |
| 通知 | 指向管理端旧通知接口 | 未迁移 |
| 实时消息 | 仍连旧 `/ws/message`，未接社区 WebSocket/sequence 回补 | 未迁移 |
| 构建/发布 | 缺 appid、环境地址和自动化构建门禁 | 未完成 |

## 10. 后续重启该工程时的必要步骤

本轮只审计，不自动重构。若决定继续维护 uni-app，建议按依赖顺序处理：

1. 先确定它是继续做小程序/多端客户端，还是保留为历史原型；明确平台与产品范围。
2. 设计社区账号登录接入：调用当前 `/api/v1/auth/login`，统一使用 `satoken`，实现社区登出和用户资料读取。
3. 替换旧私聊/群聊 API：按当前 `/api/v1/messages`、`/api/v1/me/**`、`/api/v1/notifications` 和会话模型重新设计客户端数据结构。
4. 将 WebSocket 切换至 `/ws/community/chat`，对齐握手、消息 envelope、断线重连和 REST sequence 回补。
5. 替换文件上传为社区文件 API，核对私有媒体访问权限。
6. 移除旧 AES-CTR 解密方案，按社区 API 实际响应协议决定是否需要加密；不要复用 Admin XYC1。
7. 将 localhost 改为按 HBuilderX/uni-app 构建环境区分的 API/WSS 地址；配置平台 AppID、合法域名、隐私声明和最小权限。
8. 建立至少覆盖登录、消息历史、发送、群聊成员、文件、通知、断线补齐的测试，再做真机联调。

在第 2–4 步完成前，不建议把当前工程作为星语正式消息客户端对外发布。
