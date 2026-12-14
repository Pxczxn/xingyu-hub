# Web 路由与页面审计（2026-12-11）

> 审计基线：`pxczxn` 分支，2026-12-11。范围为 `xingyu-web` 当前 React Router 路由表、认证守卫、AppLayout 和 feature 页面目录。本文是源码静态核对，不代表浏览器端到端测试，也不覆盖 Admin/uni-app。

## 1. 结论摘要

| 项目 | 当前核对结果 | 说明 |
|---|---:|---|
| React Router 源码中的 `<Route>` 标签 | 104 | 包含 pathless layout route |
| 字面量 `path="..."` 属性 | 98 | 包含页面、别名、重定向和 404 |
| 动态路径属性 | 1 | `path={redirect.from}`，由 Legacy Redirect 表展开 |
| Legacy Redirect 配置 | 5 条 | 展开后运行时对应 5 个旧路径 |
| Pathless layout route | 5 个 | AppLayout、SettingsLayout、WorkbenchShell、两种 AuthLayout |
| feature 页面目录下的非测试 TSX 文件 | 92 | 不含同目录 35 个测试 TSX；连同测试文件共 127 个 TSX。页面组件数不等于独立 URL 数 |
| Web feature 领域目录 | 28 | 以 `src/features/*` 一级目录统计 |

**路由标签数、URL 数、页面组件数是三个不同口径。** 当前 104 个 JSX Route 标签中，98 个写死路径、1 个动态旧路径入口、5 个无路径布局；动态 Legacy Redirect 配置有 5 条，因此运行时 path-bearing route 数量比源码字面 path 属性更多。不要把 104 直接说成 104 个页面。

## 2. 路由系统结构

入口链路：

```text
src/main.tsx
  → app/App.tsx
      → createBrowserRouter
          → AppProviders
              → AppRoutes
                  → AppLayout
                      → page-level ErrorBoundary
                      → Suspense / lazy route pages
                      → Outlet
```

- 路由实现：React Router 7 data router（`createBrowserRouter` + `RouterProvider`）。
- `AppRoutes` 使用声明式 `Routes/Route` 表，挂在根 data-router 的 splat route 下。
- 路由页面以 `React.lazy` 按需加载；AppLayout 内的 Suspense fallback 不会卸载全局导航。
- AppLayout 内有页面级错误边界；根 router 另有 `RouteErrorPage`，处理 Provider、Shell 或路由匹配阶段逃逸的错误。
- `AppProviders` 顺序为 AuthProvider → ChatSocketProvider → NotificationToastProvider；当前未看到 QueryClientProvider 或 ThemeProvider。

## 3. 路由清单

### 3.1 首页、发现与公共内容

| 路径 | 当前行为 / 页面 |
|---|---|
| `/` | 首页 HomePage |
| `/discover` | 特殊入口：无 query 时重定向到 `/rank`；带 `type` 参数时渲染 DiscoverPage |
| `/search` | SearchPage |
| `/rank` | TopicsPage（榜单入口） |
| `/topics` | TopicsDirectoryPage（话题目录） |
| `/topics/:slug` | TopicDetailPage |
| `/creators` | CreatorsPage，前端聚合页，组合话题创作者与用户资料接口 |
| `/announcements` | 公告列表 |
| `/announcements/:id` | 公告详情 |
| `/guide` | 指南列表 |
| `/guide/:slug` | 指南详情 |
| `/rules` | 社区规则 |
| `/collections/:id` | 公开收藏夹详情 |
| `/moments` | 动态流与发布入口（当前可见 UI 标题用“此刻”，文案规范需统一） |
| `/moments/:id` | 动态详情 |
| `/series` | 公开系列列表 |
| `/series/:seriesId` | 公开系列详情 |
| `/series/:seriesId/read` | 系列阅读器 |
| `/galaxies` | 星系列表 |
| `/galaxies/:slug` | 星系详情 |
| `/galaxies/:slug/members` | 星系成员 |
| `/galaxies/:slug/content` | 星系内容 |
| `/events` | 活动列表 |
| `/events/:eventId` | 活动详情 |
| `/articles/:articleId` | 文章详情 |
| `/u/:username` | 用户公开主页 |

### 3.2 需要登录的社区页面

以下路径由 `RequireAuth` 包裹，或位于受保护的 Settings/Workbench pathless layout 中：

