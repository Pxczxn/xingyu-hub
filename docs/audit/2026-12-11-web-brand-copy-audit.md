# Web 品牌文案实施核对（2026-12-11）

> 核对基线：`pxczxn` 分支，2026-12-11。对照 [品牌语言与场景文案规范 v1.1](../../星语社区-品牌语言与场景文案规范-v1.1-整合正式稿.md)，扫描范围为当前 `features/*/pages/*.tsx` 下的 92 个非测试页面 TSX 和 35 个测试 TSX（共 127 个文件），检查「星册、此刻、星友、星辰、星讯、星信、星题、星藏」等指定品牌词；另核对 AppLayout/路由主导航。此处是**页面级词汇核对**，不是对所有 TSX 组件、后端通知模板、Admin、uni-app 的完整文案审计。

## 1. 结论

<badge color="warning">存在明确规范冲突</badge>

当前 Web 页面中，系列业务仍大量使用“星册”，而品牌规范 §6.1 明确把“星册”列为不应替代“系列”的造词。该冲突不是个别遗留：在文章详情、书架、发现榜单、搜索、活动投稿、星系内容推荐、个人主页、系列列表/详情/编辑、协作邀请和创作中心等多个页面均可见。

“此刻”是动态业务的现行页面名称，但规范的正式业务词表使用“动态”。这属于命名一致性问题；规范没有把“此刻”列入绝对禁用强世界观词，因此建议产品确认是否保留为页面品牌名，或全站统一回“动态”，不能在不同页面混用。

“星友”属于规范允许的品牌称呼，在公开主页、用户搜索和关系场景中可继续使用；安全、账号、隐私和权限场景仍优先使用“用户/账号”等直白词。

## 2. 明确冲突：系列被称为“星册”

规范明确要求保留“系列”，并将“星册”列为禁用的机械星语化业务词。当前多个页面仍使用“星册”，典型证据：

