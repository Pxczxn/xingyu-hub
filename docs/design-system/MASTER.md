# Xingyu Web V2 — Design System Master

> 当前有效基线：`pxczxn` 分支，2026-12-11。本文以 `src/styles/tokens.css`、`src/styles/globals.css`、`AppLayout.tsx` 和现有 UI primitives 为准。历史页面方案与旧版设计方向仅作参考，不能覆盖当前实现。

## 1. 当前视觉方向

**白底、克制、清晰、内容优先。**

2026-11-10 起，Web V2 从早期 navy + cream + gold 配色切换为白色画布、近黑主色、灰阶表面和受控蓝色功能强调。它不是蓝色 SaaS 模板，也不是深色星空主题。

设计优先级：

1. 内容阅读和信息层级优先于装饰。
2. 页面、卡片、列表和浮层通过轻量边界与间距区分，不依赖大面积彩色底块。
3. 蓝色只承担链接、焦点环、少量眉题/强调和细线，不用于大面积主按钮或 Hero 色块。
4. 品牌可以在文案、标识和少量装饰中出现，但不能牺牲业务词汇的可理解性。
5. 颜色、间距、圆角、阴影和字号优先引用语义 token；不要在页面组件中散落新的原始色值。

## 2. 颜色系统

### 2.1 基础色与表面

| Token / 色值 | 视觉角色 | 使用边界 |
|---|---|---|
| `--background` / `--brand-canvas` | `#FFFFFF` 纯白画布 | 页面主背景 |
| `--card` | `#FFFFFF` | 卡片/弹层表面，配合边框分层 |
| `--muted`、`--secondary`、`--surface-sunken` | `#F7F7F8` | 次级表面、代码、表头、hover/选中底色 |
| `--foreground` / `--brand-ink` | `#111827` | 标题、主文字、主按钮填充 |
| `--foreground-muted` | `#374151` | 正文、次级主信息 |
| `--foreground-soft` | `#6B7280` | 时间、计数、辅助信息；仍需可读 |
| `--foreground-subtle` | `#9CA3AF` | 装饰/禁用，不承载关键阅读信息 |
| `--foreground-disabled` | `#C7CBD1` | 禁用控件和 placeholder |
| `--border` | `#EAEAEA` | 分隔线，不作为唯一可感知控件边界 |
| `--border-strong` | `#878E96` | 输入框/控件可感知边界 |

### 2.2 功能强调色

| Token | 色值 | 允许用途 |
|---|---|---|
| `--primary` / `--accent` | `#111827` | 主 CTA、强调块、主要激活态 |
| `--accent-strong` | `#2563EB` | 链接、眉题、少量文本强调 |
| `--ring` | `#2563EB` | 键盘焦点环 |
| `--accent-line` | `#B3C8F8` | 少量细线/强调边界 |
| `--success` | `#047857` | 成功状态文字 |
| `--warning` | `#B45309` | 警告状态文字 |
| `--danger` / `--destructive` | `#B91C1C` | 错误、危险操作 |
| status soft tokens | 淡绿/淡黄/淡红 | 状态背景，需搭配对应前景色 |

不要将 `--accent` 理解为传统蓝色 CTA：当前 token 的 `--accent` 与 `--primary` 都是近黑色。真正的蓝色强调由 `--accent-strong` 提供。

### 2.3 对比度约束

tokens.css 的色值注释记录了对比度测量：

- 正文/关键文字目标至少 4.5:1。
- 控件边界与焦点等非文本信息至少 3:1。
- `#9CA3AF`、`#C7CBD1` 和 `#EAEAEA` 不应用于承载关键文本或唯一控件边界。
- 新颜色应补充白底、次级底色和状态背景上的对比度核算。

## 3. 字体与字号

| Token | 桌面基准 | 用途 |
|---|---:|---|
| `--type-display` | 48px | Hero 展示，单页谨慎使用 |
| `--type-h1` | 36px | 页面标题 |
| `--type-h2` | 24px | 区块标题 |
| `--type-h3` | 18px | 卡片/列表标题 |
| `--type-body` | 16px | UI 正文、表单 |
| `--type-reading` | 固定 18px | 长文阅读，不随根字号放大 |
| `--type-meta` | 14px | 作者、时间、计数 |
| `--type-caption` | 12px | 徽标、脚注和辅助标签 |
| `--type-metric` | 36px | 数据指标 |

