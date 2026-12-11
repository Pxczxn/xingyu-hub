# Migration ledger reconciliation（xingyu_hub）

> **历史运维记录（2026-09 至 2026-10-12）**：本文只记录当时 dev 库 `xingyu_hub` 的 18 条 `RECONCILED` 台账补偿及后续完整性审计，不代表 2026-12-11 的当前数据库状态。本文的 42/52 行台账、116 张表等数字均为历史快照；当前迁移文件清单以 [SQL README](../../sql/README.md) 为准，生产部署流程以 [部署与运维手册](../../docs/operations/DEPLOYMENT.md) 为准。

> 本目录是 **dev 库 `xingyu_hub` 的 `schema_migration` 台账补偿记账**的唯一事实来源。
> 它**不是**迁移目录：这里不放任何 `V*.sql`，也永远不执行历史 migration 的 DDL/DML。
> 目录位置刻意选在 `maintenance/`：`sql/rebuild-test-db.sh` 与 `SchemaMigrator` 都会 glob
> `sql/V*.sql`，把维护脚本放进 `sql/` 会被当成迁移执行。

日期：2026-09-19
范围：dev 台账缺失的 **18 个版本** —— `021–025`、`028–040`
状态：**CLOSED（2026-09-20）** —— 真实 dev 台账已于 **2026-09-20 17:07:33** 补录 18 条 `RECONCILED`
（**24 → 42 行**）；随后以真实 dev 启动应用完成验收，**42/42 全部 skip**、`applied schema version` = 0，
台账 / schema / migration 涉及的业务数据前后完全不变。详见 §9 与 §10。

---

## 1. 结论摘要

| 项 | 值 |
|---|---|
| dev 台账（补录前） | 24 行 = `000–020`、`026`、`027`、`041` |
| fresh 台账 | 42 行 = `000–041`（由 `sql/V*.sql` 全量重建） |
| 缺失版本 | 18 个：`021 022 023 024 025 028 029 030 031 032 033 034 035 036 037 038 039 040` |
| 补录后目标 | 42 行（原 24 行逐字段不变 + 18 行 `RECONCILED`） |
| 结构证据 | dev 与 fresh **全结构指纹完全一致**（0 diff） |
| 结构指纹（审计快照口径，保留 CRLF） | `a8e7377274b99ec885c5066b3cb40d36c33fd1f2fbc50f11fdf3502271a0842b` |
| 结构指纹（脚本口径，CR 归一 + 字节序排序） | `3a6e6f03cdceded634e0c308b6881203249b0a4d1f8b10f0829c6ec714679457` |
| 覆盖维度 | COL 889 / IDX 386 / CON 186 / FK 15 / TBL 116 |
| checksum 口径 | 迁移文件**仓库规范 LF 原始字节**的 SHA-256，与 `SchemaMigrator` 同口径 |
| 逐版本核验 | 18/18 文件的 LF SHA-256 **全部等于** fresh 台账 checksum |
| 分类 | A=13，B=4，C=1，D=0（无版本因证据不足被排除） |

---

## 2. 为什么是 `RECONCILED` 而不是 `SUCCESS`

`SUCCESS` 是一个**执行事实**断言：该 migration 的 SQL 被完整执行且未报错。
本轮我们**没有**这个证据：

- 这 18 个版本在 dev 台账里根本没有记录，原始执行记录不可考；
- 本机 MySQL binlog 是 **ROW 格式**，无法还原历史执行的 SQL 文本
  （`SHOW BINLOG EVENTS` / `mysqlbinlog -R` 都拿不到语句文本）。

我们能证明的是**最终语义**：dev 与 fresh 结构 0 diff（DDL 后置条件全部成立），
且关键 DML 后置条件在 dev 成立（见 §4）。

所以正确的记账口径是：

> **`RECONCILED` = 该版本的最终语义已由审计确认满足，但历史执行本身未经证实。**

