# 星语产品功能总表

> **核对基线：** pxczxn 分支，2026-12-11。本文按当前 Web 路由/feature 目录、Admin views、uni-app pages 和相关接口代码整理。这里的“已存在”表示源码中有页面、路由或模块，不等于每条业务链都完成了浏览器端到端、真机或生产验收。

## 1. 产品端概览

| 产品端 | 当前源码规模 | 定位 | 交付判断 |
|---|---|---|---|
| Web 用户端 | 28 个 feature 领域；104 个 React Router Route 声明；92 个非测试页面 TSX | 当前主要社区产品入口 | 主产品页面与业务 API 已形成较完整结构；具体路由/认证边界见 Web 路由审计 |
| Admin 管理端 | 15 个 views 领域；42 个 Vue 文件；56 个字面静态路由路径，另有 3 条数组映射生成的运营路由 | 内容、用户、社区治理和系统运维 | 管理页面覆盖较广；动态路由注册时序与前端按钮权限覆盖不均，详见 Admin 权限审计 |
| uni-app | 10 个页面；3 个 TabBar 入口 | 历史消息端原型 | 尚未完成社区认证、消息 API 和 WebSocket 迁移，不作为当前正式生产客户端 |

**计数口径：** Web 的 104 是 JSX Route 标签数，不是 104 个独立页面；92 是 features/[domain]/pages/[page].tsx 下排除测试文件后的页面 TSX 数。Admin 的 56 是字面路径数，不包含 3 条由数组映射生成的路由。

## 2. Web 用户端功能总表

