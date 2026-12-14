# 用户菜单子页面 · 系统设计评审

**评审日期**：2026-12-11
**评审范围**：`UserMenu.tsx` 四组（内容/社交/成长/治理）全部入口 + 顶部账户行 + 底部设置，共 16 个路由入口
**证据口径**：
- 源码声明值：`src/features/**/pages/*.tsx`、`UserMenu.tsx`、`tokens.css`、`globals.css`（Grep + Read 精确提取，已剥离注释）
- 渲染像素：用户提供的两张截图（`/me/moments` 空态、用户菜单分组区），经 Pillow 程序化取色与行带扫描
- 其余 14 个入口**无截图**，结论仅基于源码声明值，标注为「低置信度、视觉未验证」

---

## 评审概览

用户菜单下的 16 个入口页共享一套成熟的骨架系统（`ArchetypeFrame` + `PageMasthead` + `PageState`），**对齐纪律、token 化、文案克制**三项达到较高水准，可见文案破折号 0 处、中文空话仅 1 处边界词。最大系统性问题不是单页缺陷，而是**三类跨页漂移**：概览数值字号在 14/18/36px 三档间无规律切换、区块标题在 `section-heading`/`text-h2`/`text-h3` 间漂移、空态缺就地主 CTA（4+ 页同构）。这些漂移单看每页都"说得通"，合起来让同一产品在 16 个页面里呈现出三套视觉方言。

---

## 质量评分卡（菜单整体）

| 维度 | 得分(/10) | 核心问题 |
| :--- | :--- | :--- |
| 布局与对齐 | 8 | 骨架统一、行带对齐精准；概览卡内部排布三档并存 |
| 色彩与对比度 | 8 | 全 token 化，文字最低 4.83:1 达标；卡片边 1.19:1 偏淡 |
| 字体与排版 | 6 | 标题 24/18px 漂移、数值 14/18/36px 三档、菜单项与分组同级 |
| 控件与一致性 | 7 | 图标/圆角统一；次级箭头未弱化、概览卡组件未抽取 |
| 交互状态 | 6 | 三态齐全且错误有重试；空态普遍缺就地 CTA |
| 内容与文案 | 8 | 破折号 0、空话 1（边界）；分组名为内部术语、「沉淀」略虚 |

### 硬指标计数（16 页可见文案合计）

| 项 | 预算 | 实测 | 判定 |
|---|---|---|---|
| 破折号 `——` | ≤1/页，标题/按钮内 0 | **0 处** | pass |
| 眉标 | ≤ceil(section/3)/页 | **0 处** | pass |
| 中文空话 | 0（B 端 ≤2/页） | **1 处**（`moments`：沉淀） | pass（边界） |

> 注：源码注释中出现的 `——`（如 `ContentListPage` 7 处、`GrowthPage` 3 处）为非可见文本，已按规范排除，不计入。

---

## 16 页速览表

