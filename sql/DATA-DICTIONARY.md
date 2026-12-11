# 数据库数据字典（迁移来源索引）

> 核对基线：`pxczxn` 分支，2026-12-11。本文根据 `sql/V000__*.sql` 至 `sql/V074__*.sql` 的迁移脚本、表注释和迁移主题整理，作为表级导航，不是从线上数据库导出的最终物理结构快照。精确字段、索引、默认值和约束必须以迁移脚本及目标库 `information_schema` 为准。

## 1. 如何使用本字典

- 当前迁移序列：V000–V074，共 75 个版本文件。
- 新表通常在对应迁移中创建；后续版本还会增加字段、索引、唯一约束、外键或修改状态语义。
- 迁移文件名/表名不一定能说明当前最终结构；例如 V019 删除早期 Mars 演示表，V036 将 `creator_follow` 重命名为 `user_follow`。
- 部分迁移是数据修复或索引优化，不会新增表。
- 表之间并非都使用物理外键。多个社区领域表依靠 Service 层校验关联完整性。
- V001 是历史兼容恢复文件；不能单独把它视为当前最终 schema。

## 2. 主要业务表总览

### 2.1 社区账号、资料与身份

| 表 | 用途 | 关键关联 / 说明 | 首次引入或重要迁移 |
|---|---|---|---|
| `community_user` | 社区用户主档与账号状态 | 社区身份主键；与 profile、session、内容及授权关系关联 | V005、V026、V062–V063 |
| `community_profile` | 社区用户公开/私有资料 | 与 community_user 关联；隐私规则后续由 V055 收紧 | V005、V007、V022、V055 |
| `community_session` | 社区登录会话 | 与社区用户关联，承载独立于管理端的 session 生命周期 | V006 |
| `email_verification_token` | 邮箱验证令牌 | 与注册/邮箱变更流程相关 | V005 |
| `registration_idempotency` | 注册幂等记录 | 防止注册请求重复处理 | V005 |
| `username_history` | 用户名历史记录 | 与用户身份变更关联 | V007 |
| `recent_authentication` | 近期认证/单次使用认证记录 | 用于敏感操作的近期认证校验 | V006、V049 |
| `community_user_role` | 社区用户日常角色授权关系 | community_user 与 sys_role 的关联；V060 明确不把 community_user.role 当作日常授权事实 | V060 |
| `identity_verify_link` | 社区身份与历史管理档案风险核验关联 | 不是日常登录关联；ACTIVE 状态有唯一约束 | V060 |
| `community_account_reactivation_request` | 停用账号恢复申请 | 与 community_user 关联，记录申请和处理状态 | V062 |

### 2.2 文章、创作与发布

| 表 | 用途 | 关键字段 / 关系 | 首次引入或重要迁移 |
|---|---|---|---|
| `article` | 文章稳定身份壳 | 所属空间、所有者、分类、状态；不等同正文版本 | V010、V029、V041 |
| `working_draft` | 可编辑工作草稿 | 标题、摘要、正文、可见性、lock_version；每篇文章唯一工作草稿 | V010、V024、V040 |
| `formal_revision` | 冻结的正式文章版本 | revision_number、正文快照、来源草稿版本 | V010、V040 |
| `review_submission` | 文章送审记录 | 指向 article 与 formal_revision，维护审核状态 | V010、V029 |
| `review_decision` | 审核裁决记录 | 指向 review_submission，记录决定人和意见 | V010、V029 |
| `published_revision` | 当前发布版本指针 | article 与正式版本关联；不是草稿正文副本 | V010 |
| `content_trash` | 内容回收站记录 | 记录被移入回收站的内容及恢复信息 | V011 |
| `article_topic` | 文章与话题关联 | article_id + topic_id | V010 |
| `topic` | 社区话题主记录 | 话题名称、slug、层级与治理信息；V028/V030 后续扩展介绍和治理能力 | V004、V028、V030 |
| `topic_alias` | 话题别名 | 话题别名与规范化检索关系 | V009 |
| `reserved_word` | 保留词/敏感词基础数据 | 与话题/内容命名校验相关的基础词表 | V004 |
| `series` | 系列/专栏主记录 | 作者、slug、分类和封面等属性；后续扩展分类与封面 | V012、V070、V073 |
| `series_chapter` | 系列章节关系 | 系列与文章的编排关系 | V012 |
| `series_reader_state` | 系列阅读进度 | 用户在系列中的阅读状态 | V012 |
| `series_subscription` | 系列追更订阅 | user_id + series_id 唯一关系 | V033 |
| `moment` | 社区动态主记录 | 动态作者、内容和状态 | V014 |
| `moment_revision` | 动态版本记录 | 动态内容历史 | V014 |
| `user_onboarding` | 用户引导状态 | 社区用户 onboarding 进度/状态 | V015 |
| `notification` | 社区通知 | 用户通知及触发主体等通知数据 | V015、V044 |
| `announcement` | 社区公告 | 面向社区用户展示的公告内容 | V015 |
| `search_document` | 搜索索引文档 | 文章等内容的派生搜索数据；不是内容主表 | V015、V042–V043 |
| `seo_metadata` | SEO 元数据 | 与文章等公开内容的 SEO 信息关联 | V018 |

