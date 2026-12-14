# 架构与核心业务链路

> 核对基线：`pxczxn` 分支，2026-12-11。本文描述源码中可追踪的架构与业务实现；链路抽样不等于端到端验收，事务语义也不以注解存在作为实测结论。

## 1. 架构定位

**星语当前采用前后端分离的模块化单体架构，不是微服务集群。**

- React 用户端、Vue 管理端和 uni-app 移动端是独立前端工程。
- Spring Boot 服务端由多个 Maven 模块组成，但由 `xingyu-starter` 组装为一个应用进程。
- MySQL 承载主要业务数据；Redis 提供缓存及会话相关能力。
- WebSocket 承担实时消息/聊天连接；数据库可靠事件机制承接部分异步派生工作。
- Quartz 定时任务与可靠事件消费者是两种不同的后台执行机制。

核心架构约束：

1. 社区用户身份与管理端平台账号身份分开处理。
2. 文章编辑草稿、审核冻结版本和当前发布版本不是同一份数据。
3. 内容可见性由发布状态、生命周期、治理状态和访问策略共同决定，不能只看单一 `article.status` 字段。
4. 搜索索引等派生数据需要与业务聚合状态保持一致；事件机制是异步处理与恢复手段，不应被误认为所有查询的唯一事实来源。

## 2. 系统组成与请求路径

```text
React Web ───────┐
                 ├── HTTP API ──> Spring Boot Starter
Vue Admin ───────┘                    │
                                      ├── Admin API
                                      ├── Community API
                                      ├── Core domain services
                                      ├── Infra adapters
                                      ├── MySQL
                                      ├── Redis
                                      ├── WebSocket
                                      ├── Quartz jobs
                                      └── Reliable event consumer

uni-app ───────────── HTTP / WebSocket ──┘
```

开发环境下 Web Vite 将 `/api/v1` 和 `/ws` 代理到本地服务端；Admin Vite 将 `/api`、`/druid` 和 `/ws` 代理到本地服务端。代理规则来自各自 Vite 配置，不代表生产反向代理配置。

## 3. 服务端模块边界

| 模块 | 主要职责 | 阅读边界 |
|---|---|---|
| `common` | 公共模型、响应、异常、访问策略和通用契约 | 避免把具体业务用例塞入公共模块 |
| `infra` | 数据库、Redis、OSS、WebSocket、短信、推送、支付、微信、社交、加密、邮件等适配 | 模块名称不保证依赖严格单向；检查实际 POM |
| `core/system` | 管理端账号、角色、菜单、系统配置等系统能力 | 不等同于社区用户与社区会话 |
| `core/community` | 社区账号、内容、阅读、社交、聊天、治理等业务领域 | 关键行为需追踪 Service、Mapper、状态条件 |
| `core/auth` | 认证相关业务能力 | 与 API 安全配置及两类身份体系一起阅读 |
| `core/file`、`core/gen` | 文件与代码生成领域能力 | 与 infra 的文件/存储适配区分 |
| `core/platform` | 可靠事件等共享平台能力 | 不等同于 Quartz 任务 |
| `api` | 管理端与社区端 HTTP Controller | API 前缀、认证上下文、响应策略存在差异 |
| `job` | Quartz 定时任务 | 任务执行身份、权限和并发策略需单独核实 |
| `starter` | 启动类、配置组装、组件扫描和可执行 JAR | 最终部署单元是应用，不是每个 Maven 模块 |

**分层不是完全理想化的单向依赖结构。** 当前部分 infra 模块存在对 core/system 的 Maven 依赖，例如 pay、push、sms、social、wechat 等。该事实说明存在反向耦合，但不能仅据此断言一定存在循环依赖。

## 4. 文章创作、审核、发布与阅读链路

以下链路根据当前源码中可定位的页面、Controller、Service 和 Mapper 进行追踪，属于源码级分析，不是本轮重新执行的 HTTP 验收。

### 4.1 创作与草稿保存

```text
React EditorPage
  → CommunityArticleController
  → ArticleService
  → Article / WorkingDraft
```

