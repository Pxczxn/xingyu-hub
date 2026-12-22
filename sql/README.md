# 星语数据库迁移说明

> 核对基线：`pxczxn` 分支，2026-12-23。当前顶层活跃迁移为 `V000__schema_migration.sql` + 合并基线 `V001__xingyu_baseline_schema_and_seed.sql`（由原 `V001`–`V076` 共 77 份历史迁移按序合并生成，原文件完整归档至 `sql/archive/`）。执行前务必确认目标数据库和脚本类型；本目录同时包含迁移、归档、重建、种子、诊断和回滚资料，它们不是同一种用途。

## 1. 目录说明

> **布局约定（2026-12-22 整理）**：版本迁移 `V*.sql` **必须平铺在本目录顶层**——
> 应用内 `SchemaMigrator`（默认 `../sql`）与重建脚本都按「单层目录 + `V\d+__*.sql`」
> glob 解析，放进子目录或改名都会被静默跳过。种子/清理/核验/诊断等非迁移资料
> 一律放 `dev-tools/`，回滚模板放 `rollback/`。

| 路径 / 文件 | 用途 |
|---|---|
| `V000__schema_migration.sql` | 创建迁移版本台账 |
| `V001__xingyu_baseline_schema_and_seed.sql` | 全量基线迁移（由原 `V001`–`V076` 共 77 份历史迁移按序合并而成，规范 LF 行尾） |
| `archive/` | 历史归档目录：存放合并前的 `V001__mars_base_schema_and_seed.sql` – `V076__galaxy_collection_and_submission_v2.sql`（共 77 份），仅作历史追溯与静态审计，`SchemaMigrator` 与重建脚本不会扫描此目录 |
| `rollback/` | 部分迁移的回滚 SQL 模板；不自动执行，也不保证所有迁移都有对应回滚 |
| `dev-tools/` | 非**迁移**的开发/测试辅助资料：种子与批量数据生成（`seed_*.sql`、`generate_*.py`）、测试数据清理（`cleanup_test_data.sql`）、数据核验（`verify_data.sql`）、只读性能诊断（`readonly-perf-diagnostics.sql`）。`SchemaMigrator` 只认顶层 `V*.sql`，这些文件不会被自动执行 |
| `rebuild.ps1` | Windows 开发库重建脚本，固定目标为 `xingyu_hub`，会 DROP 后重建 |
| `rebuild-test-db.sh` / `rebuild-test-db.ps1` | 测试库重建脚本，固定目标为 `xingyu_hub_test`，并清理显式指定的测试 Redis DB |

### 1.1 当前迁移版本

- 当前顶层活跃迁移为 `V000__schema_migration.sql` 与 `V001__xingyu_baseline_schema_and_seed.sql`（原 `V001`–`V076` 共 **77 份**历史迁移已完整归档至 `sql/archive/`）。
- 下一份新增迁移应从 `V002__描述.sql` 开始。
- 日常 schema 变更新增迁移文件，不要改写已发布迁移内容，否则会影响 checksum 与历史环境的一致性。
- 完整表级用途索引见 [DATA-DICTIONARY.md](./DATA-DICTIONARY.md)。

### 1.2 已合并历史迁移主题索引（`sql/archive/`）

| 版本 | 主题 |
|---|---|
| V000–V009 | 迁移台账、基础结构、bootstrap、社区账号/session、资料恢复、创作空间分类、话题别名 |
| V010–V018 | 文章版本/审核/发布流水线、生命周期、系列、社交、动态、发现与通知、会话消息、治理、SEO |
| V019–V020 | 移除 Mars 演示表及相关演示数据 |
| V021–V028 | 活动、指南、星系、群聊管理、消息附件、收藏消息、反馈、协作邀请、注册字段、Token 头对齐、话题介绍 |
| V029–V037 | 文章多维状态、话题治理、增长能力、文件配置、社交补齐、消息增强、活动报名、关注关系重命名、索引优化 |
| V038–V048 | 探索领域与标签导航、空间置顶、文章封面、schema 基线对齐、搜索索引回填/修复、通知身份、附件 file_id、申诉与治理约束 |
| V049–V053 | 单次近期认证、角色权限收敛、星系身份列、统一文件元数据、可靠事件租约恢复索引 |
| V054–V059 | 星系内容推荐、资料可见性、协作成员、RSA 配置保护、治理措施前状态、客户表与文件配置索引 |
| V060–V069 | 社区身份角色授权、身份核验关联、管理端通知社区用户隔离、账号停用/恢复、指南文案字段、管理端组织/岗位/菜单种子调整 |
| V070–V074 | 系列分类、指南正文补充发现页/创作者玩法说明、协作范围、系列封面、星系邀请与建系申请 |
| V075 | 星系生命周期、4 级角色升级、拉黑/公告/审计日志（`V075__galaxy_lifecycle_roles_and_audit.sql`）；官方星系补星主（`V075__official_galaxy_owner.sql`，无 OWNER 时把最早注册社区用户立为星主，幂等） |
| V076 | 星系内容合集（`galaxy_collection` / `galaxy_collection_item`）、主动邀请收录与投稿过期/冷却扩展 |

主题是便于定位的摘要，不代替逐份迁移文件中的精确 DDL、前置条件和数据变更说明。

## 2. 执行方式与安全边界

### 2.1 全新空库应用迁移（fresh-only）