用 `SUCCESS` 会把「审计推断」伪装成「执行事实」，让未来的读者误以为我们亲眼见过这些迁移跑过。
用 `FAILED` 更荒谬。因此新增第三种状态。

**表结构无需变更**：`schema_migration.status` 是 `varchar(16)`
（定义见 `sql/V000__schema_migration.sql`），`RECONCILED` 只有 10 个字符，长度充裕；
`status` 列没有 ENUM/CHECK 约束，不需要 DDL。已实测确认 dev 与 fresh 的
`schema_migration` 建表语句均为 `status varchar(16) NOT NULL COMMENT '执行状态'`。

---

## 3. 18 版本矩阵

机器可读版本见同目录 [`2026-09-19-ledger-reconciliation.tsv`](./2026-09-19-ledger-reconciliation.tsv)
（`backfill-missing-ledger.sh` 的唯一输入）。

| version | provenance | non-idempotent | V041 补偿 | checksum（LF SHA-256，前 12 位） |
|---|---|---|---|---|
| 021 | A | no  | – | `9b56ffa22d82` |
| 022 | A | **yes** | – | `7225a73e4da4` |
| 023 | A | **yes** | – | `2d30c8a9b3f3` |
| 024 | A | **yes** | – | `269930938b6a` |
| 025 | A | no  | – | `56b1dbd0f2ad` |
| 028 | A | **yes** | – | `1ca2cd5f40f7` |
| 029 | A | no  | – | `12eab89f0b7f` |
| 030 | A | no  | – | `645d013092a2` |
| 031 | **B** | no  | **yes** | `50fe18576670` |
| 032 | **C** | no  | **yes** | `596ddb405d7e` |
| 033 | **B** | **yes** | **yes** | `8245d494ae3c` |
| 034 | **B** | **yes** | **yes** | `d0c13e223439` |
| 035 | **B** | no  | **yes** | `b1581fbcfa72` |
| 036 | A | **yes** | – | `d4cb638524de` |
| 037 | A | no  | – | `2d9ea3a86a9c` |
| 038 | A | no  | – | `37151d6a8188` |
| 039 | A | no  | – | `57714c3c6ef0` |
| 040 | A | no  | – | `ac698093ab82` |

**非幂等清单（7 条，绝对禁止重跑，重跑必报错）**：`022 023 024 028 033 034 036`
（无守卫 `ALTER … ADD COLUMN` / `RENAME`）。
`035` 虽幂等（`CREATE TABLE IF NOT EXISTS`），但重跑**不会补索引**——索引靠 V041 补齐。

---

## 4. provenance 分类依据

### A 类（13 个）——对象由该迁移自身创建，后置条件可观测

> **表述纪律（重要）**：下表的结论一律只到「**最终语义已满足**」为止。
> 这些后置条件足以排除"该迁移从未产生任何效果"，但**不能**证明"该 migration 在历史上确实被完整执行过"
> ——原始 ledger 记录缺失、binlog 为 ROW 格式无法还原 SQL 文本。
> 因此台账状态用 `RECONCILED` 而不是 `SUCCESS`；正文任何一处都不得写成"证明该迁移历史上执行过"。