| # | 入口 | 组件 | 骨架 | 设计状态 | 最大问题 |
|---|---|---|---|---|---|
| 1 | `/me` | MeRedirectPage | 重定向 | 无 UI | 非页面，跳过视觉评审 |
| 2 | `/studio/content` | ContentListPage | Workbench 壳 | 异类 | 784L 单体，未走 ArchetypeFrame；表格式操作列 |
| 3 | `/me/collections` | CollectionsPage | SK2/line/compact | 一致 | 新建夹为弹窗，无独立页 |
| 4 | `/me/bookshelf` | BookshelfPage | SK6/line/compact | 有 rail | 概览数值 18px，与其他页不统一 |
| 5 | `/me/moments` | MyMomentsPage | SK6/line/loose | 无 rail | 概览数值 14px + `justify-between` 拉散；空态无 CTA |
| 6 | `/me/galaxies` | MyGalaxiesPage | SK2/line/loose | 一致 | 概览数值 18px |
| 7 | `/me/followers` `/me/following` | FollowListPage | SK6/line/compact | 有 rail | 同组件双向复用，靠 `copy` 区分（正确做法） |
| 8 | `/me/likes` | MyLikesPage | SK6/line/compact | 有 rail | 概览数值 36px，与 4/5/6 不统一 |
| 9 | `/me/comments` | MyCommentsPage | SK6/line/loose | 无 rail | 空态仅 `/discover` 次级链接，无就地 CTA |
| 10 | `/me/growth` | GrowthPage | SK3/shell+line/compact | 有 rail | 5 路独立读取，分段错误态设计优秀 |
| 11 | `/me/events` | MyEventsPage | SK6/line/compact | 有 rail | 概览数值 18px；推荐区结构完整 |
| 12 | `/me/badges` | AchievementBadgesPage | SK2/line/compact | 一致 | 未知徽章降级文案诚实（加分） |
| 13 | `/reports` | MyReportsPage | SK6/line/compact | 无 rail | **空态无「新建举报」入口**（`/reports/new` 存在） |
| 14 | `/appeals` | MyAppealsPage | SK6/line/compact | 无 rail | 同上（`/appeals/new` 存在） |
| 15 | `/guide` | GuideIndexPage | 无骨架 | 静态 | 94L 轻页，无 ArchetypeFrame |
| 16 | `/settings` | SettingsLayout + 8 子页 | 共享壳 | 一致 | 布局稳定，`/settings` 自身为重定向 |

---

## P1（重要 · 跨页系统性问题）

### P1-1 概览数值字号三档并存
- **位置**：`MyMomentsPage.tsx:349`（`text-meta` 14px）、`BookshelfPage`/`MyGalaxiesPage`/`MyEventsPage`（`text-title` 18px）、`FollowListPage`/`MyLikesPage`（`text-metric` 36px）
- **证据**：同名「概览」区块，`dd` 类名分别为 `text-meta font-semibold`、`text-title font-semibold tabular-nums`、`text-metric leading-none tabular-nums`
- **问题**：用户在「点赞概览」看到 36px 大数，切到「此刻概览」变成 14px 小数，同一产品的数据层级失去可预期性。更严重的是 `MyMomentsPage` 在宽卡里用 `justify-between` 把 label 与数值推到两端，数值不成列。
- **修复**：抽取共享 `OverviewStats` 组件，统一为「`dt: text-caption` 上 / `dd: text-metric` 下」的纵向堆叠（这是 FollowList/Likes 已有的正确形态，占多数），`MyMomentsPage` 改用它。

### P1-2 区块标题层级漂移
- **位置**：`MyMomentsPage.tsx:289` 用 `text-h3`（18px）+ Sparkles；同页 `:213` 用 `section-heading`（24px）；`MyLikesPage.tsx`、`BookshelfPage.tsx` 概览标题用 `text-h2`（24px）
- **问题**：同为区块标题，18/24px 混用；同为「概览」卡，有的带图标有的不带。
- **修复**：统一走 `.section-heading`，图标为可选 prop；或明确「卡内标题=18px、独立区块=24px」的语义并全量对齐。

### P1-3 空态普遍缺就地主 CTA
- **位置**：
  - `MyReportsPage.tsx` — 空态「探索不当内容时，可以通过举报帮助维护社区。」只给 `/guide` 链接，**没有「新建举报」按钮**，尽管 `/reports/new` 真实存在
  - `MyAppealsPage.tsx` — 同理，`/appeals/new` 存在但空态无入口
  - `MyCommentsPage.tsx` — 只给 `/discover` 次级链接
  - `MyMomentsPage.tsx` — 「发布第一条此刻后」无就地按钮（发布入口远在页头）
- **问题**：4 个页面在"零内容"这个用户最需要引导的时刻，只给了读文档/逛广场的次级路径，没有把用户送到创建动作。这与 16 页整体精致度不匹配。
- **修复**：空态组件统一提供 `action` prop；这 4 页分别传 `/reports/new`、`/appeals/new`、`/discover`、`/moments` 的主按钮。