| 功能领域 | 主要产品能力 | 主要入口 | 交付说明 |
|---|---|---|---|
| home 首页 | 游客/登录用户内容流、关注与推荐、继续阅读、公告、星系/活动/话题侧栏 | / | 游客与登录用户使用不同首页组合接口；空侧栏模块隐藏，失败模块保留错误状态 |
| discover 发现 | 内容发现、榜单入口、搜索与发现分类 | /discover、/rank、/search | 裸 /discover 当前会转到 /rank；带 type 参数才渲染 DiscoverPage |
| article 文章 | 文章详情、阅读、评论与公开可见性 | /articles/:articleId | 公开读取以已发布版本和服务端可见性策略为准；创作编辑入口属于 Studio |
| auth 认证 | 登录、注册、待审核、邮箱验证、找回/重置密码、强制改密、账号停用确认 | /login、/register、/verify-email、/forgot-password 等 | 登录/访客守卫存在；服务端仍负责会话、账号状态和敏感操作校验 |
| profile 用户资料 | 用户公开主页、个人身份展示与资料入口 | /u/:username、/me | /me 是跳转入口，不是独立个人主页数据页 |
| social 社交关系 | 关注、粉丝、关系请求及群组入口 | /me/following、/me/followers、/me/requests、/me/groups | 关系授权和资源归属由后端校验 |
| moments 动态 | 动态流、动态详情、发布入口 | /moments、/moments/:id | 品牌规范中的正式产品词为“动态”；部分 UI 仍出现“此刻”命名，需统一文案 |
| me-activity 我的活动 | 我的动态、点赞、评论等个人活动记录 | /me/moments、/me/likes、/me/comments | 个人活动聚合入口，不等同于公开动态流 |
| me-growth 成长 | 徽章、成长记录 | /me/badges、/me/growth | 页面存在；成长规则和数据以服务端结果为准 |
| notifications 通知 | 通知中心、全局通知提示 | /notifications | AppProviders 中注册通知 Toast Provider；消息通知与聊天消息是不同业务 |
| messages 消息 | 私信列表、会话、搜索、媒体/文件、收藏消息 | /messages、/messages/:conversationId、/messages/search 等 | 当前 Web 社区消息链路；不要与 uni-app/旧 Admin chat 兼容接口混为一谈 |
| chat 实时通信 | 当前标签页共享社区 WebSocket、消息连接与重连补拉 | 无独立页面路由；由 AppProviders/ChatSocketProvider 提供 | 属于跨页面通信能力；一标签页一条社区连接，页面订阅共享连接 |
| topics 话题 | 话题目录、详情、内容与创作者列表 | /topics、/topics/:slug | 首页热门话题按公开内容数排序；“内容”不是“讨论”计数 |
| creators 创作者 | 创作者聚合与发现 | /creators | 前端聚合话题创作者与用户资料接口 |
| series 系列 | 公开系列列表、详情、阅读器；创作端系列管理与章节编排 | /series、/series/:seriesId、/series/:seriesId/read、/studio/series | 产品术语使用“系列”，不要用“星册”替代 |
| collections 收藏夹 | 我的收藏夹管理、公开收藏夹详情 | /me/collections、/collections/:id | 包含个人管理与公开读取两类入口 |
| bookshelf 书架 | 用户书架与阅读收藏入口 | /me/bookshelf | 与首页“继续阅读”有关联，但不是同一页面 |
| galaxies 星系 | 星系列表、详情、成员、内容、加入/申请、管理与内容投稿 | /galaxies、/galaxies/:slug、/galaxies/:slug/manage、/me/galaxies | 包含成员治理、邀请/申请、内容推荐审核等子流程 |
| events 活动 | 活动列表/详情、报名、投稿、我的活动 | /events、/events/:eventId、/events/:eventId/submit、/me/events | 公开活动与个人报名/投稿分开；投稿审核状态以服务端为准 |
| announcements 公告 | 社区公告列表与详情 | /announcements、/announcements/:id | 首页只展示轻量公告条，公告管理入口在 Admin |
| guide 指南 | 指南目录与详情 | /guide、/guide/:slug | 内容由指南 CMS 管理 |
| rules 规则 | 社区规则阅读 | /rules | 规则展示页 |
| feedback 反馈 | 推荐反馈 | /feedback/recommendations | 受保护入口；用于反馈推荐结果，不等同于普通内容举报 |
| moderation 治理 | 举报、申诉及个人治理流程 | /reports、/appeals | 用户侧提交/跟踪；审核和处置在 Admin/后端完成 |
| onboarding 新手引导 | 首次进入、兴趣选择、关注选择、资料完善 | /onboarding | 旧步骤路径由别名重定向处理，不代表存在多套独立向导 |
| settings 设置 | 资料、隐私、会话、安全、API Token、数据导出、账号停用/删除 | /settings/profile、/settings/privacy、/settings/security/ 下的邮箱、密码、重新认证子路由等 | 涉及密码、邮箱、导出、停用等敏感操作时有重新认证流程 |
| blocks 屏蔽 | 屏蔽用户管理 | /settings/blocks | 页面入口在设置下；具体可见性由服务端策略约束 |
| studio 创作中心 | 文章草稿/编辑、版本、投稿、系列、分类、分析、协作 | /studio、/studio/content/:articleId、/studio/series 等 | 文章所有者与有协作编辑权限的成员可按权限编辑；审核/发布由服务端流程控制 |

## 3. Admin 管理端功能总表

Admin 视图按 xingyu-admin/src/views/[domain] 一级目录分为 15 个领域。下表描述当前视图覆盖，不代表每个菜单对所有角色可见。

| 领域 | 主要管理能力 / 页面 | 说明 |
|---|---|---|
| dashboard | 运营仪表盘 | 首页概览与统计 |
| community | 公告、内容资产、用户、活动、星系、指南、审核、治理、停用等 | 社区运营主工作区 |
| topics | 话题管理 | 话题内容维护 |
| message | 管理端聊天、通知 | 旧系统消息管理入口；不能等同于 Web 社区私信功能 |
| monitor | API 访问、缓存、任务、在线用户、搜索索引、服务器 | 运行状态与运维操作 |
| system | 系统用户、角色、菜单、字典、配置、客户、文件配置/文件 | 系统配置和账号权限 |
| org | 部门、岗位 | 组织管理 |
| log | 登录日志、操作日志 | 审计追踪 |
| tool | 代码生成 | 开发辅助工具 |
| profile | 管理员个人资料 | 当前管理账号资料 |
| login | 管理端登录 | 管理端认证入口 |
| common | iframe 容器 | 通用承载页，不是独立业务域 |
| redirect | 重定向页 | 菜单/外链跳转承载 |
| error | 404 等错误页 | 路由兜底 |
| test | 内部测试页面 | 不应作为正式产品功能入口宣传 |