| version | 证据（结论只到"最终语义已满足"） |
|---|---|
| 021 | `community_event(id …201, slug welcome-writing)`、`guide_page(id …301/302)` 在 dev 与 fresh 均在 |
| 022 | 群管理/用户偏好相关表列形状两库一致 |
| 023 | 消息附件/收藏相关表列形状两库一致 |
| 024 | 剩余特性相关表列形状两库一致 |
| 025 | V004 恰好播种那 4 行 `system_parameter`，V025 恰好删除这 4 个键；两库该表行数均为 0 → 空表完全由 V004+V025 解释，**不存在第三个删除者**（V004 已在 dev 台账且 checksum 一致）。据此判定 **V025 的最终语义已满足** |
| 028 | `topic.description` 两库精确等于迁移字面量（`'综合讨论与社区日常'` / `'官方公告与重要通知'`），7 个种子话题齐备 |
| 029 | 两库无 `TRASHED` 残留、无 NULL/空 `lifecycle_status`，取值集仅 `ACTIVE`；UPDATE 作用域不可回放，但**不存在反例** |
| 030 | V004 播种 `topic` 时 `status='ENABLED'`，V030 把 `ENABLED→ACTIVE`；两库均无 `ENABLED` → 据此判定 **V030 的最终语义已满足** |
| 036 | `creator_follow → user_follow` 的 RENAME/CHANGE/DROP INDEX 结果两库一致 |
| 037 | 索引优化结果与 fresh 一致（列顺序已由结构指纹覆盖） |
| 038 | `explore_domain` 24 / `content_tag` 18 / `domain_tag_relation` 21，`seed_key` 集合两库一致 |
| 039 | 创作空间置顶文章相关列/索引两库一致 |
| 040 | `working_draft.cover_url` 与 `formal_revision.cover_url` 两库均在。**来源不可区分**：该列可能由 V040 创建，也可能由历史等价的测试自愈 DDL（`addColumnIfMissing`）抢先创建——两者的定义含 `COMMENT` 完全相同。无论哪种来源，**最终定义一致** |

### B 类（4 个：031 / 033 / 034 / 035）——对象被测试侧自愈 DDL 抢先创建

历史上的测试自愈 DDL（`CommunityTestSupport.ensure*Schema` 等，已在 2A 阶段删除）用**精简定义**
抢先建表：没有 `COMMENT`、少了索引。此后 V031/V033/V035 里的
`CREATE TABLE IF NOT EXISTS` 全部退化为**空操作**，索引与注释便永久缺失，而台账仍显示"已应用"。

判定方法：**测试侧自愈 DDL 从不写 `COMMENT`**。某对象在 dev 中带着与 fresh 完全一致的
migration 声明 `COMMENT`，即证明其来源是 migration 而非测试 DDL。

**补偿关系（V041）**：`sql/V041__align_dev_schema_baseline.sql` 是 forward fix，
定义全部取自 fresh 的 `information_schema`（非手写），只补差异、不重放 V031/V033/V035、
不改任何历史 migration。它补齐了 6 个索引/唯一约束
（`user_block.idx_user_block_blocked`、`series_subscription.idx_series_subscription_series`、
`report_supplement.idx_report_supplement_report`、
`galaxy_join_request.uk_galaxy_join_request_pending`(UNIQUE) 与 `idx_galaxy_join_request_galaxy`、
`event_registration.idx_event_registration_user`）+ 7 张表 + 44 列 + 2 列的 `COMMENT`。

→ 因此 B 类的补录**必须先确认 V041 已 `SUCCESS` 且 checksum 正确**
（`18770193845ea75b8ce946551eb5cc728892962f1c497c999fd125241e961817`），
否则"最终语义已满足"这句话不成立。脚本已把该前置写成硬门槛。

**B 类记录必须标注**：`historical migration missing; final semantics reconciled by V041`。

### C 类（1 个：032）——被更早的 V001 完全抢先，两库均为 no-op

- V001 已建 `sys_file_config`（**ruoyi 形状**：`name varchar(100)`、有 `create_by`/`update_by`、
  索引 `idx_storage_type` + `idx_master`、表注释「文件存储配置表」），并 `INSERT id=1`
  （`domain=http://localhost:8080`、`base_path=D:/uploads`、`remark=默认本地存储配置`）。
- V032 用 `CREATE TABLE IF NOT EXISTS`（**另一套形状**：`name varchar(128)`、无 `create_by`、
  索引 `idx_sys_file_config_master`、注释「文件存储配置」）+ `INSERT IGNORE` id=1
  （`domain=http://localhost:7779`、`runtime/uploads`、`默认本地存储`）。
