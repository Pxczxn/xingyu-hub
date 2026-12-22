# 星语管理端（xingyu-admin）

Vue 3 + TypeScript + Vite 的独立管理端工程，使用 Naive UI、Pinia 和 Axios，对接 `xingyu-server` 的管理 API。管理端主要承载社区内容运营、审核与治理、系统配置、日志监控和平台账号管理。

> 本 README 描述当前仓库配置，不代表生产部署验收。生产访问路径、反向代理和权限策略以实际部署环境为准。

## 环境要求

- Node.js：使用与仓库 lockfile 兼容的版本。
- npm：建议使用 `npm ci` 安装锁定依赖。
- 后端：本地服务端默认端口 7779。
- 管理端开发服务器默认端口 7778。

## 本地开发

在 `xingyu-admin/` 目录执行：

```bash
npm ci
npm run dev
```

Vite dev server：

- 地址：`http://localhost:7778`
- 构建基础路径：`/pxczxn-admin/`
- `/api`、`/druid` 代理到 `http://localhost:7779`
- `/ws` 以 WebSocket 代理到 `ws://localhost:7779`

开发前需启动后端并准备数据库、Redis 和管理端登录账号。不要将本地真实凭据写入仓库。

## 常用命令

```bash
# 类型检查
npm run type-check

# 当前 CI 使用的管理端数据审计测试
npm run test:audit

# 手动执行数据审计脚本
npm run audit:data

# 生产构建
npm run build

# 本地预览构建产物
npm run preview
```

当前 package.json 未定义 `lint`、`format` 或通用 `test` 脚本；不要照搬其他工程的命令。Vite build 不代替 vue-tsc 类型检查。

## 工程入口

| 路径 | 职责 |
|---|---|
| `src/main.ts` | Vue 应用、Pinia、Router、Naive UI 初始化；挂载后后台初始化 XYC1 crypto runtime 和站点配置 |
| `src/App.vue` | Naive UI ConfigProvider、主题覆盖、全局消息/弹窗/加载条和 Watermark |
| `src/router/index.ts` | 静态路由、登录守卫、服务端菜单动态路由补充 |
| `src/config/navigation.ts` | 当前侧栏静态导航结构 |
| `src/stores/user.ts` | token、管理员资料、roles、permissions、menus 和权限检查 |
| `src/layout/index.vue` | 主布局、桌面侧栏/移动端抽屉菜单、菜单搜索、消息通知、主题和页签 |
| `src/composables/` | 通用组合式函数，含 `useIsMobile`（视口断点）、`useChartResize`（ECharts 自适应）、`useTableSort` 与社区详情抽屉状态 |
| `src/components/AdminResponsiveTable.vue` | 通用响应式表格封装：桌面端完整渲染，移动端（`<=768px`）支持点击行弹出包含全部列与操作的详情 Modal |
| `src/components/ImageUpload.vue` | 通用图片上传组件，通过 `fileApi.uploadImage` 走统一 Axios/XYC1 解密通道 |
| `src/api/` | 管理 API 请求封装（含站点公开图片上传 `fileApi.uploadPublicImage`） |
| `src/views/` | 管理页面，按社区、系统、监控、日志、组织、消息等领域组织 |
| `src/utils/request.ts` | 管理 API 请求头、错误处理和 XYC1 响应解密 |

## 响应式与文件上传约定

- **响应式布局**：通过 `useIsMobile` 统一判断移动端视口；小屏下侧栏切换为抽屉，数据列表优先使用 `AdminResponsiveTable`（点击行通过 Modal 查看完整字段与操作，避免横向滚动挤压），图表页通过 `useChartResize` 随容器尺寸自适应。
- **文件上传**：所有上传组件均通过 `src/utils/request.ts`（`fileApi`）发起请求，避免原生 `<n-upload :action>` 绕过 `XYC1` 加密响应解密；站点 Logo 等匿名可访问资源使用 `fileApi.uploadPublicImage(file, 'site')`（返回 `/api/v1/media/public/{id}`）。

## 权限说明

- 前端路由守卫默认要求 token，但不做角色级/权限级路由拦截。
- 部分页面使用 `userStore.hasPermission()` 控制按钮显示。
- 实际权限由服务端 Sa-Token 注解、角色/权限集合和资源校验执行。
- 静态侧栏当前由 `src/config/navigation.ts` 定义，不是服务端菜单的实时权限过滤视图。

详细路由与权限边界见 [Admin 页面、路由与权限审计](../docs/audit/2026-12-11-admin-route-permission-audit.md)。

## 相关文档

- [项目结构](../docs/codebase/STRUCTURE.md)
- [技术栈](../docs/codebase/STACK.md)
- [系统架构](../docs/codebase/ARCHITECTURE.md)
- [API 总览](../docs/codebase/API.md)
- [集成说明](../docs/codebase/INTEGRATIONS.md)
- [测试说明](../docs/codebase/TESTING.md)
- [Admin 页面、路由与权限审计](../docs/audit/2026-12-11-admin-route-permission-audit.md)
