# Admin 页面、路由与权限审计（2026-12-11）

> 核对基线：`pxczxn` 分支，2026-12-11。范围为 `xingyu-admin` 的 Vue Router、静态导航、页面文件、用户状态和请求拦截器，并对照服务端 Sa-Token 权限配置。本文是源码静态审计，不是登录态矩阵、越权渗透或真实管理员账号的浏览器验收。

## 1. 结论摘要

| 项目 | 当前结果 | 说明 |
|---|---:|---|
| `src/views` 下 Vue 页面文件 | 42 | 包含同组件复用、测试页和 iframe 页面 |
| `src/views` 一级领域目录 | 15 | common、community、dashboard、error、log、login、message、monitor、org、profile、redirect、system、test、tool、topics |
| Router 显式 route path 字符串 | 56 | 包含静态页面、重定向、DEV-only 页面和 404 |
| 数组映射生成的运营路由 | 3 | articles、moments、series，共用 content-assets.vue |
| 静态导航入口 | 31 | 1 个单项入口 + 6 个分组下 30 个子项 |
| 角色/权限状态 | 有 | user store 保存 roles、permissions、menus；仅 token 持久化 |
| 前端路由角色守卫 | 无 | 全局守卫只检查登录态，不按 role/permission 拦截路由 |
| 后端权限机制 | 有 | Sa-Token 注解鉴权、StpInterface 权限集合、社区运营域 admin 角色门禁 |

**核心结论：Admin 当前是“静态导航 + 静态路由为主，服务端菜单动态补充路由”的混合实现。** 侧栏不是直接由服务端菜单生成，也没有按当前用户权限统一过滤；按钮级权限在部分页面通过 `hasPermission` 控制，最终安全边界仍必须依赖后端接口鉴权。

## 2. 工程入口与请求配置

- Vue 入口：[main.ts](../../xingyu-admin/src/main.ts)。
- 根组件：[App.vue](../../xingyu-admin/src/App.vue)。
- Router：[router/index.ts](../../xingyu-admin/src/router/index.ts)。
- 主布局：[layout/index.vue](../../xingyu-admin/src/layout/index.vue)。
- 静态导航：[config/navigation.ts](../../xingyu-admin/src/config/navigation.ts)。
- 用户状态：[stores/user.ts](../../xingyu-admin/src/stores/user.ts)。
- API 请求：[utils/request.ts](../../xingyu-admin/src/utils/request.ts)。

### 2.1 启动顺序

```text
main.ts
  → createApp(App)
  → Pinia + persisted-state
  → Vue Router
  → Naive UI
  → mount('#app')
  → initCryptoRuntime()（后台初始化）
  → load site config
```

页面先挂载，加密会话与站点配置在后台初始化；请求拦截器会在需要时补齐加密会话。不要把“挂载成功”理解为加密握手和站点配置已经完成。

### 2.2 请求客户端

- Axios baseURL：`/api/v1/admin`。
- Token header：`satoken`。
- timeout：30 秒。
- Vite dev server：7778。
- Vite proxy：`/api`、`/druid`、`/ws` → `localhost:7779`。
- Build base：`/pxczxn-admin/`。
- 响应拦截器对配置启用 XYC1 且具备请求会话标识的响应执行解密；HTTP 401 会清理本地登录态并跳登录。

## 3. 静态路由结构

Router 主要路由按以下领域组织：

| 领域 | 路由路径（相对根路径） | 页面/说明 |
|---|---|---|
| 登录与布局 | `/login`、`/` | 登录页；主 Layout 默认重定向到 Dashboard |
| 运营总览/个人 | `/dashboard`、`/profile` | 运营总览、管理员个人中心 |
| 组织 | `/org/dept`、`/org/post` | 部门、岗位 |
| 系统配置 | `/system/user`、`/system/role`、`/system/menu`、`/system/dict`、`/system/config`、`/system/file`、`/system/file-config` | 平台账号、角色、菜单、字典、基础安全、文件、存储配置重定向 |
| 消息 | `/message/notice`、`/message/chat` | 系统通知、会话巡查 |
| 日志 | `/log/operlog`、`/log/loginlog` | 操作日志、登录日志 |
| 监控 | `/monitor/online`、`/monitor/job`、`/monitor/cache`、`/monitor/search-index`、`/monitor/api-access`、`/monitor/server`、`/monitor/server-manager`、`/monitor/druid` | 在线用户、任务、缓存、搜索索引、API 统计、服务、服务器管理、Druid iframe |
| 工具 | `/tool/gen` | 代码生成 |
| 话题 | `/community/topics`、`/community/topics/:topicId/edit`、`/community/topics/:topicId/merge` | 话题列表/编辑/合并，共用 topics 页面 |
| 社区用户 | `/community/users`、`/community/users/:userId` | 用户列表/详情，共用 users 页面 |
| 内容审核 | `/community/review`、`/community/review/:taskId` | 审核列表/详情，共用 review 页面 |
| 治理 | `/community/moderation`、`/community/moderation/reports`、`/community/moderation/appeals`、`/community/moderation/deactivation` | 治理案件、举报、申诉、账号恢复队列 |
| 社区运营 | `/community/operations/events`、`/community/operations/guides`、`/community/guides/:guideId/edit`、`/community/operations/announcements`、`/community/operations/groups`、`/community/operations/tags`、`/community/operations/galaxies`、`/community/operations/featured` | 活动、指南、公告、群聊、标签、星系、精选 |
| 内容资产运营 | `/community/operations/articles`、`/community/operations/moments`、`/community/operations/series` | 三条路径由同一 content-assets.vue 按 assetType/title 渲染 |
| 特殊路由 | `/prototype/activity-review`、`/redirect/:path(.*)`、`/:pathMatch(.*)*` | DEV-only 活动审核验收页、页签刷新中转、404 |