- **实测两库**：表形状、索引集、种子行取值**全部归属 V001** → V032 在 dev 与 fresh 的
  可观测效果均为**零**。

> ledger 记 `V032 SUCCESS` 只代表"该文件被完整执行且未报错"，
> **不代表 V032 声明的 schema 或种子被创建**。

→ 因此 C 类的补录前置是 **V001 形状成立**（脚本会断言 `sys_file_config` 的列类型/列集合/索引集/表注释）。
若哪天 `sys_file_config` 变成了 V032 的形状，说明 V001 基线被改过，此时补录 V032 就是错的，必须停下来。

---

## 5. 覆盖 / 替代关系

`V021–V041` 中全部"非新增类"改动只有：
`V029` 对 `review_decision`/`review_submission` 的 `MODIFY`、
`V036` 对自身表的 `RENAME`/`CHANGE`/`DROP INDEX`、
`V041` 的补注释 `MODIFY`。

→ **没有任何版本被更晚的 migration 覆盖或替代**；唯一的补偿关系来自 **V041**（见 §4 B 类）。

---

## 6. 未触碰项（本轮及补录均不改）

| 对象 | 处置 |
|---|---|
| `V001` | **不修改**。原始文件已丢失，现行文件是按执行记录恢复的等价迁移，靠 `LegacyMigrationChecksums` 精确映射兼容 |
| `V020` | **不修改** |
| `V041` | **不修改**（已 applied） |
| 历史孤儿对象 | **不动** |
| `register` / `login` 相关逻辑 | **不动** |

> 注（2026-10-12）：上表是本轮（2026-09 账本补偿）的自我约束，其中「历史孤儿对象不动」已被 **§11.3** 部分更新 ——
> 经用户确认，dev 中 7 张 `flow_*` 历史孤儿表已删除，以便 dev 结构与 fresh 对齐。理由、备份与恢复方式见 §11。

---

## 7. 如何执行

```bash
# 1) 默认 dry-run：只做前置校验，不写任何数据
bash maintenance/reconciliation/backfill-missing-ledger.sh

# 2) 确认输出后再真正补录
bash maintenance/reconciliation/backfill-missing-ledger.sh --apply
```

脚本的全部硬门槛、写入语义与验收标准见同目录 [`PLAN.md`](./PLAN.md) 第 3–4 节。

## 8. 脚本的锁生命周期（已审计）

`GET_LOCK('xingyu_hub_schema_migration', 30)` → 事务 → `COMMIT|ROLLBACK` → `RELEASE_LOCK`
**全部在同一条 MySQL 连接内完成**（APPLY 阶段只有一次 mysql CLI 调用；前面的 7 道前置门槛都是
取锁**之前**的短连接只读查询，不存在跨进程持锁）。

回滚是**显式 `ROLLBACK`**（经 `PREPARE/EXECUTE` 承载），不依赖"连接断开隐式回滚"。
运行时还会打印 `SAME_CONNECTION` / `LOCK_OWNED_BY_US` / `RELEASED` 三个自证标记并由脚本断言——
一旦有人把 APPLY 拆成多次 mysql 调用，`LOCK_OWNED_BY_US` 会变 0 并立即报错。
详见 [`PLAN.md`](./PLAN.md) 的「锁生命周期审计」小节。

---

## 9. 真实 dev 启动验收：42/42 skip（2026-09-20）

**目的**：确认补录后，以真实 `xingyu_hub` 启动一次**普通 Web 应用**（`XingyuHubApplication`，
**不是** Bootstrap CLI），在 `xingyu.schema.migration.enabled=true` 下 `000–041` 全部被识别为
已满足、**不执行任何历史 DDL/DML**。

**约束**：全程未修改任何 migration、未修改台账数据、未执行 maintenance backfill。

### 启动前基线（四项）