### P1-4 菜单 IA：抽象分组名 + 二级嵌套
- **位置**：`UserMenu.tsx:20-90`（内容/社交/成长/治理四组）、`:243-247`（`DropdownMenuSubTrigger`）
- **证据**：截图像素——四行文字左缘 x=28、箭头 x=372-378 对齐精准，但四行均为抽象名词 + 右箭头，无内容预览；箭头与文字同为 `#111827`（17.74:1）
- **问题**：「治理」「成长」是内部术语，找「徽章」的用户不会先想到「成长」；四步路径（点头像→找组→hover→找项）过长。
- **修复**：高频项（我的内容/我的此刻/设置）提到一级平铺；分组改用户目标词（「成长与成就」「反馈与申诉」）；箭头弱化到 `text-muted-foreground`。

---

## P2（一般 · 单页与细节）

- **`/me/moments` 卡片边界**：实拍 #EBEBEB 1.19:1，白底白卡几近融合；token 自承 --border 仅做 divider，但此处用作卡片边 → 提高边框或阴影强度。（像素已验证）
- **`/me/moments` bio 与 ID 粘连**：`PageMasthead` 的 description 与 actions 中 `ID: xchen` 同行 `gap-2.5`，语义分属两列却视觉连读。（源码推断）
- **`/me/comments` / `/me/reports` 无 rail 一致性**：同为 SK6，moments/comments/reports/appeals 无 rail，其余有 rail；这是源码注释记录的刻意决策（`D=松/紧` 区分），**不是缺陷**，但需在Visit评审时确认密度切换是否可感知。
- **`/studio/content` 异类**：784L 单文件、Workbench 壳内表格式布局，与其余 15 页的 ArchetypeFrame 语言不同 → 建议拆分为列表组件 + 过滤栏 + 批量操作，纳入统一骨架评审。
- **`/guide`**：94L 轻页未走 ArchetypeFrame，若将来加侧栏需补齐骨架声明。
- **`/me/growth` 分段错误态**：5 路读取各自降级（「暂时无法读取徽章状态，因此这里不显示任何徽章。」）——**优秀实践**，建议作为其他多源页面的模板。
- **`/me/badges` 未知徽章降级**：「列表里有本页还不认识的徽章，已原样展示。」——诚实降级，加分。

---

## 具体问题位置汇总

- 用户菜单：`UserMenu.tsx:20-90`（分组命名）、`:243-247`（SubTrigger 箭头）
- 概览数值：`MyMomentsPage.tsx:344-350`、`FollowListPage.tsx`、`MyLikesPage.tsx`、`BookshelfPage.tsx`、`MyGalaxiesPage.tsx`、`MyEventsPage.tsx:421-444`
- 标题层级：`MyMomentsPage.tsx:213/289/323`
- 空态 CTA：`MyReportsPage.tsx`、`MyAppealsPage.tsx`、`MyCommentsPage.tsx`、`MyMomentsPage.tsx:219-226`
- 卡片边界与 bio：`MyMomentsPage.tsx:247`、`PageMasthead.tsx:99-129`

---

## 总结建议

**先做 P1-1（抽取 OverviewStats）+ P1-3（空态统一 action prop）**：这两个是组件级改动，一次修正覆盖 6+ 页面，投入产出比最高。接着 P1-4 菜单 IA 重组，直接降低「找不到」率。P2 的边界/文案属于第三轮打磨。

**值得保留**：`ArchetypeFrame` 的 SK/H/D/R 四维骨架、`GrowthPage` 的分段错误态、`BadgesPage` 的诚实降级、全站 token 化与破折号 0——这些是这套系统真正的资产，改版时不要动。

**置信度声明**：`/me/moments` 与用户菜单两项有截图像素 + 源码双证据；其余 14 页仅源码声明值，未做浏览器 computed style 与视觉实测，结论标注为低置信度。要提升置信度，需逐页启动 dev server 抓取 DOM 与截图。