[scripts/ci-apply-migrations.sh](../scripts/ci-apply-migrations.sh) 用于将完整迁移序列应用到全新空库。它会检查目标库状态，拒绝开发库 `xingyu_hub`，并拒绝已有表的非空数据库；它不是已有开发库/生产库的增量升级工具。

示例（执行前必须确认数据库名、账号和授权）：

```bash
DB_HOST=127.0.0.1 \
DB_PORT=3306 \
DB_USER=xingyu_migrator \
DB_PASSWORD='从安全凭据来源注入' \
DB_NAME=xingyu_prod \
  bash scripts/ci-apply-migrations.sh
```

脚本需要 MySQL 8。不要将示例密码写进 shell 历史、共享日志或仓库；生产迁移应由专用最小权限迁移账号执行，并在执行前完成备份和变更审批。

### 2.2 Windows 开发库重建（破坏性）

`sql/rebuild.ps1` 固定操作 `xingyu_hub`，会 DROP 并重建数据库。它不是增量升级工具，执行会清空该开发库中的全部数据。

```powershell
cd sql
.\rebuild.ps1
```

执行前需要提供 `DB_PASSWORD`，并确认连接的确实是本地开发 MySQL 与 `xingyu_hub`。不要将该脚本用于测试库或生产库。

### 2.3 测试库重建（破坏性，固定目标）

`rebuild-test-db.sh` / `rebuild-test-db.ps1` 固定目标为 `xingyu_hub_test`，不允许改成开发库或其他数据库。当前脚本还要求显式指定 `TEST_REDIS_DB`，编号必须位于 9–15；重建前会确认 Redis 连接与目标 DB，再清理该 DB，随后 DROP/CREATE 测试 MySQL 数据库并应用迁移。

示例：

```bash
TEST_DB_ADMIN_PASSWORD='测试环境管理员密码' \
TEST_REDIS_DB=9 \
  bash sql/rebuild-test-db.sh
```

测试运行账号与执行 DROP/CREATE 的管理员账号应分离。脚本会从被 Git 忽略的 `scripts/local-test-db.env` 补充本地变量，但不会覆盖调用进程中已经设置的环境变量。执行前应确认 MySQL/Redis 主机、端口和目标 Redis DB；脚本虽然固定数据库名，仍可能清理目标 Redis DB 的全部 key。

**当前需要注意的配置不一致：** `application-test.yml` 将测试应用连接到 Redis DB 7，但重建脚本只允许并清理 `TEST_REDIS_DB=9..15`。此外，当前 `ci-server.yml` 未设置 `TEST_REDIS_DB`，而脚本要求该变量必填。也就是说，测试应用实际使用的 Redis DB、重建脚本清理的 Redis DB 和 CI 环境变量尚未统一。修复时必须让三者指向同一专用测试 DB，再将修复后的脚本和 workflow 重新执行验证。

## 3. 应用内迁移开关

当前检查过的 dev/prod/test 配置均未启用应用启动时自动迁移。不要假设启动 Spring Boot 就会自动将数据库升级到最新版本。

- dev 默认 profile 由 `application.yml` 激活。
- prod 显式关闭 schema migration。
- 测试库结构由测试库重建脚本准备。
- 版本、checksum 和状态由 `schema_migration` 台账记录。

## 4. 迁移维护规则

1. 新增迁移使用连续版本号和双下划线命名：`V002__short_description.sql`。
2. 已发布迁移视为不可变；修正历史结构应新增 forward-fix migration。
3. 迁移应明确说明是否可重复执行、前置条件、数据影响、索引影响和回滚风险。
4. 不要把 `CREATE TABLE IF NOT EXISTS` 等同于整份迁移幂等；索引、约束、数据修复和动态 SQL 需要分别确认。
5. 回滚 SQL 应说明是否丢数据、是否可恢复，以及是否需要先备份；当前 rollback 目录只覆盖部分版本。
6. 迁移完成后核对 `schema_migration` 的 version、checksum、status，并检查关键表/索引。
7. 对生产库先备份并验证恢复路径，不要直接运行开发/测试重建脚本。

## 5. 历史兼容说明

`V001__mars_base_schema_and_seed.sql` 是历史兼容恢复文件，不是丢失原始 V001 的字节级副本。测试库重建脚本注释说明：原始 V001 文件曾丢失，当前文件依据历史 binlog 与种子资料恢复；其 checksum 与历史值不同。应用侧 SchemaMigrator / LegacyMigrationChecksums 对版本 001 有兼容映射。直接重建测试库时脚本会记录当前文件 checksum，这是新建测试库的预期行为。

V019 会移除早期 Mars 演示对象，包括 `student`、`coder_banner` 和旧 `sys_chat_*` 表。V036 将 `creator_follow` 迁移为 `user_follow`。因此不能把 V001 的原始建表清单当作当前最终 schema。

## 6. 重要注意事项

- 不要将 Navicat“仅结构”导出文件直接导入已有库；先确认导入动作不会覆盖或清空数据。
- 不要直接修改已发布迁移来“修复”某个环境的 checksum。
- 不要把 `sql/dev-tools/seed_*.sql` 或数据生成脚本当作生产迁移。
- 不要在不确认目标库的情况下运行任何 rebuild 脚本。
- 生产环境的文件存储配置、管理员口令、RSA 私钥、第三方密钥必须按部署流程设置，不应依赖演示种子值。