| # | 项 | 值 |
|---|---|---|
| ① | `schema_migration` 42 行完整快照 | 行数 42，sha256 `f6c57596e4bee12b7c361bfe9b93c7a4…` |
| ② | 18 条 `RECONCILED` 的 checksum/status/applied_at | 逐字段记录（见 §3 矩阵），`applied_at` 全部 `2026-09-20 17:07:33` |
| ③ | schema 指纹 | `3a6e6f03cdceded634e0c308b6881203…`（1592 行） |
| ④ | 业务数据行数指纹（115 张表，排除 `schema_migration`） | `a4af71570b260e1e5e0437a84c8113c2…` |

### 启动参数

```
--spring.profiles.active=dev  --server.port=7780  --server.address=0.0.0.0
--xingyu.schema.migration.enabled=true
```
datasource 使用真实 dev 凭据（库 `xingyu_hub`）。

### 验收结果

| 项 | 期望 | 实测 |
|---|---|---|
| 应用启动 | 正常 | `Started XingyuHubApplication in 12.658 seconds`；**全日志 ERROR = 0** |
| 普通 skip | 24 | **24** |
| `skipped reconciled schema version` | 18 | **18**（`021–025`、`028–040` 逐条输出） |
| skip 合计 | 42 | **42**（SchemaMigrator 日志共 43 行 = 42 skip + 1 legacy warn） |
| `applied schema version` | 0 | **0** |
| `Checksum mismatch` | 0 | **0** |
| `Unknown migration status` | 0 | **0** |
| `previously failed` | 0 | **0** |
| `001` legacy 兼容 | 命中并 skip | `schema version 001 命中 legacy checksum 兼容映射（台账遗留 checksum=63a670b7…，当前文件 checksum=8633753c…），视为同一历史迁移` → 随后 `skipped schema version 001` |
| 7780 HTTP | 正常响应 | `/` → **200**；`/druid/index.html` → **302**（登录跳转）；`/api/v1/appeals` → **405** + `application/json`；`/api/auth/login` → **404** + `application/json`（Spring MVC 调度正常） |

### 停止后比对

| 项 | 结果 |
|---|---|
| ① ledger | 42 → 42，**逐字节完全一致**（整表 sha256 仍为 `f6c57596…`） |
| ② 18 条 `RECONCILED` | checksum / status / applied_at **逐字段不变** |
| ③ 原 24 条 | **逐字段不变**（含 `001` legacy、`020`、`026`、`027`、`041`） |
| ④ schema 指纹 | **不变**（`3a6e6f03…`） |
| ⑤ 业务数据行数指纹 | **仅 1 张表变化**：`sys_api_access_log` 28614 → 28622（+8） |

> **关于 ⑤**：那 8 行来自**本次验收自身的 8 次 HTTP 探测**（19:31:10–19:31:43，`api_path` 可逐条对上）。
> `sys_api_access_log` 由 **V001** 创建，**不在 18 个补录版本内**，其表结构也未变（schema 指纹不变）。
> 因此 **migration 涉及的业务表零变化** —— ⑤ 的差异是"HTTP 验收"这个动作本身的访问日志副作用，
> 不是迁移或补录造成的。

### 验收后恢复

已恢复开发后端：`--spring.profiles.active=dev --server.port=7779`，**不显式开启 migration**，
沿用 dev 默认 `enabled=false`。实测 `SchemaMigrator` 日志行数 **0**（bean 未创建）、
`/` → HTTP 200、7780 已释放。

---

## 10. 状态：CLOSED

**ledger reconciliation 已正式关闭（2026-09-20）**：

- dev 台账 `000–041` 全量登记（42 行：`SUCCESS` 24 + `RECONCILED` 18），与 fresh 版本集合完全一致。
- 应用侧已验证：真实 dev 启动时 **42/42 全部 skip**，`applied schema version` = 0。
- 台账、schema、migration 涉及的业务数据在验收前后**完全不变**。
- 不再继续扩展迁移基础设施审计。