### 2.3 互动、关系与收藏

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `content_like` | 内容点赞关系 | 按对象类型和对象 ID 表达点赞 | V013 |
| `comment` | 评论 | 支持内容评论与后续治理/预览能力 | V013 |
| `collection` | 用户收藏集 | 收藏集主记录 | V013 |
| `collection_entry` | 收藏集条目 | 收藏集与被收藏对象关联 | V013 |
| `user_follow` | 用户关注关系 | V036 由旧 creator_follow 迁移/重命名而来 | V013、V036 |
| `topic_follow` | 话题关注关系 | 用户与话题关联 | V013 |
| `user_block` | 用户屏蔽关系 | blocker_id + blocked_id 唯一关系 | V033 |
| `saved_message` | 收藏消息 | 用户保存的消息关系 | V023 |

### 2.4 消息与群聊

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `conversation` | 会话主记录 | 私聊/群聊会话容器 | V016 |
| `conversation_member` | 会话成员关系 | 会话与用户关联 | V016 |
| `chat_message` | 消息记录 | 私聊/群聊消息统一数据表；附件与消息能力后续扩展 | V016、V023、V034、V045 |
| `group_join_request` | 群聊入群申请 | 群聊申请及处理状态 | V022 |

旧版 `sys_chat_group`、`sys_chat_group_member`、`sys_chat_group_message`、`sys_chat_message` 在 V019 被删除；不能把 V001 的旧聊天表当作当前消息模型。

### 2.5 内容治理、举报与申诉

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `report` | 用户举报 | 举报人、对象类型/ID、原因和状态 | V017、V047 |
| `report_supplement` | 举报补充材料 | 举报人与补充说明 | V033 |
| `moderation_case` | 治理案件 | 将举报组织为待处理案件 | V017 |
| `moderation_decision` | 治理裁决 | 案件处理结论 | V017 |
| `moderation_measure` | 治理措施 | 目标对象、措施类型、过期时间；V058 增加隐藏前状态 | V017、V058 |
| `appeal` | 用户申诉 | 关联治理案件；V046 调整裁决契约，V047 补唯一约束 | V017、V046–V047 |
| `topic_merge_record` | 话题合并审计记录 | 记录话题合并关系 | V030 |
| `explore_domain_application` | 探索领域创建申请 | 用户提出领域申请及状态 | V038 |

### 2.6 活动、指南与星系

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `community_event` | 社区活动 | 活动时间、状态和投稿开关 | V021 |
| `event_submission` | 活动投稿 | 活动与作品投稿关系 | V021 |
| `event_registration` | 活动报名 | 用户报名/取消状态 | V035、V041 |
| `guide_page` | 指南 CMS 页面 | slug、正文、排序和发布状态；V064/V065/V071 扩展文案/创作者/发现字段 | V021、V064–V065、V071 |
| `galaxy` | 星系主记录 | 星系身份、slug、入群模式等 | V004、V033、V051 |
| `galaxy_member` | 星系成员关系 | galaxy_id + user_id 关系 | V021 |
| `galaxy_content` | 星系已上架内容 | 只保存已经挂载的内容关系 | V021 |
| `galaxy_join_request` | 星系入群申请 | 用户申请加入及处理状态 | V033、V041 |
| `galaxy_content_submission` | 星系内容推荐申请 | 成员推荐作品，审核通过后写入 galaxy_content | V054 |
| `galaxy_invite` | 星系主动邀请 | 定向邀请及预留链接类型、使用次数和过期时间 | V074 |
| `galaxy_creation_application` | 星系创建申请 | 用户申请创建星系，审核后可生成 galaxy | V074 |