Router 还保留旧路径重定向：`/community/featured`、`/community/announcements`、`/community/guides`、`/community/guides/navigation`、`/community/reports`、`/community/appeals`、`/community/chat-governance`、`/community/groups` 会转到新的 operations/moderation 路径；`/system/file-config` 转到 `/system/config?tab=storage`。

### 3.1 DEV-only 路由

`/prototype/activity-review` 仅在 `import.meta.env.DEV` 下注册，且子路由 meta 写了 `requiresAuth: false`。这是开发验收入口，不属于生产管理导航；发布构建不会包含该路由。

### 3.2 页面组件复用

42 个 Vue 文件不等于 42 个独立路由页面：

- topics 列表/编辑/合并共用 `views/topics/index.vue`。
- 用户列表/详情共用 `views/community/users/index.vue`。
- 审核列表/详情共用 `views/community/review/index.vue`。
- 举报、申诉、群聊治理部分路由共用 `governance-status.vue`。
- 文章、动态、系列运营共用 `content-assets.vue`，通过 props 区分资产类型。
- Druid 监控通过 iframe 通用页面承载。

## 4. 静态导航与动态路由

### 4.1 侧栏当前来源

[config/navigation.ts](../../xingyu-admin/src/config/navigation.ts) 定义静态 `adminNavigation`：

- 1 个单项：运营总览。
- 6 个分组：内容管理、社区空间、审核与治理、平台配置、系统运维，以及对应子项。
- 30 个子菜单，合计 31 个导航入口。
- [layout/index.vue](../../xingyu-admin/src/layout/index.vue) 的 `menuOptions` 直接由 `adminNavigation` 转换，不是由 `userStore.menus` 过滤生成。

因此当前菜单显示是静态信息架构。服务端返回的 `menus`、`visible` 和 permission 字段不会自动变成侧栏过滤条件。

### 4.2 动态路由机制

[router/index.ts](../../xingyu-admin/src/router/index.ts) 的 `addDynamicRoutes`：

1. 递归遍历服务端菜单。
2. 只处理 `type === 2` 且有 path 的菜单。
3. 如果路径已存在于静态路由，则跳过。
4. `isFrame === 1` 时挂载 iframe route。
5. 普通菜单按 `/src/views/<component>.vue` 查找组件并添加到 Layout。
6. 通过 route name 集合避免同名重复添加；logout 时 resetRouter 移除动态路由。

### 4.3 首次登录调用时序问题

当前登录页面调用 `userStore.login()`；该方法内部已经调用 `getInfo()` 并写入 `userStore.user`、roles、permissions、menus。随后 LoginPage 执行 `router.push()`。

但 `addDynamicRoutes(userStore.menus)` 只在 router.beforeEach 的 `!userStore.user` 分支中调用。首次登录后 user 已存在，因此该分支不会运行；页面刷新后，token 虽然持久化但 user 为空，守卫才会 getInfo 并调用 addDynamicRoutes。

**结论：动态路由的首次登录注册与刷新后注册时序不一致。** 当前主页面大多有静态路由，所以不一定影响现有导航；若依赖服务端菜单新增页面，则需要专门验证首次登录与刷新后的行为。

此外，侧栏 `menuOptions` 仍使用静态 `adminNavigation`，即使动态 route 已添加，也不会因此自动出现在侧栏。

## 5. 认证与权限模型

### 5.1 前端认证

[router.beforeEach](../../xingyu-admin/src/router/index.ts) 当前规则：

- `to.meta.requiresAuth === false`：直接放行。
- 其他路由若无 token：跳转 Login，并把原路径放入 `redirect` query。
- 有 token 但 user 信息未加载：调用 `getInfo()`，再尝试添加动态路由并重试导航。
- 已有 user：直接放行。