| 页面 / 文件 | 当前文案示例 | 建议 |
|---|---|---|
| [ArticleDetailPage](../../xingyu-web/src/features/article/pages/ArticleDetailPage.tsx#L284) | “星册”“收录于星册” | “系列”“收录于系列” |
| [RegisterPage](../../xingyu-web/src/features/auth/pages/RegisterPage.tsx#L235) | “建星册” | “创建系列” |
| [BookshelfPage](../../xingyu-web/src/features/bookshelf/pages/BookshelfPage.tsx#L52) | “已订阅的星册” | “已订阅的系列” |
| [DiscoverPage](../../xingyu-web/src/features/discover/pages/DiscoverPage.tsx#L230) | “星册榜” | “系列榜” |
| [SearchPage](../../xingyu-web/src/features/discover/pages/SearchPage.tsx#L150) | “文章、星册、此刻与星友” | “文章、系列、动态和用户/创作者” |
| [CreatorsPage](../../xingyu-web/src/features/creators/pages/CreatorsPage.tsx#L764) | “星册”计数 | “系列” |
| [EventDetailPage](../../xingyu-web/src/features/events/pages/EventDetailPage.tsx#L480) | “文章、星册或此刻” | “文章、系列或动态” |
| [EventSubmitPage](../../xingyu-web/src/features/events/pages/EventSubmitPage.tsx#L329) | “可投稿的星册” | “可投稿的系列” |
| [GalaxyContentPage](../../xingyu-web/src/features/galaxies/pages/GalaxyContentPage.tsx#L497) | “文章或星册” | “文章或系列” |
| [MyCommentsPage](../../xingyu-web/src/features/me-activity/pages/MyCommentsPage.tsx#L72) | 类型标签“星册” | “系列” |
| [MyLikesPage](../../xingyu-web/src/features/me-activity/pages/MyLikesPage.tsx#L160) | “文章、此刻或星册” | “文章、动态或系列” |
| [GrowthPage](../../xingyu-web/src/features/me-growth/pages/GrowthPage.tsx#L95) | 类型标签“星册” | “系列” |
| [UserProfilePage](../../xingyu-web/src/features/profile/pages/UserProfilePage.tsx#L218) | 标签“星册” | “系列” |
| [PublicSeriesDetailPage](../../xingyu-web/src/features/series/pages/PublicSeriesDetailPage.tsx#L210) | “该星册不存在或尚未公开” | “该系列不存在或尚未公开” |
| [PublicSeriesListPage](../../xingyu-web/src/features/series/pages/PublicSeriesListPage.tsx#L190) | “星册广场” | “系列”或“系列广场” |
| [PublicSeriesReadPage](../../xingyu-web/src/features/series/pages/PublicSeriesReadPage.tsx#L354) | “星册不存在或无权访问” | “系列不存在或无权访问” |
| [SeriesArticlesPage](../../xingyu-web/src/features/series/pages/SeriesArticlesPage.tsx#L404) | “星册编排加载失败” | “系列编排加载失败” |
| [SeriesEditPage](../../xingyu-web/src/features/series/pages/SeriesEditPage.tsx#L280) | “编辑星册” | “编辑系列” |
| [SeriesListPage](../../xingyu-web/src/features/series/pages/SeriesListPage.tsx#L58) | “创建星册” | “创建系列” |
| [SeriesNewPage](../../xingyu-web/src/features/series/pages/SeriesNewPage.tsx#L143) | “创建星册” | “创建系列” |
| [CollaborationInvitePage](../../xingyu-web/src/features/studio/pages/CollaborationInvitePage.tsx#L145) | “选择一本星册” | “选择一个系列” |
| [StudioPage](../../xingyu-web/src/features/studio/pages/StudioPage.tsx#L150) | “创建星册” | “创建系列” |

以上是代表性命中，不是所有出现位置的完整枚举。除 UI 文案外，注释、aria-label、空状态、搜索 placeholder、类型标签和测试断言也需要一起核对。

## 3. 命名不一致：动态与“此刻”

当前 Web 的动态领域路径为 `/moments`，但用户可见词汇存在两套表达：

- AppLayout 主导航标签为“此刻”，目标为 `/moments`。
- AppLayout 全局搜索 placeholder 为“文章、星册、此刻、星友”。
- MomentsPage / MomentDetailPage / MyMomentsPage 多处使用“此刻”。
- EventSubmitPage、EventDetailPage、SearchPage、UserProfilePage、MyLikesPage 等又把“此刻”当作内容类型名。
- 部分注释和内容类型说明使用“动态”。

规范 v1.1 §4.5、§6.1 将“动态”作为正式业务词。建议先定一个全站口径：

- 如果坚持“此刻”作为品牌化页面名，内容类型、搜索、举报、投稿、列表和个人主页都应统一，并在品牌规范中明确批准。
- 如果遵循现有正式词表，用户可见名称统一改为“动态”；路径 `/moments` 和后端对象类型不需要随文案一起改。

本轮不擅自决定产品命名，也不修改代码。

## 4. 当前符合规范的部分

- “消息”“私信”“群聊”“通知”已在消息相关页面中使用普通业务名称；消息中心已真实存在，不能继续引用旧设计文档中“未建设”的状态。
- “成长记录”“徽章成就”保留原名，符合规范中不把旧成长数据伪装成“星辰轨迹/星辰荣誉”的要求。
- “星友”用于用户关系和公开互动语境，符合品牌规范允许的称呼；安全、账号、权限相关表达仍应使用直白词。
- “文章”“收藏夹”“阅读历史”“创作空间”“创作中心”等正式业务词在相关页面中仍有使用。
- 加载失败、无权访问、内容不存在等状态文案多数以普通中文表达；仍需按各页面完整状态分支逐项验收。

## 5. 与设计系统/路由的联动问题

1. [AppLayout](../../xingyu-web/src/layouts/AppLayout.tsx) 的导航数组当前有“首页 / 此刻 / 发现 / 星系”四项；同文件旧注释称“只有三条”，注释已过时。
2. AppLayout 搜索框 placeholder 使用“星册、此刻、星友”，与 SearchPage 的帮助说明保持一致，但其中“星册”违反规范。
3. [MASTER.md](../../docs/design-system/MASTER.md) 旧版曾写消息中心/私信入口未实现；当前 MessageMenu、NotificationBell、`/messages` 页面已存在，旧说明已在本轮设计系统更新中纠正。
4. `/discover` 裸路径现在重定向到 `/rank`，带 `type` 参数才渲染 DiscoverPage；“发现”导航、页面标题和榜单命名应保持一致。

## 6. 建议的实施顺序

本审计只记录差异，不授权自动改代码。后续若单独批准文案统一，建议按以下顺序：

1. **P0：系列词汇**——将用户可见的“星册”统一为“系列”，包含页面标题、按钮、空状态、计数、搜索 placeholder、aria-label 和错误信息。
2. **P1：动态词汇**——先确认“此刻”是否为正式品牌词；确认后再统一导航、搜索、类型标签、投稿和举报语境。
3. **P1：全局搜索文案**——按真实支持的对象统一描述为文章、系列、动态、用户/创作者；不要宣称支持话题搜索，除非当前搜索接口确实返回话题。
4. **P2：品牌称呼复核**——逐项确认“星友”“星语探索者”等称呼是否处于规范允许场景，不扩张成账号等级或星辰资格。
5. 补充文案测试或快照检查，验证中英文、窄屏换行、屏幕阅读器名称和空/错/无权限状态。

## 7. 审计边界

本轮已扫描 92 个 feature 页面 TSX 文件中的指定品牌词，并查看 AppLayout、路由和设计 token；但没有逐行审查所有共享组件、Toast 文案、后端错误码、通知模板、Admin 和 uni-app。因此：

- “星册”是已确认存在的规范冲突。
- “此刻”是已确认的全站命名分歧，需产品决定。
- 不能据本报告声称 Web 全站文案已全部完成审计。
- 本轮没有修改任何产品页面文案或交互行为。