| 路径 | 页面 / 用途 |
|---|---|
| `/feedback/recommendations` | 推荐反馈 |
| `/galaxies/:slug/manage` | 星系管理 |
| `/me/galaxies` | 我加入/管理的星系入口 |
| `/events/:eventId/submit` | 活动投稿 |
| `/me/events` | 我的活动 |
| `/me/collections` | 我的收藏夹 |
| `/me/collections/:id` | 收藏夹管理 |
| `/me/bookshelf` | 我的书架 |
| `/me/following` | 我的关注 |
| `/me/followers` | 我的粉丝 |
| `/me/moments` | 我的动态 |
| `/me/likes` | 我的点赞 |
| `/me/comments` | 我的评论 |
| `/me/badges` | 徽章成就 |
| `/me/growth` | 成长记录 |
| `/me/requests` | 关系请求 |
| `/me/interests` | 兴趣偏好 |
| `/me/groups` | 我的群组 |
| `/reports`、`/reports/new`、`/reports/:reportId` | 举报列表、新建和详情 |
| `/appeals`、`/appeals/new`、`/appeals/:appealId` | 申诉列表、新建和详情 |
| `/notifications` | 通知中心 |
| `/messages` | 消息/私信列表 |
| `/messages/:conversationId` | 会话详情 |
| `/messages/search` | 消息搜索 |
| `/messages/:conversationId/media` | 会话媒体 |
| `/messages/:conversationId/files` | 会话文件 |
| `/messages/saved` | 收藏的消息 |
| `/onboarding` | 首次进入引导 |
| `/onboarding/welcome`、`/onboarding/interests`、`/onboarding/follows`、`/onboarding/profile` | 旧 onboarding 步骤地址，统一由 OnboardingAliasRedirect 处理 |
| `/settings/profile` | 个人资料设置 |
| `/settings/privacy` | 隐私设置 |
| `/settings/reading` | 旧阅读偏好入口，重定向到资料设置 |
| `/settings/sessions` | 旧会话入口，重定向到隐私设置 |
| `/settings/blocks` | 屏蔽设置 |
| `/settings/api-tokens` | API Token 设置 |
| `/settings/security/email` | 邮箱安全设置 |
| `/settings/security/password` | 密码设置 |
| `/settings/data/export` | 数据导出 |
| `/settings/data/delete-account` | 账号停用/删除流程入口 |
| `/settings/security/re-authenticate` | 敏感操作重新认证 |
| `/studio` | 创作中心 |
| `/studio/content` | 内容管理 |
| `/studio/submissions`、`/studio/submissions/:submissionId` | 我的投稿、投稿详情 |
| `/studio/series`、`/studio/series/new`、`/studio/series/:id/edit`、`/studio/series/:id/articles` | 系列管理、创建、编辑和章节编排 |
| `/studio/analytics` | 创作数据 |
| `/studio/content/:articleId/versions` | 文章版本历史 |
| `/studio/collaboration` | 协作邀请管理 |
| `/studio/categories` | 创作空间分类管理 |
| `/studio/collaboration/accept` | 接受协作邀请 |
| `/studio/content/:articleId` | 文章编辑器 |

### 3.3 认证与账号流程页面

| 路径 | 页面 / 守卫 |
|---|---|
| `/login` | LoginPage，GuestOnly |
| `/register` | RegisterPage，GuestOnly |
| `/register/pending-audit` | 注册待审核结果 |
| `/verify-email` | 邮箱验证 |
| `/report-email-change` | 举报邮箱变更/安全确认流程 |
| `/confirm-deactivate` | 确认账号停用流程 |
| `/forgot-password` | 忘记密码 |
| `/reset-password` | 重置密码 |
| `/force-change-password` | 强制修改密码 |
| `/me` | MeRedirectPage：未登录转登录；已登录读取自己的 profile 后转到 `/u/:username` |
| `*` | NotFound |

### 3.4 Legacy Redirect（额外生成的 5 条旧路径）

来自 [redirects.tsx](../../xingyu-web/src/router/redirects.tsx)，在 routes 中由 `LEGACY_REDIRECTS.map` 展开：

| 旧路径 | 目标路径 |
|---|---|
| `/users/:username` | `/u/:username` |
| `/tags` | `/topics` |
| `/articles` | `/discover` |
| `/me/profile` | `/settings/profile` |
| `/settings` | `/settings/profile` |

注意：`/articles` 先转到 `/discover`，裸 `/discover` 再转到 `/rank`；带 `type` 的发现深链才渲染 DiscoverPage。旧路由跳转链不等于旧功能仍然存在。

## 4. 认证与授权边界

### 4.1 RequireAuth

[RequireAuth](../../xingyu-web/src/router/guards.tsx) 当前处理：