移动断点下 display/h1/h2/metric 会缩小；当前 tokens.css 在 767.98px 以下覆盖相关值。根字号按 viewport 分档：

- 小于 1440px：16px。
- 1440px 起：17px。
- 1800px 起：18px。

阅读正文与行宽独立固定：`--reading-body-size: 18px`，`--reading-measure: 717.785px`（约 68ch）。不要为了填满宽屏而拉长文章正文行宽。

## 4. 布局与密度

### 4.1 页面 Shell

当前 `.content-shell` 的实际规则为：

- `width: 90%`。
- `max-width: var(--shell-max-width)`。
- `--shell-max-width` 当前定义为 **1360px**。
- 横向 padding：默认 16px，md 起 24px。
- 页面 Shell 由 Header、main 和 Footer 共用，保证三者边缘对齐。

注意：globals.css 与 AppLayout.tsx 中仍有历史注释写着“1600px”，但 tokens.css 当前值为 1360px；本文按实际变量值与 CSS 规则记录。若未来调整上限，应同步更新 token 和相关注释。

### 4.2 Header 与断点

- Header 高度 token：`--shell-header-height: 4rem`（根字号 16/17/18 时约 64/68/72px）。
- 桌面主导航：1024px（lg）起显示。
- 搜索框：768px（md）起显示；更窄时放入移动菜单。
- 移动导航：使用 Radix Sheet，处理焦点、Esc、遮罩关闭、滚动锁和焦点返回。
- 创作按钮：sm 起显示。
- 根字号断点：1440px / 1800px。
- Tailwind 3 默认响应式断点：sm 640、md 768、lg 1024、xl 1280、2xl 1536。当前 `tailwind.config.ts` 未覆盖默认 `screens`。
- 1440px / 1800px 是 `tokens.css` 的根字号分档，不是 Tailwind 的 `xl` / `2xl` 断点。

### 4.3 Density 体系

| Density | 页面顶部 | 页面底部 | Section gap | 卡片 padding | 适用场景 |
|---|---:|---:|---:|---:|---|
| loose | 48px | 64px | 40px | 20px | 阅读器、指南、详情 |
| compact | 32px | 48px | 32px | 16px | Feed、发现、设置；当前默认 |
| dense | 24px | 32px | 24px | 12px | 分析、治理、编辑器侧栏 |

列表 gap / grid gap 同样由 `--density-*` 变量控制。不要在同一类页面中随意混用多套间距。

## 5. 圆角、阴影与层级

### 5.1 圆角

| Token | 值 | 使用 |
|---|---:|---|
| `--radius-sm` | 8px | chip、tag、小按钮 |
| `--radius-md` | 12px | 输入框、小卡片、紧凑控件 |
| `--radius-lg` | 16px | 常规卡片 |
| `--radius-xl` | 24px | 大型展示卡片，避免滥用 |
| `--radius-pill` | 999px | 头像、状态点、筛选胶囊 |

### 5.2 阴影

- Card：`0 1px 2px rgba(17,24,39,.04)`。
- Hover：`0 4px 12px rgba(17,24,39,.06)`。
- Floating：`0 8px 24px rgba(17,24,39,.10)`。

阴影只用于层级与交互反馈，不用重阴影制造厚重卡片。

### 5.3 Z-index

| Token | 层级 | 用途 |
|---|---:|---|
| `--z-rail` | 20 | 侧栏 |
| `--z-header` | 30 | 顶部 Header |
| `--z-menu` | 40 | 菜单 |
| `--z-popover` | 50 | Popover |
| `--z-modal` | 80 | Modal |
| `--z-drawer` | 100 | Drawer / Sheet |
| `--z-toast` | 200 | Toast |

新增浮层先选择语义层级，不要自行发明任意 z-index 数字。