回滚方式见 [`PLAN.md`](./PLAN.md) 附录 B；备份
`.tmp-xingyu_hub_before_reconciliation_20260920-170556.sql` 待确认稳定后清理。

---

## 11. 2026-10-12 完整性审计与 dev 结构对齐

日期：2026-10-12
触发：用户要求检查数据库完整性；本节记录审计结论与随后的处置（经用户确认后执行）。
范围：dev `xingyu_hub` 为审计对象；fresh 参照为 `xingyu_hub_test`（**未改动**）。

### 11.1 审计结论摘要

| 检查项 | 方法 | 结果 |
|---|---|---|
| 物理完整性 | `mysqlcheck --check --databases` | dev + fresh 共 **241 张表全 OK** |
| 表集合 | `information_schema` | 审计前 dev 125 张 / fresh 116 张；对齐后 **116 / 116** |
| 引擎与字符集 | `information_schema` | 两库全 InnoDB + `utf8mb4_0900_ai_ci`，无非 utf8mb4 字符列 |
| 隐藏对象 | `VIEWS`/`TRIGGERS`/`ROUTINES`/`EVENTS` | 两库**全 0** |
| 主键 | `TABLES`/`STATISTICS` | 每张表都有主键；105 张 `PK(id)`；33 张 `id` 为 AUTO_INCREMENT |
| 自增冲突 | `AUTO_INCREMENT` vs `MAX(id)` | 0 例 |
| 外键 | 全库 FK 统计 | 30 条全部落在 `qrtz_*`；**业务表无任何声明式外键** |
| 迁移台账 | `schema_migration` + 按 `sql/rebuild.ps1` 口径复算 SHA-256 | 两库 **52 行（000–051）**，**52/52 checksum 与 `sql/V*.sql` 一致**，无孤儿文件/孤儿台账 |
| 结构指纹 | `information_schema` 的 COL/IDX/TBL 三段 diff | 116 张共有表**零漂移** |
| 自然键 | username / email / slug / seed_key | 0 重复 |
| 档案一致性 | `community_user` ↔ `community_profile` | 两表各 49 行，双向 0 不匹配 |

### 11.2 发现 1：V019 的 DDL/DML 在 dev 从未真实执行（台账 `SUCCESS` 与事实不符）

`sql/V019__drop_mars_demo.sql` 要求 `DROP TABLE coder_banner/student` 并
`DELETE FROM gen_table_column WHERE table_id = 4` / `DELETE FROM gen_table WHERE table_name = 'student'`。
审计实测（改动前）：dev 中 `coder_banner`（1 行）、`student`（6 行）**仍然存在**，`gen_table` 1 行（id=4, student）、
`gen_table_column` 13 行；而 fresh 库这些对象**都不存在**。→ dev 台账里 `V019 = SUCCESS` 是一个
**不成立的执行事实断言**（与 §2 的口径冲突：`SUCCESS` 断言"SQL 被完整执行"，而 DDL 后置条件在 dev 不成立）。

处置（2026-10-12，经用户确认）：在 dev **原样执行 `sql/V019__drop_mars_demo.sql`**（该文件全部语句幂等：
`DELETE … WHERE` 精确谓词 + `DROP TABLE IF EXISTS`）。

执行后核验：`coder_banner`/`student` 已不存在；`gen_table`、`gen_table_column` 均 0 行；
student 菜单残留 0（执行前也是 0）；**`sys_menu` 102 行 / `sys_role_menu` 116 行执行前后不变**（该文件的菜单 DELETE 谓词在 dev 无命中）。
台账行**未改动**——DDL/DML 补齐后，V019 的 `SUCCESS` 才真正成立。

### 11.3 发现 2：7 张 `flow_*` 历史孤儿表

dev 独有的 `flow_definition`(2 行)、`flow_his_task`(0)、`flow_instance`(0)、`flow_node`(6)、`flow_skip`(4)、
`flow_task`(0)、`flow_user`(0)：**不出现在任何 `sql/V*.sql`**（既非创建也非删除），
Java/XML/YAML 与前端全仓 grep 0 引用，pom 无 warm-flow / flowable 依赖 → 判定为历史脚手架残余。

