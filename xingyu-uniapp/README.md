# 星语 uni-app 移动端工程

`xingyu-uniapp` 是独立的 uni-app / Vue 3 工程，当前仓库保留消息列表、私聊、群聊、通讯录和个人资料等 10 个页面，以及消息/通讯录/我的三个 tabBar 入口。

**当前状态：历史消息端原型，尚未完成与现行社区账号、消息和文件 API 的迁移对接。** 页面存在不代表功能已可用：当前 App 登录接口已停用，旧私聊/群聊兼容 API 返回失败、空数据或 no-op，WebSocket 也仍使用旧消息通道。请先阅读 [uni-app 交付状态审计](../docs/audit/2026-12-11-uniapp-delivery-audit.md)。

## 工程环境

- 使用 HBuilderX / uni-app 对应工具链打开本目录。
- 当前 manifest 配置 Vue 3。
- 当前 package.json 仅声明 `crypto-js` 与 `uview-plus` 依赖，没有 `scripts` 字段。
- 不支持直接照搬 Web/Admin 的 `npm run dev`、`npm run build` 或 `npm test` 命令。
- 正式发行前必须设置真实平台 AppID、API/WSS 地址、合法域名和隐私权限配置。

## 页面结构

| 页面 | 用途 |
|---|---|
| `pages/index/index` | 消息列表 |
| `pages/login/index` | 登录 |
| `pages/chat/index` | 私聊 |
| `pages/contacts/index` | 通讯录 |
| `pages/group-chat/index` | 群聊 |
| `pages/group/create` | 创建群聊 |
| `pages/group/detail` | 群设置 |
| `pages/profile/index` | 我的 |
| `pages/profile/edit` | 个人资料编辑 |
| `pages/profile/password` | 修改密码 |

页面注册和 tabBar 以 [pages.json](./pages.json) 为准，平台发行配置见 [manifest.json](./manifest.json)。

## 重要集成边界

- `utils/request.js` 和 `utils/crypto.js` 当前把 API 地址写死为 `http://localhost:7779`，不适用于真实设备或生产发布。
- 请求封装使用 `Authorization` 头，而当前社区 API 使用 `satoken`。
- 登录仍请求已停用的 `/api/v1/app/auth/login`。
- 私聊/群聊仍请求旧管理端兼容路径；服务端已迁移到社区消息模型。
- WebSocket 当前连接 `/ws/message`，当前社区实时消息通道为 `/ws/community/chat`。

在认证和消息 API 完成迁移前，不要将本工程描述为已交付的社区消息客户端。