### 2.7 创作空间与协作

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `community_creation_space` | 用户创作空间 | 归属用户与分类配置；V039 增加置顶文章能力 | V005、V008、V039 |
| `creation_space_category` | 创作空间分类 | 用户空间内分类 | V008 |
| `collaboration_invite` | 创作协作邀请 | 邀请链接、有效期和工作范围等 | V024、V072 |
| `collaboration_member` | 创作协作成员关系 | owner_id + member_id 唯一；角色当前为 EDITOR | V056、V072 |

### 2.8 探索、标签与运营推荐

| 表 | 用途 | 说明 | 迁移 |
|---|---|---|---|
| `explore_domain` | 官方领域与个人探索领域 | 层级、slug、类型和状态 | V038 |
| `user_explore_domain` | 用户探索方向 | 用户与领域关联及排序 | V038 |
| `content_tag` | 内容标签 | 标签名称、slug 和规范化名称 | V038 |
| `article_tag` | 文章标签关联 | 文章与标签关联，包含来源字段 | V038 |
| `domain_tag_relation` | 领域与标签关联 | 领域导航与内容标签关系 | V038 |
| `featured_content` | 运营精选内容 | 文章/系列对象、排序和状态 | V031、V041 |
| `recommendation_feedback` | 推荐反馈 | 用户对推荐内容的反馈 | V024 |
| `community_api_token` | 社区 Open API Token | Token 前缀、哈希、scope、状态和最近使用时间 | V031、V041 |

### 2.9 管理端系统与审计

以下表主要来自 V001 基础管理端结构；后续迁移会继续调整字段、索引和种子数据。

| 表 | 用途 |
|---|---|
| `sys_user` | 管理端用户档案 |
| `sys_role` | 管理端角色及数据范围 |
| `sys_menu` | 菜单、路由和权限标识 |
| `sys_user_role` | 管理端用户-角色关联 |
| `sys_role_menu` | 角色-菜单关联 |
| `sys_role_dept` | 角色-部门数据范围关联 |
| `sys_dept` | 部门组织结构 |
| `sys_post` | 岗位 |
| `sys_user_post` | 用户-岗位关联 |
| `sys_dict_type` | 字典类型 |
| `sys_dict_data` | 字典数据 |
| `sys_config_group` | 分组系统配置 |
| `system_parameter` | 历史系统参数表/参数种子 | V025 清理未使用的参数种子项 |
| `reserved_word` | 保留词数据 | V004 建立的基础词表 |
| `sys_user_blacklist` | 管理端旧版用户黑名单表 | 与社区 user_block 不是同一张表 |
| `sys_notice` | 管理端通知/公告 |
| `sys_notice_send_log` | 通知发送记录 |
| `sys_user_notice` | 用户收件/已读状态；V061 增加社区用户身份隔离字段 |
| `sys_login_log` | 登录日志 |
| `sys_oper_log` | 操作日志 |
| `sys_api_access_log` | API 访问日志 |
| `sys_job` | 定时任务定义 |
| `sys_job_log` | 定时任务执行日志 |
| `sys_server` | 服务器连接配置 |
| `customer` | 管理端客户资料表，V059 新增 |
| `sys_sms_log` | 短信发送日志 |
| `admin_account` | bootstrap 管理账号记录 |
| `admin_audit` | bootstrap 管理审计记录 |
| `admin_capability` | bootstrap 管理能力/授权记录 |
| `auth_security_event` | 认证安全事件 |
| `bootstrap_state` | bootstrap 状态 |
| `recovery_grant` | 恢复授权记录 |

### 2.10 文件、可靠事件与定时任务基础表