## 6. 当前应用 Shell

AppLayout 当前主导航数组实际有四项（源码有一条旧注释误写为三项）：

1. 首页 → `/`
2. 此刻 → `/moments`
3. 发现 → `/discover?type=ARTICLE`
4. 星系 → `/galaxies`

其他全局入口：

- 创作按钮 → `/studio`。
- 登录用户：通知铃铛 Popover、MessageMenu、UserMenu。
- 游客：登录、注册。
- Footer：公告、社区活动、探索创作者、指南、社区规则、推荐反馈。
- Editor route 不渲染全局 Footer。

消息中心和通知入口**已经实现**：`/messages` 路由、MessageMenu、NotificationBell 和 NotificationsPage 均存在。任何“消息中心/私信未建设”的旧说明均已过时。

导航可见名称“此刻”与品牌文案规范中正式业务词“动态”存在命名差异；系列页面多处使用“星册”，与品牌规范明确禁止“星册”的规则冲突。该文档记录现状，不替代品牌文案审计和产品用词决策。

## 7. UI 组件与实现约定

- 样式：Tailwind CSS 3 + CSS semantic tokens。
- 基础组件：`src/components/ui/`，包含 Button、Card、Sheet、Dialog、Tabs、Select 等。
- Radix primitives 用于 Dialog/Sheet 等交互行为；优先复用已有 primitive，避免自行实现焦点陷阱和滚动锁。
- 图标：Lucide React；真实图标不使用 emoji。
- 共享布局/内容组件：`src/components/shared/` 与 `src/components/layout/`。
- 业务 UI 放在对应 `src/features/<domain>/`，跨域可复用组件再提升到 shared/ui。
- 全局样式入口：[globals.css](../../xingyu-web/src/styles/globals.css)，token 定义：[tokens.css](../../xingyu-web/src/styles/tokens.css)。

### 7.1 无障碍

- 键盘焦点使用 `.focus-ring` / `--ring`。
- 页面应有可跳过 Header 的 skip link。
- Dialog/Sheet 使用 Radix 的焦点管理、Esc 关闭、遮罩关闭和焦点返回。
- 对减少动态效果偏好使用 `prefers-reduced-motion: reduce`。
- 不能只靠低对比度灰色区分状态；颜色之外还需文字/图标语义。

## 8. 页面布局参考与历史资料

- [前端 Layout 设计方案](./前端Layout设计方案.md)：保留历史批次实施与验收记录；它不是当前所有页面的唯一规范。
- [首页设计参考](./pages/home.md)：首页页面级参考，实际以当前 HomePage 源码为准。
- [Skeleton 说明](./skeletons/README.md)：加载骨架的历史/共享约定。
- [Web 路由审计](../audit/2026-12-11-web-route-audit.md)：当前路由与认证边界。
- [品牌文案规范](../../星语社区-品牌语言与场景文案规范-v1.1-整合正式稿.md)：产品词汇与文案边界。
- [品牌文案实施审计](../audit/2026-12-11-web-brand-copy-audit.md)：当前页面文案与规范差异。

## 9. 新页面验收清单

1. 页面是否使用语义 token，而不是新增散落色值？
2. 页面标题、正文、辅助信息是否遵循字号层级？
3. 页面 Shell、卡片、列表和阅读列宽是否匹配页面密度？
4. 控件边界、焦点环和状态色是否满足可读性？
5. 交互是否使用现有 Radix/共享组件，正确处理焦点和滚动？
6. 移动端导航、表格、筛选、弹窗和空状态是否可用？
7. 加载中、空结果、请求失败、无权限和未公开是否区分？
8. 文案是否符合品牌规范，是否暗示不存在的身份、等级、推荐算法或功能？
9. 是否为页面补充组件/路由测试，并在实际视口验证？

## 10. 维护约定

tokens.css 与 globals.css 是视觉基础的事实来源；MASTER 是解释性规范。两者不一致时先检查源码，再更新文档和历史注释。页面级设计方案若与当前实现冲突，应标记为历史记录或重新验收，不要默认旧方案仍然有效。