- 用户端入口：[EditorPage.tsx](../../xingyu-web/src/features/studio/pages/EditorPage.tsx)。
- 社区 API：[CommunityArticleController.java](../../xingyu-server/xingyu-api/xingyu-community-api/src/main/java/top/pxczxn/xingyu/web/controller/CommunityArticleController.java)。
- 领域服务：[ArticleService.java](../../xingyu-server/xingyu-core/xingyu-community/src/main/java/top/pxczxn/xingyu/community/service/ArticleService.java)。

新建文章时，业务记录与工作草稿分开保存。草稿保存会校验当前用户是否为文章所有者，或是否具有该文章的协作编辑访问记录，并使用文章 ID 与 `lock_version` 作为条件更新依据；更新行数为 0 时按并发冲突处理。更新语义按请求提供的字段执行，显式 null 与字段缺省需要区分。

### 4.2 送审与版本冻结

```text
WorkingDraft
  → ReviewService
  → FormalRevision + ReviewSubmission(PENDING)
  → Article(IN_REVIEW)
```

送审时从工作草稿形成正式审核版本，并创建待处理审核记录。审核对象因此不应被理解为实时读取的编辑草稿；审核期间用户继续编辑与审核版本之间存在数据边界。

### 4.3 审核裁决

管理端审核页面通过 Admin API 调用审核服务。裁决更新带有待审核状态条件，避免同一审核记录被重复成功裁决。批准后由发布服务接续处理，而不是由管理页面直接修改公开文章内容。

### 4.4 发布与公开阅读

```text
Review approved
  → PublicationService
  → PublishedRevision pointer
  → ArticleAccessService / AccessPolicy
  → public reading
```

发布服务更新当前发布版本指针；公开阅读读取指针指向的正式版本，而不是直接读取 WorkingDraft。访问策略还需结合文章生命周期、治理状态和访问规则。

当前源码将 `ArticleAccessService` / `AccessPolicy` 作为公开读取判权的统一入口。系列阅读进度等读取路径也复用该判定。搜索索引构建仍有独立的公开性筛选逻辑，因此排查“详情不可读但搜索仍出现”一类问题时，不能只检查详情读取服务，还需检查索引刷新与查询条件。

### 4.5 定时送审与异步索引

- 定时发布任务位于社区领域任务代码中，到期后调用草稿送审流程；**定时到期不等于跳过审核直接公开发布**。
- 可靠事件由业务侧发布，经平台模块的 Publisher/Consumer 分发给 Handler。
- 搜索索引 Handler 按最新业务聚合状态重建索引文档，不应简单理解为把事件内容无条件增量累加。
- Quartz 任务与可靠事件消费者分别承担定时业务调度和事件驱动派生处理，二者不可混为同一套机制。

## 5. 身份、API 与管理端加密边界

### 5.1 API 前缀

服务端通过 API 前缀配置区分管理端和社区端路由。当前源码中管理端 API 使用 `/api/v1/admin`，社区 API 使用 `/api/v1`。开发代理配置与 API 前缀应一起核对。

### 5.2 身份体系

社区用户与管理端平台账号分属不同业务语义。排查登录态、权限、用户 ID 或会话问题时，不能仅凭字段名称相似就把两套身份当作同一主体；应沿各自 Controller、拦截器、Token/Session 解析和 Service 授权路径追踪。

### 5.3 管理端 XYC1 响应加密

管理端请求运行时会初始化加密配置与会话。服务端配置启用时，响应 Advice 对符合条件的管理端响应数据进行 XYC1 信封封装；社区 Controller 被明确排除。缺少会话头时，当前实现存在跳过加密的分支。

请求体解密尚未实现。因此“管理端响应加密”不等于所有 API 的双向加密，也不能据此推断请求体机密性、防重放、前向安全等性质已完整实现。启用状态、密钥协商和异常分支应结合 [INTEGRATIONS.md](./INTEGRATIONS.md) 及具体配置阅读。

## 6. 关键设计模式与一致性边界

### 已在源码中使用的模式

