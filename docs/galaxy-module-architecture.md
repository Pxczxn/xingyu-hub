# 星语社区 · 星系（Galaxy）模块架构与设计文档

> **定位**：星系是星语社区中围绕特定主题、创作方向或兴趣群体组织的**自治型社区空间**。它既是内容策展的聚合容器，也是创作者建立长期归属感与协作关系的组织单元。

---

## 一、核心定位与设计原则

1. **以 Slug 为唯一公共标识**：所有社区端星系路由与接口均以 `slug` 寻址（`/galaxies/:slug`），不暴露内部 `id` 作为公开 URL。
2. **三态成员模型（Viewer-Scoped）**：
   - `joined = null`：游客态（不得渲染为“未加入”）。
   - `joined = false`：已登录非成员，可结合 `pendingJoinRequest` 区分“可加入/可申请”与“等待审核”。
   - `joined = true`：已加入成员，结合 `myRole`（`OWNER` / `ADMIN` / `MEMBER`）决定管理权限。
3. **自治与治理分离**：
   - 日常运营（资料设置、入群审批、主动邀请、内容推荐审核、置顶/移出、成员治理）下放给星系 `OWNER` / `ADMIN`。
   - 平台级准入（社区建系申请审批、官方星系设立、全局治理下架）保留在 `AdminGalaxyController`。
4. **诚实降级**：简介/封面为空时直接省略或使用确定性装饰图（`GalaxyVisual`），不伪造运营文案；被治理下架的内容通过 `search_document.removed_at IS NULL` 自动从星系内容流中过滤。

---

## 二、角色与权限矩阵

| 能力 | 游客 | 非成员 | `MEMBER` | `ADMIN` | `OWNER` | 平台管理员 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 浏览星系广场 / 概览 / 内容 / 成员 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 直接加入（`OPEN`）/ 申请加入（`APPROVAL`） | ❌ | ✅ | — | — | — | — |
| 自主退出星系 | ❌ | — | ✅ | ❌（需先降级） | ❌（需先转让） | — |
| 推荐自己的公开文章 / 星册 | ❌ | ❌ | ✅ | ✅ | ✅ | — |
| 修改星系资料 / 封面 / 入群方式 | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| 审批入群申请 / 审核内容推荐 | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| 置顶 / 取消置顶 / 移出内容 | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| 站内定向邀请星友 / 撤销邀请 | ❌ | ❌ | ❌ | ✅ | ✅ | — |
| 移除普通成员（`MEMBER`） | ❌ | ❌ | ❌ | ✅ | ✅ | — |
| 任命 / 撤销管理员（`ADMIN`） | ❌ | ❌ | ❌ | ❌ | ✅ | — |
| 移除管理员 / 转让星主 | ❌ | ❌ | ❌ | ❌ | ✅ | — |
| 提交建系申请（满足准入条件） | ❌ | ✅ | ✅ | ✅ | ✅ | — |
| 审批建系申请 / 设立官方星系 | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

---

## 三、数据模型（SQL 演进脉络）

| 表名 | 迁移版本 | 核心字段与职责 |
| :--- | :--- | :--- |
| `galaxy` | 基线 + V051 | `id`, `slug`, `name`, `official`, `join_mode` (`OPEN`/`APPROVAL`), `description`, `cover_url` |
| `galaxy_member` | V021 | `galaxy_id`, `user_id`, `role` (`OWNER`/`ADMIN`/`MEMBER`), `joined_at`（唯一键 `galaxy_id + user_id`） |
| `galaxy_join_request` | V033 | 入群申请：`galaxy_id`, `user_id`, `message`, `status` (`PENDING`/`APPROVED`/`REJECTED`), `resolved_at` |
| `galaxy_content` | V021 | 已上架内容：`galaxy_id`, `object_type`, `object_id`, `pinned`, `created_at` |
| `galaxy_content_submission` | V054 | 内容推荐申请：`galaxy_id`, `submitter_id`, `object_type` (`ARTICLE`/`SERIES`), `object_id`, `note`, `status`, `reject_reason` |
| `galaxy_invite` | V074 | 主动邀请：`galaxy_id`, `inviter_id`, `invite_type` (`DIRECT`/`LINK` 预留), `invitee_user_id`, `token`, `note`, `max_uses`, `used_count`, `status`, `expires_at` |
| `galaxy_creation_application` | V074 | 社区建系申请：`applicant_id`, `name`, `slug`, `description`, `cover_url`, `join_mode`, `reason`, `status`, `reject_reason`, `created_galaxy_id` |

---

## 四、核心业务状态机

1. **入群流程**：
   - `OPEN`：`POST /galaxies/{slug}/join` → 直接写入 `galaxy_member (MEMBER)`。
   - `APPROVAL`：`POST /galaxies/{slug}/apply` → 写入 `PENDING` → 管理者审批 `APPROVED`（写 `galaxy_member` + 发站内通知）或 `REJECTED`（发站内通知）。