| 表 | 用途 | 说明 |
|---|---|---|
| `sys_file` | 文件元数据 | V052 增加 file_config_id、file_purpose、visibility、owner_user_id、lifecycle_status 等 |
| `sys_file_config` | 文件存储配置 | 包含存储类型、主配置、公私桶和 endpoint 等配置字段 |
| `sys_file_group` | 文件分组 | 管理端文件分组 |
| `reliable_event` | 可靠事件 outbox | 事件状态、尝试次数、下一次执行时间、租约和错误信息；V053 增加租约检索索引 |
| `qrtz_blob_triggers`、`qrtz_calendars`、`qrtz_cron_triggers`、`qrtz_fired_triggers`、`qrtz_job_details`、`qrtz_locks`、`qrtz_paused_trigger_grps`、`qrtz_scheduler_state`、`qrtz_simple_triggers`、`qrtz_simprop_triggers`、`qrtz_triggers` | Quartz 持久化调度表 | 用于 Quartz Job/Trigger 状态、锁和调度恢复 |

## 3. 重要字段语义与状态边界

### 3.1 文章版本模型

- `article` 是文章身份壳。
- `working_draft` 是持续编辑的工作副本，`lock_version` 用于乐观并发控制。
- `formal_revision` 是送审时冻结的正式版本。
- `review_submission` 与 `review_decision` 记录审核流程。
- `published_revision` 指向当前公开版本。

不要直接用 `article.status` 代替可见性判断；访问还受 lifecycle、moderation、visibility 和发布指针影响。

### 3.2 社区身份与管理端身份

- `community_user.id` 是社区身份主键，相关社区业务表多使用 varchar UUID。
- `sys_user.id` 是管理端系统用户主键，常见为 bigint。
- `community_user_role` 用于社区用户日常授权，关联 `sys_role`。
- `identity_verify_link` 是风险触发时的交叉核验关系，不是日常登录映射。
- `sys_user_notice.community_user_id` 用于管理端站内信与社区用户身份隔离；旧 `user_id` 字段仍有历史兼容语义。

### 3.3 文件生命周期

V052 后的文件元数据不仅记录路径和 URL，还包含用途、可见性、所有者、生命周期状态和文件配置关联。公开/私有媒体读取、孤儿文件清理和发布时媒体提升需要结合 File Service 与业务调用链理解。

### 3.4 可靠事件状态

`reliable_event` 记录事件状态、attempt_count、max_attempts、next_attempt_at、lease_until 和 last_error 等。PROCESSING 记录通过过期租约恢复到 FAILED 或 ISOLATED；不要沿用 V053 之前“PROCESSING 无法恢复”的旧结论。

## 4. 版本变更索引

| 版本区间 | 主要主题 |
|---|---|
| V000–V009 | 迁移台账、基础管理端、bootstrap、社区账号与 session |
| V010–V018 | 文章发布、系列、社交、动态、搜索/通知、聊天、治理、SEO |
| V019–V020 | 移除早期 Mars 演示表/数据 |
| V021–V028 | 活动、指南、星系、群聊、消息附件、协作、注册和话题扩展 |
| V029–V041 | 内容状态与话题治理、增长、文件、社交补齐、探索导航、schema 对齐 |
| V042–V053 | 搜索索引、通知身份、申诉治理、认证、角色、文件元数据、可靠事件租约 |
| V054–V059 | 星系内容推荐、资料隐私、协作成员、加密配置、治理状态、客户表 |
| V060–V069 | 社区身份授权、停用恢复、指南字段和管理端组织/菜单数据 |
| V070–V074 | 系列分类/封面、指南发现、协作范围、星系邀请和建系申请 |

## 5. 核验与更新方法

在目标数据库上查看实际表结构：

```sql
-- 表清单
SELECT TABLE_NAME, TABLE_COMMENT
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;

-- 指定表字段
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_COMMENT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'article'
ORDER BY ORDINAL_POSITION;

-- 指定表索引
SHOW INDEX FROM article;
```

更新本字典时：

1. 先检查新增迁移及后续 ALTER/DROP/RENAME。
2. 再检查实体映射、Mapper SQL 和 Service 使用语义。
3. 若能连接目标库，以 `information_schema` 输出核对最终列、索引、约束。
4. 对状态枚举、时间单位、ID 类型、软删除和唯一约束注明证据。
5. 不要将“没有显式外键”误判为没有业务关联；也不要将字段命名相似误判为同一身份体系。

本轮未连接数据库导出最终 schema，也未对每张表逐列做线上结构核验。因此本文件提供表级业务索引和关键语义说明，不能代替指定环境的最终物理数据字典。
