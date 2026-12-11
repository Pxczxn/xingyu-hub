# Home Page (`/`)

> **当前实现基线（2026-12-11）**：本文按当前 `HomePage`、`HomeSidebar`、`HomeFeedTabs`、`HomeNotice` 与设计 tokens 更新。旧版 `AnnouncementPanel` 仍保留在源码中，但不属于当前首页组合；不要把旧 IA 图当成现行实现。

## Purpose

首页是社区内容入口：先让访客看到可探索的内容，让登录用户快速回到关注流和继续阅读。首页以内容流为主，不是模块卡片仪表盘。

## Layout

当前页面由 `ArchetypeFrame` 负责页面骨架：

- `header="line"`、`density="compact"`。
- 未登录：`headerSlot` 使用 `EnhancedHero`，提供社区介绍与探索/创作入口。
- 已登录：`headerSlot` 使用 `SignedInGreeting`，并根据是否有公告展示公告提示。
- 有公告时，在报头与内容区之间插入一条 `HomeNotice`；无公告时不占位。
- 主内容区依次为：继续阅读（仅登录且有数据时显示）、内容流 Tab、当前 Tab 的内容列表。
- 右侧 rail 由 `HomeSidebar` 组成：我的星系、社区活动、热门话题。每个模块独立加载、独立处理错误和空状态。
- 当 rail 没有任何可显示内容时，页面不保留空侧栏，主内容按完整宽度布局。

## Feed tabs and data

首页只有两个真实数据源 Tab，顺序为「关注」「推荐」，使用下划线 Tab，不是胶囊筛选器。

| Tab | 已登录用户 | 游客 |
|---|---|---|
| 关注 | `MeHomeView.followUpdates` | `GuestHomeView.followingUpdates` |
| 推荐 | `MeHomeView.recommendations` | `GuestHomeView.discoveries` |

继续阅读只使用登录态 `MeHomeView.continueReading`；游客不显示该模块。

当前没有单独的「最新」Tab。不要在 UI 上添加一个没有独立数据契约的排序入口。

## Modules

| Module | Data source | Empty/error behaviour |
|---|---|---|
| 公告条 `HomeNotice` | `GET /api/v1/announcements?limit=3`，首页只展示选出的公告条目 | 无公告时完全隐藏；不是右侧卡片 |
| 继续阅读 `ContinueReadingStrip` | 登录态 `GET /api/v1/me/home` 的 `continueReading` | 仅登录且有记录时显示；加载时使用 skeleton |
| 热门话题 `TrendingTopicsPanel` | `GET /api/v1/topics` | 空数据时隐藏；按 `contentCount` 排序，标签使用「内容」而非「讨论」 |
| 社区活动 `CommunityEventsPanel` | `GET /api/v1/events?limit=...` | 空数据时隐藏；请求失败时保留错误状态 |
| 我的星系 | `GET /api/v1/me/galaxies` | 仅登录态请求；无已加入星系时隐藏 |

首页右侧栏当前不再展示「推荐创作者」模块；创作者发现属于发现页，不应从旧版 HomeSidebar 规划推断它仍在首页。

### Empty vs. error

`HomeSidebar` 的模块状态有意区分：

- `empty`：模块完全不渲染，不留下空卡片。
- `error`：保留错误面板，因为「请求失败」与「没有内容」是不同状态。
- 页面用与 rail 相同的 `hasSidebarContent` 规则决定是否保留侧栏，避免 rail 隐藏但主内容仍被压缩。

## API

| Endpoint | Use |
|---|---|
| `GET /api/v1/home` | 游客首页组合数据 |
| `GET /api/v1/me/home` | 登录用户首页组合数据 |
| `GET /api/v1/announcements?limit=3` | 首页公告 |
| `GET /api/v1/topics` | 热门话题 |
| `GET /api/v1/events?limit=...` | 社区活动列表 |
| `GET /api/v1/me/galaxies` | 当前用户加入的星系 |

页面组合与各 rail 模块分开加载。单个 rail 模块失败不应被描述为整个首页组合请求失败；具体错误边界以 `HomePage` 当前的 section loader 为准。

## Current components

| Component | Responsibility |
|---|---|
| `HomePage` | 首页数据加载、Tab 状态、公告选择与页面组合 |
| `EnhancedHero` | 游客首页介绍区 |
| `SignedInGreeting` | 登录用户首页报头 |
| `HomeNotice` | 报头与内容之间的单行公告 |
| `HomeFeedTabs` | 关注 / 推荐切换 |
| `ContinueReadingStrip` | 登录用户继续阅读 |
| `HomeFeedItem` | 内容流中的单条内容 |
| `HomeSidebar` | 我的星系、活动、话题的侧栏组合 |
| `TrendingTopicsPanel` | 按公开内容数量排序的话题列表 |
| `CommunityEventsPanel` | 社区活动列表 |

`AnnouncementPanel` 文件仍在仓库，但当前 `HomePage` 导入的是 `HomeNotice`，`HomeSidebar` 也不再渲染公告卡片。旧组件只作为待独立清理的遗留文件，不属于当前页面 IA。

## Visual baseline

首页遵循当前全站 tokens，而不是早期的奶油底色/金色强调方案：

- Canvas：`--background = #FFFFFF`。
- Primary ink：`--primary = #111827`。
- 唯一主要蓝色文字强调出口：`--accent-strong = #2563EB`。
- Sunken surface：`--surface-sunken = #F7F7F8`。
- Border：`--border = #EAEAEA`，用于分隔线；需要可感知控件边缘时使用更强边框 token。
- Tab 使用下划线样式；公告条是轻量横向信息条，不是独立 Hero 卡片。

全站颜色、字号、宽度和响应式基线见 [设计系统 MASTER](../MASTER.md)。

## Source references

- [HomePage](../../../xingyu-web/src/features/home/pages/HomePage.tsx)
- [HomeSidebar](../../../xingyu-web/src/features/home/components/HomeSidebar.tsx)
- [HomeFeedTabs](../../../xingyu-web/src/features/home/components/HomeFeedTabs.tsx)
- [HomeNotice](../../../xingyu-web/src/features/home/components/HomeNotice.tsx)
- [Home API](../../../xingyu-web/src/api/home/home.api.ts)