2. **主动邀请流程（`DIRECT`）**：
   - 管理者搜索候选星友（自动排除已有成员）→ `POST /galaxies/{slug}/invites` → 写入 `PENDING` 并向被邀请人发站内通知。
   - 被邀请人在「我的星系」中处理：`accept`（绕过入群审核直接写入 `galaxy_member` + 置 `ACCEPTED`）、`decline`（置 `DECLINED`），或管理者 `revoke`（置 `REVOKED`）。
   - *扩展预留*：`galaxy_invite` 已包含 `invite_type = 'LINK'`、`token`、`max_uses`、`used_count`、`expires_at` 字段，后续可直接扩展站外邀请链接。
3. **内容策展流程**：
   - 成员在内容页推荐已公开发布的 `ARTICLE`（`PUBLISHED`）或 `SERIES`（`ACTIVE`）→ `PENDING` → 管理者审核通过后同一事务写入 `galaxy_content` 并通知作者；拒绝需填理由。
4. **有条件的普通星友建系流程**：
   - 准入校验：`GET /me/galaxy-applications/eligibility`（当前规则：至少公开发布 1 篇文章）。
   - 提交申请：`POST /me/galaxy-applications` → 校验资格、slug 格式与唯一性 → 写入 `PENDING`。
   - 平台审批：`AdminGalaxyController` 审批通过后同一事务创建 `galaxy (official=false)` + 赋予申请人 `OWNER` 角色 + 发送通知。

---

## 五、前后端接口清单

### 1. 社区端星系接口（`/api/v1/galaxies/...`）
- **公开读**：`GET /galaxies`、`GET /galaxies/{slug}`、`GET /galaxies/{slug}/members`、`GET /galaxies/{slug}/content`
- **成员动作**：`POST /galaxies/{slug}/join`、`DELETE /galaxies/{slug}/members`、`POST /galaxies/{slug}/apply`、`POST /galaxies/{slug}/content-submissions`、`GET /galaxies/{slug}/content-submissions/mine`
- **管理者自治**：
  - `PATCH /galaxies/{slug}`（资料/封面/入群方式）
  - `GET /galaxies/{slug}/join-requests`、`POST .../approve|reject`
  - `GET /galaxies/{slug}/content-submissions`、`POST .../approve|reject`
  - `PATCH /galaxies/{slug}/content/{contentId}`（置顶）、`DELETE /galaxies/{slug}/content/{contentId}`（移出）
  - `GET /galaxies/{slug}/invite-candidates`、`GET/POST /galaxies/{slug}/invites`、`DELETE /galaxies/{slug}/invites/{inviteId}`
  - `PATCH /galaxies/{slug}/members/{userId}/role`、`DELETE /galaxies/{slug}/members/{userId}`、`POST /galaxies/{slug}/transfer-owner`

### 2. 个人维度接口（`/api/v1/me/...`）
- `GET /me/galaxies`
- `GET /me/galaxy-invites`、`POST /me/galaxy-invites/{inviteId}/accept|decline`
- `GET /me/galaxy-applications/eligibility`、`GET/POST /me/galaxy-applications`

### 3. 平台管理端接口（`/community/galaxies/...`）
- 原有建系/改系/内容策展/入群与投稿审核外，新增：`GET /applications`、`POST /applications/{id}/approve|reject`。

---

## 六、前端页面架构（`xingyu-web/src/features/galaxies/`）

- `GalaxyListPage`（`/galaxies`）：探索星系 + 我的星系（完整网格）+ 待处理星系邀请 + 申请创建星系弹窗 + 忽略大小写搜索。
- `MyGalaxiesPage`（`/me/galaxies`）：我加入的星系独立聚合页。
- `GalaxyShell`：统一白卡身份头（返回星系、封面/装饰图、统计、加入/申请弹窗/退出确认弹窗）与吸顶 Tab 栏（概览 / 内容 / 成员 / 仅管理者可见的「管理」）。
- `GalaxyDetailPage`（`/galaxies/:slug`）：精选置顶 + 最新内容 + 右轨成员预览（含真实头像）。
- `GalaxyContentPage`（`/galaxies/:slug/content`）：类型与置顶胶囊筛选 + 顶部「推荐我的作品」弹窗（支持文章/星册）+ 管理者快捷置顶/移出。
- `GalaxyMembersPage`（`/galaxies/:slug/members`）：角色筛选 + 搜索 + 真实头像 + 星主/管理员行内治理操作（设/撤管理员、移出、转让星主）。
- `GalaxyManagePage`（`/galaxies/:slug/manage`）：4 个子 Tab（入群审批 / 内容审核 / 邀请成员 / 星系设置）。