- **乐观并发控制**：通过版本号和条件 UPDATE 保护草稿并发写入。
- **不可变正式版本 + 发布指针**：将编辑态与公开态隔离。
- **数据库可靠事件/outbox**：把部分异步派生工作从主业务请求中分离。
- **状态条件更新**：审核裁决、任务认领等操作通过状态条件限制重复执行。
- **前端 Provider / Store**：React Provider 组合会话、聊天和通知；Admin 使用 Pinia 管理客户端状态。

### 不能仅凭源码注解得出的结论

Service 与 Publisher 上存在事务注解，并不足以证明业务写入和事件写入在实际运行中必然原子提交。仍需结合 Spring 代理调用路径、事务管理器、数据源、提交/回滚实验和隔离级别验证。

同样，`@DisallowConcurrentExecution` 等 Quartz 注解的并发语义应结合 JobKey 与部署方式理解；没有集群实测，不能据此宣称多实例全局互斥。

## 7. 已知架构约束与风险记录

以下是源码/历史修复记录中已经明确的约束，不应误写成尚未修复的旧问题：

1. **可靠事件租约恢复**：历史上 PROCESSING 事件可能因消费者异常退出而滞留。V053 引入租约恢复相关索引与处理逻辑；当前 Mapper 在 poll 时回收过期租约，并通过 lease 条件避免失去租约的 worker 覆盖后续结果。具体重试次数、退避和隔离规则以当前 Mapper 实现为准。
2. **事件处理不是 exactly-once**：Handler 的外部副作用与事件最终 SUCCESS 标记并非一个可证明的整体事务。失败重试可能再次执行此前已完成的 Handler；Handler 应具备幂等性或可重复执行设计。
3. **搜索索引是派生数据**：搜索查询结果依赖索引刷新和筛选逻辑。业务状态收紧时需要关注同步刷新路径，可靠事件主要提供异步处理/恢复能力，不能把索引视为文章主数据。
4. **模块依赖并非严格单向**：部分 infra 模块依赖 core/system，后续重构应先核对依赖图和真实调用关系，不宜只按目录名机械搬动代码。
5. **事务与多实例语义仍需实测**：事务原子性、Quartz 集群锁、消费者副作用重复执行等性质，不能只靠代码注解或单机测试推断。

## 8. 证据入口

- [服务端聚合 POM](../../xingyu-server/pom.xml)
- [Starter POM](../../xingyu-server/xingyu-starter/pom.xml)
- [Spring Boot 启动类](../../xingyu-server/xingyu-starter/src/main/java/top/pxczxn/xingyu/XingyuHubApplication.java)
- [Web 应用入口](../../xingyu-web/src/main.tsx)、[Web App](../../xingyu-web/src/app/App.tsx)、[Web Providers](../../xingyu-web/src/app/providers/AppProviders.tsx)
- [Admin 应用入口](../../xingyu-admin/src/main.ts)、[Admin Router](../../xingyu-admin/src/router/index.ts)
- [uni-app 入口](../../xingyu-uniapp/main.js)、[uni-app 页面表](../../xingyu-uniapp/pages.json)
- [ArticleService](../../xingyu-server/xingyu-core/xingyu-community/src/main/java/top/pxczxn/xingyu/community/service/ArticleService.java)
- [ReviewService](../../xingyu-server/xingyu-core/xingyu-community/src/main/java/top/pxczxn/xingyu/community/service/ReviewService.java)
- [PublicationService](../../xingyu-server/xingyu-core/xingyu-community/src/main/java/top/pxczxn/xingyu/community/service/PublicationService.java)
- [ArticleAccessService](../../xingyu-server/xingyu-core/xingyu-community/src/main/java/top/pxczxn/xingyu/community/service/ArticleAccessService.java)
- [ReliableEventConsumer](../../xingyu-server/xingyu-core/xingyu-platform/src/main/java/top/pxczxn/xingyu/core/event/ReliableEventConsumer.java)
- [SQL migration README](../../sql/README.md)

本轮未运行服务端、事务实验、并发实验或端到端发布流程；文中“当前实现”指源码核对结论，不代表生产环境实时状态。