处置（2026-10-12，经用户确认）：dev 中 `DROP` 这 7 张表。删除后 dev 表数 **125 → 116**，与 fresh 相同。
> 与 §6「历史孤儿对象 **不动**」的关系：§6 是 2026-09 账本补偿轮次的约束（那一轮的目标是"零变更"）。
> 本轮目标是 dev 结构与 fresh 对齐，且**对象定义与数据已进备份**（§11.5），可恢复。

### 11.4 发现 3：29 行悬空引用（硬删父行、无级联的残骸）

成因：2026-10-07/10-08 的 fixture 清理直接 `DELETE` 父行；业务表**没有声明式外键**，数据库层无兜底。
审计（改动前）按"父表不存在"判定：

| 关系 | 孤儿行 | 说明 |
|---|---|---|
| `community_session.user_id` | 14 | 5 个已删除用户（`107ef842…`、`590e71c3…`、`dd906581…`、`df41ef60…`、`f5214ccd…`） |
| `community_creation_space.user_id` | 7 | 7 个已删除用户；**这 7 个空间无任何 article/category/series 引用**（空容器） |
| `auth_security_event.user_id` | 3 | 已删除用户 `dd906581…` —— **保留，见下** |
| `moment_revision.moment_id` | 4 | 4 个已删除 moment |
| `review_submission.article_id` / `formal_revision.article_id` / `working_draft.article_id` | 1 / 1 / 1 | 同一篇已删除文章 `ce1556ae-b9fd-4692-9ec0-31d0c99fd8e0` |
| `review_decision.submission_id`（被上一条孤儿 submission 引用） | 1 | 删除 submission 前先删它，避免删出新孤儿 |

处置（2026-10-12，经用户确认）：在**单个事务**内按子→父顺序删除 **29 行**
（`review_decision` 1 → `review_submission` 1 → `formal_revision` 1 → `working_draft` 1 → `moment_revision` 4 →
`community_session` 14 → `community_creation_space` 7），`ROW_COUNT()` 逐条与审计预期一致，`COMMIT`。

**刻意保留**：`auth_security_event.user_id` 3 行。安全审计事件引用已删除账号是**设计上的留痕行为**
（审计日志的生命周期长于账号），删除它会抹掉审计历史。因此本库的"悬空引用"从此**只剩这 3 行**，
且属预期状态、不是缺陷。若哪天需要审计事件随账号级联清理，应先改业务策略再动数据。

（假阳性说明：`sys_menu`/`sys_dept`/`sys_post` 的 `parent_id = 0` 是顶层节点约定；`auth_security_event` 中的
`744f0d0c-…`（xchen@pxczxn.top）用户实际仍在 `community_user`。二者均不计入悬空。）

### 11.5 备份与回滚

| 产物 | 路径 | 说明 |
|---|---|---|
| 全库逻辑备份 | `.tmp-db-fix/xingyu_hub-before-fix-20261012-142749.sql`（2.6 MB） | `mysqldump --single-transaction --skip-lock-tables --no-tablespaces`，含被删 9 张表的 DDL+数据与全部待删行 |
| 行数快照 | `.tmp-db-fix/rows-before.tsv`、`.tmp-db-fix/rows-after.tsv` | 逐表**精确**行数（改动前后），用于证明"只有预期表发生变化" |

回滚：`mysql --host=127.0.0.1 --user=pxczxn xingyu_hub < .tmp-db-fix/xingyu_hub-before-fix-20261012-142749.sql`
（或按需只恢复被删对象/行）。

> ⚠️ 备份位于 `.tmp-db-fix/`，被 `.gitignore` 的 `.tmp-*` 忽略，属**本机临时证据**；若需长期留档，应移出临时目录。