因此除 Login、404 和 DEV-only prototype 等显式放行项外，默认路由需要 token。全局路由守卫没有基于 roles/permissions 的路由级限制。

### 5.2 前端按钮权限

[stores/user.ts](../../xingyu-admin/src/stores/user.ts) 持有 token、user、roles、permissions 和 menus。 `hasPermission(permission)` 在 roles 含 `admin` 时直接返回 true，否则检查 permissions；`hasRole(role)` 检查角色。Pinia 持久化配置只保存 token，不持久化 user/roles/permissions/menus。

对当前 42 个 view 文件做了调用扫描，12 个文件出现 `hasPermission(`：登录日志、操作日志、系统通知、定时任务、在线用户、组织部门、岗位、字典、文件、菜单、角色和用户管理。其他页面没有调用该 helper，并不自动代表接口没有权限保护；仍需以服务端 Controller 的鉴权为准。

### 5.3 后端才是安全边界

服务端 [SaTokenConfig](../../xingyu-server/xingyu-core/xingyu-system/src/main/java/top/pxczxn/xingyu/system/config/SaTokenConfig.java) 与 [StpInterfaceImpl](../../xingyu-server/xingyu-core/xingyu-system/src/main/java/top/pxczxn/xingyu/system/config/StpInterfaceImpl.java) 提供实际权限机制：

- 管理端 API 默认要求 Sa-Token 登录并检查管理账号启用状态，登录、验证码、加密握手等路径例外。
- `StpInterfaceImpl` 从社区 RBAC 服务读取角色和权限，使用 SaSession 缓存。
- 空角色/权限集合会转换为 `__DENY__` 哨兵，避免空集合边界行为误放行。
- SaTokenConfig 将方法注解读取切换为 Spring `AnnotationUtils.findAnnotation`，用于兼容 CGLIB 代理后的 `@SaCheckPermission` 等注解。
- `/community/**`、`/review/**`、`/moderation/**`、`/topics/**`、`/operations/**` 还有运行时 `admin` 角色门禁；管理端文件访问也有 admin role gate。

不要把前端按钮隐藏、静态菜单不显示或路由是否能打开当作权限证明。对敏感操作必须核验后端 Controller 注解/运行时门禁、Service 资源归属和数据范围。

## 6. 当前菜单/路由一致性关注点

1. **静态侧栏不按权限过滤**：所有管理员登录后看到的导航结构来自硬编码 `adminNavigation`；服务端菜单的 visible/permission 不是侧栏的直接数据源。
2. **动态路由注册时机不一致**：首次登录时 `userStore.login()` 已加载 user，router guard 不会调用 addDynamicRoutes；刷新后才可能执行。
3. **部分静态路由不在侧栏**：例如 `/monitor/api-access`、`/monitor/cache`、`/monitor/server`、`/monitor/server-manager`、`/monitor/druid`、`/tool/gen`、`/message/chat` 等。它们可能是刻意隐藏的工具/旧入口，但需明确是刻意隐藏还是缺少导航。
4. **重定向保留旧入口**：community featured/announcements/guides/reports/appeals/groups 等旧路径仍存在；后续删除时需考虑历史书签。
5. **DEV prototype**：仅开发环境注册且无需 token；必须确保构建环境和 Vite mode 不会误把该路由带入发布包。
6. **页面级权限覆盖不均**：只有部分 Vue 页面调用前端 hasPermission；后端必须对每个敏感 API 独立鉴权。

以上是待确认/核验点，不在本轮直接改动代码。

## 7. 运行、构建与测试

工作目录：`xingyu-admin/`

```bash
npm ci
npm run dev
npm run type-check
npm run test:audit
npm run build
```

- dev port：7778。
- API proxy：`/api`、`/druid`、`/ws` → `localhost:7779`。
- build base：`/pxczxn-admin/`。
- `test:audit` 当前执行 `tests/admin-data-audit.test.mjs`，不是所有测试文件的全量测试。
- `build` 不等于类型检查；type-check 需要单独执行。
- 当前 CI 定义见 [ci-admin.yml](../../.github/workflows/ci-admin.yml)。

## 8. 审计边界与后续验收

本轮没有登录不同角色账号，没有对每个路由做 401/403 测试，没有调用全部 API 验证 `@SaCheckPermission`，也没有验证数据库数据范围。后续若单独安排权限专项验收，至少覆盖：

1. 未登录、已登录无角色、普通社区管理员、admin 内置角色。
2. 菜单隐藏/显示、直接输入 URL、按钮显隐、API 直调四条路径。
3. 每个敏感 Controller 的 list/detail/add/edit/delete/approve/reject 等权限标识。
4. 首次登录与刷新后动态路由差异。
5. 菜单变更后权限缓存清理、重新登录和旧 token 行为。
6. 数据权限范围（全部、自定义、本组织、本组织及下级、仅本人）。