### Admin 使用边界

- 当前静态导航包含 31 个叶子入口（1 个独立入口 + 5 个分组下 30 个子项；不把 5 个分组标题计入）；菜单配置与动态路由由登录用户信息驱动，但当前前端侧栏不是完整的权限过滤器。
- hasPermission() 只在部分视图中使用；隐藏按钮不能替代服务端授权。
- 动态路由注册存在首次登录时序风险，详见 [Admin 页面与权限审计](../audit/2026-12-11-admin-route-permission-audit.md)。
- 管理端 message/chat 属于旧系统消息管理路径，不能用它证明 Web 社区消息链路已实现或已迁移。

## 4. uni-app 页面清单与交付状态

当前 pages.json 有 10 个页面，TabBar 只有「消息 / 通讯录 / 我的」三个入口。

| 页面 | 当前用途 |
|---|---|
| pages/index/index | 消息列表 |
| pages/login/index | 登录 |
| pages/chat/index | 私聊 |
| pages/contacts/index | 通讯录 |
| pages/group-chat/index | 群聊 |
| pages/group/create | 创建群聊 |
| pages/group/detail | 群设置 |
| pages/profile/index | 我的 |
| pages/profile/edit | 个人信息 |
| pages/profile/password | 修改密码 |

**历史原型，未完成交付**

主要阻塞：
- 请求层固定 localhost，且认证头与当前社区会话契约不一致。
- 旧 AppAuth 登录/资料接口与当前社区认证链路不匹配。
- 私聊/群聊依赖的旧 Admin chat 兼容接口已有空结果、失败或 no-op 行为。
- 仍连接旧 /ws/message，没有迁移到当前社区 WebSocket 协议。
- Manifest AppID 为空，pages.json 仍有「Mars办公」标题和微信绿主题残留。
- 没有标准 npm build/test scripts，也没有专属 CI；HBuilderX、多平台和真机验收未完成。

因此，uni-app 目前只能标记为历史消息端原型，不应在产品介绍中描述为已交付的星语移动客户端。详见 [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)。

## 5. 跨端交付注意事项

1. **页面存在 ≠ 完整交付**：路由、页面组件、API client、后端 Controller 和生产联调是不同证据层级。
2. **前端权限 ≠ 服务端授权**：Web/Admin 的隐藏菜单或按钮不能代替 Service 层资源所有权与角色校验。
3. **Web 消息 ≠ 旧 Admin chat ≠ uni-app chat**：三者使用的 API、认证和 WebSocket 协议不同，不能混为一谈。
4. **系列、动态是正式产品词**：品牌规范要求使用「系列」「动态」；页面中仍有少量「星册」「此刻」历史命名，需在文案变更时同步处理。
5. **CI 文件存在 ≠ CI 最近通过**：当前 Server CI 的 Redis 测试 DB 配置不一致，发布前需按 [测试说明](../codebase/TESTING.md) 处理并重新验证。

## 6. 证据与关联文档

- [Web 路由与页面审计](../audit/2026-12-11-web-route-audit.md)
- [Web 品牌文案审计](../audit/2026-12-11-web-brand-copy-audit.md)
- [Admin 页面与权限审计](../audit/2026-12-11-admin-route-permission-audit.md)
- [uni-app 交付状态审计](../audit/2026-12-11-uniapp-delivery-audit.md)
- [API 接口总览](../codebase/API.md)
- [架构说明](../codebase/ARCHITECTURE.md)
- [测试说明](../codebase/TESTING.md)