1. session 正在初始化时显示加载占位，不提前跳登录。
2. 未登录时跳转 `/login?returnTo=原路径`。
3. 已登录但 `mustChangePassword` 为 true 时强制跳 `/force-change-password`。
4. 其他情况渲染子页面。

### 4.2 GuestOnly

`GuestOnly` 用于 `/login` 和 `/register`。已登录用户访问这些页面时会被送回安全的站内 returnTo 或首页；初始化阶段同样先显示加载占位。

### 4.3 不应误解的边界

- 路由守卫当前**没有角色/权限级前端守卫**；源码注释明确如此。
- 管理权限、资源所有权、文章/星系/举报/消息数据授权必须由服务端校验。
- 前端路由能打开，不代表 API 一定允许；反过来隐藏按钮也不构成授权。
- `/me` 不是独立个人资料页面，而是按当前账号解析 username 后复用公开主页。
- GuestOnly 不覆盖所有认证相关流程页面；邮箱验证、找回密码、强制改密等页面各自按流程规则处理。

## 5. 当前导航与页面入口

AppLayout 的当前主导航数组有 **4 项**：

| 标签 | 目标 | 激活范围 |
|---|---|---|
| 首页 | `/` | 仅首页 |
| 此刻 | `/moments` | 动态列表与详情 |
| 发现 | `/discover?type=ARTICLE` | discover、rank、topics、series、creators、events |
| 星系 | `/galaxies` | 星系列表及详情 |

Header 其他入口：

- 创作按钮 → `/studio`。
- 登录用户：通知铃铛（Popover）、MessageMenu（消息入口/未读数）、UserMenu（个人菜单）。
- 游客：登录、注册。
- 小于 1024px 使用 Radix Sheet 移动导航；1024px 起展开桌面主导航。
- 搜索在 768px 起显示，更窄时放进移动菜单。
- Footer 提供公告、社区活动、探索创作者、指南、社区规则和推荐反馈入口。
- Editor route 不渲染全局 footer，避免编辑工作区产生额外页面滚动。

源码中有一条注释仍称“一级导航只有三条”，但实际 `NAV_ITEMS` 是首页、此刻、发现、星系四项；应以后者为准。

## 6. 页面目录与路由不是一一对应

当前 `src/features` 有 28 个领域目录；`features/*/pages/*.tsx` 下有 92 个非测试 TSX 文件，另有 35 个测试 TSX 文件（共 127 个）。页面文件与路由表不是一一对应：

- 一个页面组件可能由多个 URL 复用（例如消息页/媒体/文件子页、onboarding 旧别名）。
- 某些文件是布局、内部面板或页面子组件，并不独立注册路由。
- 某些路由直接渲染 Navigate/redirect 或 guard，不代表有独立业务页面。
- 页面文件存在不代表入口在主导航中；部分页面只从页内操作或 Footer 到达。

后续若要做“所有页面是否可达”审计，应把 route map、导航入口、页面内链接、权限状态和 API 成功/失败状态放在同一张表里，不能只数 TSX 文件。

## 7. 已确认的变更与待核验点

### 已确认

- 发现主入口由裸 `/discover` 改为榜单 `/rank`；保留带 `type` 的 Discover 深链。
- `/topics` 现在是话题目录，`/rank` 使用 TopicsPage。
- 星系管理页 `/galaxies/:slug/manage` 已挂路由并受登录守卫保护。
- 消息中心路由已存在：列表、会话、搜索、媒体、文件、收藏消息；不能再沿用“消息中心未建设”的旧设计说明。
- Settings 新增密码安全、数据导出、账号停用等路由；阅读偏好和会话旧入口改为重定向。
- 邮箱变更报告、账号停用确认流程路由已存在。

### 本轮未做的验收

- 未在浏览器中逐条打开 98 个字面量 path。
- 未验证每个公开 GET 在游客/登录用户两种状态下的响应。
- 未对所有 RequireAuth 路由逐一做 401、mustChangePassword 和过期 token 测试。
- 未核对所有页面入口是否在主导航、页内链接或 Footer 中可达。
- 未做移动端真实设备、键盘导航、读屏和 320px 宽度逐页验收。

## 8. 维护约定

路由变更时同步更新：

1. 本文路由表和认证边界。
2. `AppLayout.tsx` 主导航与 Footer 入口（若有变化）。
3. `redirects.tsx` 旧路径迁移表。
4. 对应 feature page 的加载、空、失败、未授权状态。
5. 路由测试与相关 API 授权测试。

历史路由台账 [2026-10-08-web-static-design-route-ledger.md](./2026-10-08-web-static-design-route-ledger.md) 仅作为当时的审计快照，不能当作当前路由清单。
