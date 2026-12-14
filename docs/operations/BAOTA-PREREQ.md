# 宝塔上线前置准备（环境清单）

> 核对基线：仓库 `D:/Coding/project/xingyu-hub`，2026-12-14。
> 依据来自实际配置：`xingyu-server/pom.xml`（Java 21 / Spring Boot 3.2.2）、
> `application-prod.yml`、`ApiPrefixConfig.java`（`/api/v1`）、`WebSocketConfig.java`（`/ws/*`）、
> `xingyu-web/vite.config.ts`、`xingyu-admin/vite.config.ts`（base `/pxczxn-admin/`）、`sql/V000–V076`。
> **本文只描述"服务器该装什么、该怎么配"，不含任何生产口令。**

---

## 0. 一分钟结论

| 结论 | 说明 |
|---|---|
| Web 服务器 | Nginx **1.26.x**（面板可选更高稳定版亦可），唯一对外入口 |
| 数据库 | **MySQL 8.0.x**（补丁 ≥ 8.0.36）或 **8.4 LTS**，5.7 **不可用** |
| 缓存 | **Redis 7.4.12**（7.4 系列最新补丁，2026-10-26 发布），必须有密码 |
| 运行时 | **JDK 21.0.x**（Temurin 21 LTS 任意补丁，21.0.5 以上即可） |
| 进程托管 | 宝塔「网站 → Java 项目」，无需 Tomcat / systemd |
| 构建机 | Node 22.12+（Web）/ Node 24 建议（Admin）；已用 `release/` 产物则服务器不需要 Node |
| 不需要 | PHP、Apache、Tomcat、Docker、MySQL 5.7、Node（若用现成产物） |
| 系统 | Ubuntu 22.04 / Debian 12 / Alma 9 / Rocky 9。**不要 CentOS 7**（EOL，JDK21 与 MySQL8 装起来极痛） |

---

## 1. 软件商店安装清单

| 软件 | 版本（具体补丁） | 为什么是这个版本 | 必需 |
|---|---|---|---|
| Nginx | **1.26.0 ~ 1.26.3**；面板若提供 1.28.x 稳定版可升。最低 1.24.0 | 静态站点 + 反代 + WebSocket；1.26 起 `ssl_protocols`/HTTP2 行为与本配置匹配 | ✅ |
| MySQL | **8.0.x，补丁 ≥ 8.0.36**；或 **8.4.x LTS**。**8.0.24 以下不要用** | 迁移脚本 **37 个文件** 使用 `utf8mb4_0900_ai_ci`（8.0 起才有）；`V047`/`V060` 用递归 CTE / 窗口函数。低补丁版本还有已修的 JSON/CTE 相关 bug | ✅ |
| Redis | **7.4.12**（7.4 系列最新，2026-10-26）。7.2 系列仍收安全补丁但已停止功能更新，可用不做首选 | Sa-Token 会话、验证码、限流强依赖，纯 String/Hash 用法，**不需要任何 Redis 模块**（无需 RediSearch/JSON/Bloom） | ✅ |
| JDK | **21.0.x**（Temurin / OpenJDK 21 LTS，如 21.0.5、21.0.8、21.0.12 均可） | `pom.xml` `java.version=21`；Spring Boot 3.2.2 要求 17+，本项目按 21 编译，**用 17 会 UnsupportedClassVersionError**。补丁号只跟安全修复走，不必追最新 | ✅ |
| Java 项目管理器 | 最新版（随面板升级） | 托管可执行 JAR、开机自启、日志、环境变量注入 | ✅ |
| Node.js | **22.12.0+**（Web 要求）／**24.x LTS**（Admin CI 基线） | **仅当在服务器上构建前端**。用 `release/web`、`release/admin` 现成产物则不必装 | ⚪ 可选 |
| phpMyAdmin | 可选 | 图形化导 SQL（也可用命令行） | ⚪ 可选 |
| PHP / Apache / Tomcat / Docker | — | 后端内置容器，前端是静态文件，装了只是多攻击面 | ❌ 不装 |

### 1.1 Redis 补丁号怎么落到面板上

宝塔「软件商店 → Redis」装完后，在 **设置 → 版本切换** 里能看到面板打包的若干版本（历史上提供过 6.2.7 / 7.0.x / 7.2.x / 7.4.1 等）。按下面两档处理：

| 情况 | 做法 |
|---|---|
| 面板版本列表里有 **7.4.12** | 直接切过去，收工 |
| 面板最高只到 **7.4.1 / 7.4.2** | 两个选择：① 接受它（能跑，但缺 7.4.7 之后的一串安全修复，Redis 只绑回环 + 有密码时风险可控）；② 想上 7.4.12，就用官方 APT/RPM 源装（见下），停掉宝塔那套并改由系统服务托管 |
| 想省事 | 用 7.4.x 任意补丁 + 只绑 `127.0.0.1` + `requirepass` + 安全组封 6379，比纠结补丁号更实际 |

用官方源补到 7.4.12（Ubuntu/Debian，仅当你确实要最新补丁时）：

```bash
# 官方 APT 仓库（Redis 官方维护，提供 7.4.x 最新补丁）
sudo apt install -y lsb-release curl gpg
curl -fsSL https://packages.redis.io/gpg | sudo gpg --dearmor -o /usr/share/keyrings/redis-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/redis-archive-keyring.gpg] https://packages.redis.io/deb $(lsb_release -cs) main" \
  | sudo tee /etc/apt/sources.list.d/redis.list
sudo apt update && sudo apt install -y redis-server
redis-server --version    # 应显示 7.4.12
```

> 装完记得把宝塔那套 Redis 停掉（`/www/server/redis/` 下的），否则两个实例抢 6379。两套都保留时检查 `ps -ef | grep redis-server` 只应有一个进程。

### 1.2 装完怎么验版本

```bash
nginx -v                                   # nginx/1.26.x
mysql --version                            # mysql  Ver 8.0.xx
redis-server --version                     # Redis server v=7.4.12
redis-cli -a '<口令>' INFO server | grep redis_version
java -version                              # openjdk version "21.0.x"
node -v                                    # v22.12.x / v24.x（若装了）
```

> 宝塔「Java 项目管理器」的 JDK 管理支持 1.7 ～ 27 多版本安装，选 **JDK 21** 即可；若列表里没有，用「添加自定义 JDK」指向手动解压的 Temurin 21 目录。

---

## 2. 系统层准备

```bash
# 时区（三处必须一致：系统 / JVM / MySQL）
timedatectl set-timezone Asia/Shanghai
timedatectl status

# 文件句柄（Nginx 反代 + Java 连接数）
ulimit -n 65535   # 需写入 /etc/security/limits.conf 持久化，宝塔面板会读取

# 确认内存与磁盘
free -h && df -h /www
```

| 项 | 建议 |
|---|---|
| 磁盘 `/www` | ≥ 20GB；日志与上传目录务必与发布目录分开 |
| 内存 | 2C4G 起步（JVM 1.5G + MySQL 1G + Redis 256M）。2C2G 会 OOM，不建议 |
| Swap | 4G 以内建议开 1–2G 兜底，但别指望 swap 扛 JVM 堆 |
| 安全组 | **只开 80 / 443**，外加面板端口（限制来源 IP）。7779、3306、6379、8888 一律不对公网开放 |
| 系统防火墙 | 用宝塔「安全」页管理，别和外层安全组规则打架 |

---

## 3. 目录规划（发布目录与数据目录必须分离）

```text
/www/wwwroot/pxczxn.top/                  # Web 站点根 = release/web 的内容
/www/wwwroot/pxczxn.top/pxczxn-admin/     # Admin    = release/admin 的内容（base 前缀固定）
/www/wwwroot/xingyu-server/app.jar        # 后端可执行 JAR
/www/wwwroot/xingyu-server/logs/          # 应用日志（建议挂到 /www/wwwlogs 下）
/www/wwwdata/xingyu/uploads/              # 本地文件存储根（若 sys_file_config 用 local）
/www/wwwlogs/                             # Nginx 日志与备份
```

> `pxczxn-admin/` 这一层目录名不能改：`xingyu-admin/vite.config.ts` 里 `base: '/pxczxn-admin/'` 是硬编码的，改名就是全站白屏。

---

## 4. MySQL 8 准备

```sql
-- 建库：生产库名建议不要叫 xingyu_hub（避免误用 scripts/ci-apply-migrations.sh，
-- 该脚本会硬拒绝 xingyu_hub 且仅用于空库）
CREATE DATABASE xingyu_hub_prod
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- 独立应用账号，只给本机
CREATE USER 'xingyu'@'127.0.0.1' IDENTIFIED BY '<强随机口令>';
GRANT ALL PRIVILEGES ON xingyu_hub_prod.* TO 'xingyu'@'127.0.0.1';
FLUSH PRIVILEGES;
```

宝塔 MySQL 配置（`软件商店 → MySQL → 配置修改`）：

| 参数 | 建议值 | 原因 |
|---|---|---|
| `character-set-server` | `utf8mb4` | 与迁移脚本一致 |
| `collation-server` | `utf8mb4_0900_ai_ci` | 与迁移脚本一致，避免表间 join 报 collation 混用 |
| `max_allowed_packet` | `128M` | 导入 `V0xx` 大 SQL 时默认 64M 可能截断 |
| `default-time-zone` | `+08:00` | 时间字段统一 |
| `innodb_buffer_pool_size` | 内存的 25%～40% | 4G 机器取 1G |
| `sql_mode` | 先保持宝塔默认 | 若启动报 `only_full_group_by` 再单独排查，**不要一开始就清空 sql_mode** |

迁移执行方式（二选一，不要混用）：

1. **手工导入**：按 `V000` → `V076` 顺序（77 个文件）逐个执行。宝塔 phpMyAdmin 单文件导入即可，但注意顺序与 `schema_migration` 台账表同步。
2. **受控 SchemaMigrator**：设置 `XINGYU_SCHEMA_MIGRATION_ENABLED=true` + `XINGYU_SCHEMA_MIGRATION_DIR=<绝对路径>/sql`，启动一次完成迁移后**立刻改回 false**。注意默认目录是进程工作目录的 `../sql`，宝塔 Java 项目的工作目录不一定是 jar 所在目录，务必用绝对路径。

上线前必须先做全量备份（宝塔「计划任务 → 备份数据库」+ 上线前手动执行一次）。

---

## 5. Redis 7.4 准备（最容易出事的一环）

宝塔装的 Redis 默认 **无密码 + 监听 0.0.0.0**，公网可达就是挖矿肉鸡。必须改：

```conf
bind 127.0.0.1
protected-mode yes
requirepass <强随机口令>
maxmemory 512mb
# 会话/验证码不能被淘汰，用 noeviction 而不是默认的 noeviction 之外的 LRU
maxmemory-policy noeviction
# 关掉高危命令（可选但推荐）
rename-command FLUSHALL ""
rename-command FLUSHDB ""
rename-command CONFIG ""
```

| 项 | 说明 |
|---|---|
| `REDIS_DATABASE` | **必须显式指定**（如 `0`），生产配置没有默认值，缺失直接启动失败 |
| DB index | 不要复用开发环境的 6 或测试环境的 7 |
| 持久化 | 建议开 AOF；`dump.rdb` 落在 `/www/server/redis/`，**不要落在项目目录**（仓库根目录那个 `dump.rdb` 是本地误生成的，已 gitignore，不要上传） |

---

## 6. JDK 21 与 Java 项目托管

宝塔：`网站 → Java项目 → Java环境管理 → JDK管理 → 安装 JDK 21`。

添加项目参数：

| 字段 | 值 |
|---|---|
| 项目类型 | SpringBoot（常规 JAR） |
| 项目路径 | `/www/wwwroot/xingyu-server/app.jar` |
| 项目 JDK | JDK 21 |
| 项目端口 | `7779` |
| 启动用户 | `www` |
| 守护进程 / 开机自启 | **开启** |
| 外网映射 | **不开启**（80/443 由 Nginx 统一接管） |

启动参数追加（在面板生成的 `java -jar` 后面）：

```bash
-Xms512m -Xmx1536m -XX:+UseG1GC -Duser.timezone=Asia/Shanghai -Dfile.encoding=UTF-8 --spring.profiles.active=prod
```

> `-Xmx` 按内存给：4G → 1536m；8G → 3g。不要超过物理内存 50%。

### 6.1 环境变量（在面板「环境变量」框里逐行 `KEY=VALUE`）

宝塔面板会把这里的内容 export 给进程，Spring Boot 直接读到。**这是本项目唯一推荐的注入方式**——`release/server/xingyu-hub.env.example` 是 shell 格式，Spring Boot 不会自动加载，别指望 `--spring.config.import` 去读它。

```ini
SPRING_PROFILES_ACTIVE=prod
DB_URL=jdbc:mysql://127.0.0.1:3306/xingyu_hub_prod?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true
DB_USERNAME=xingyu
DB_PASSWORD=<强随机口令>
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=<强随机口令>
REDIS_DATABASE=0
SERVER_ADDRESS=127.0.0.1
XINGYU_COMMUNITY_PUBLIC_BASE_URL=https://pxczxn.top
XINGYU_CORS_ALLOWED_ORIGINS=
XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD=false
```

关键说明：

- `SPRING_PROFILES_ACTIVE=prod` **必须显式写**，缺 profile 会在连库前 fail-fast。
- `DB_URL / DB_USERNAME / DB_PASSWORD / REDIS_DATABASE` **没有默认值**，缺任何一个进程直接拒绝启动——这是设计，不是 bug。
- `SERVER_ADDRESS=127.0.0.1` 意味着面板上「端口」可能显示为未对外监听，**这是预期的**，由 Nginx 反代。
- `XINGYU_CORS_ALLOWED_ORIGINS` 留空：前后端同域部署时不需要跨域，留空或写 `*` 都不会放行，保持空即可。
- `XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD` 必须为 `false`，不要为了"起得来"改成 true。

---

## 7. Nginx 站点配置

建站：`网站 → 添加站点`，域名 `pxczxn.top`，**PHP 版本选「纯静态」**，根目录 `/www/wwwroot/pxczxn.top`。

然后「配置文件」替换为（宝塔自动生成的 `include enable-php-*.conf` 可删）：

```nginx
server {
    listen 80;
    server_name pxczxn.top www.pxczxn.top;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name pxczxn.top www.pxczxn.top;

    ssl_certificate     /www/server/panel/vhost/cert/pxczxn.top/fullchain.pem;
    ssl_certificate_key /www/server/panel/vhost/cert/pxczxn.top/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    root /www/wwwroot/pxczxn.top;
    index index.html;

    # 后端 multipart 上限是 500MB，代理层不能小于它，否则上传直接 413
    client_max_body_size 512m;
    client_body_timeout  300s;

    access_log /www/wwwlogs/pxczxn.top.log;
    error_log  /www/wwwlogs/pxczxn.top.error.log;

    # 构建产物带内容哈希，可长缓存
    location ^~ /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 管理端：base 固定 /pxczxn-admin/，必须保留前缀并做自己的 fallback
    location ^~ /pxczxn-admin/ {
        try_files $uri $uri/ /pxczxn-admin/index.html;
    }

    # 后端 API：proxy_pass 不带 URI，保留 /api/v1 原始路径
    location /api/v1/ {
        proxy_pass http://127.0.0.1:7779;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 10s;
        proxy_send_timeout    300s;
        proxy_read_timeout    300s;
    }

    # WebSocket：/ws/message、/ws/ssh、/ws/community/chat
    location /ws/ {
        proxy_pass http://127.0.0.1:7779;
        proxy_http_version 1.1;
        proxy_set_header Upgrade    $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host       $host;
        proxy_set_header X-Real-IP  $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    # 入口 HTML 不缓存，保证发版立即可见
    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    # SPA history fallback 必须放最后
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

要点：

- `^~ /assets/`、`^~ /pxczxn-admin/` 用 `^~` 是为了阻止它们被最后的 `location /` 吞掉。
- `proxy_pass http://127.0.0.1:7779;` **不要写成 `127.0.0.1:7779/`**，末尾斜杠会截掉 `/api/v1` 前缀，全站 404。
- 写 `127.0.0.1` 而不是 `localhost`：`localhost` 可能解析到 `::1`（IPv6），后端只绑 IPv4 回环时直接 502。
- 宝塔「反向代理」向导默认不转发 `Upgrade`，会话聊天会连不上并每 60s 断开。

SSL：宝塔「SSL → Let's Encrypt」申请后开启「强制 HTTPS」。

---

## 8. 前端产物放置

```bash
# 4 个位置对号入座
release/web/*            → /www/wwwroot/pxczxn.top/
release/admin/*          → /www/wwwroot/pxczxn.top/pxczxn-admin/
release/server/app.jar   → /www/wwwroot/xingyu-server/app.jar
```

- 权限：目录 `755`、文件 `644`、属主 `www:www`。
- **发版不要 `rm -rf` 整个站点根**：只覆盖 `assets/` 与 `index.html`，避免误删上传目录。
- `release/SHA256SUMS.txt` 是发布校验清单，上传后可核对：
  `cd /www/wwwroot/pxczxn.top && sha256sum -c <(grep web/ ../../SHA256SUMS.txt)`（路径按实际调整）。

---

## 9. 文件存储（上线前必须确认，否则上传 500）

后端支持 5 种：`local` / `minio` / `rustfs` / `aliyun-oss` / `tencent-cos`，**具体配置在数据库 `sys_file_config` 表里，由管理端维护**，不在 YAML。

| 场景 | 前置准备 |
|---|---|
| 用 local | `/www/wwwdata/xingyu/uploads` 存在、属主 `www`、磁盘余量足够；该目录**不要放在发布覆盖范围内**；Nginx 需能读取（同域直出时加 `location /uploads/` 指向该目录） |
| 用 OSS/COS/MinIO | Bucket 已创建、Endpoint / AK / SK / 公私读策略已确认；私有读需走签名 URL |
| 通用 | 单文件上限 500MB（`application-prod.yml`），代理层与对象存储的限额都不能更低 |

> 库里没有 `sys_file_config` 记录时，封面上传、头像上传都会在运行时失败，启动阶段不会报错——容易被漏掉。

---

## 10. 上线执行顺序（关键，顺序错了会卡住）

1. 装 Nginx 1.26 / MySQL 8.0.36+ / Redis 7.4.12 / JDK 21，改时区，改 Redis 密码与绑定。
2. 建库 `xingyu_hub_prod` + 独立账号。
3. 导入 `sql/V000` → `V076`，核对 `schema_migration` 台账无 `FAILED`。
4. 上传 JAR、前端产物；配好 Nginx 站点与 SSL。
5. 配好 Java 项目环境变量，**先不启动**。
6. **执行管理员授权**（否则第 7 步必然启动失败）：
   ```bash
   cd /www/wwwroot/xingyu-server
   XINGYU_DEPLOY_SECRET=<部署密钥> \
   XINGYU_BOOTSTRAP_COMMUNITY_ACCOUNT=<已存在的社区账号邮箱> \
   /www/server/java/jdk-21/bin/java -jar app.jar grant-admin --spring.profiles.active=prod
   ```
   该命令会封存 `sys_user` 中仍匹配默认弱口令（`admin123`/`123456`/`admin`）的历史档案，然后授予该社区账号 `admin` 角色。
   `XINGYU_DEPLOY_SECRET` 首次会以哈希写入 `system_parameter`，**必须长期保管**，后续所有 bootstrap 命令都用同一个值。
7. 启动 Java 项目，看日志 tail，等 `Started XingyuStarterApplication`。
8. 验证：`curl -s https://pxczxn.top/api/v1/health` → `status=UP`。
9. 走一遍登录 → 上传 → 聊天 WS → 管理端登录（含加密握手）。

> 第 6 步是硬门槛：`DefaultAdminPasswordGuard` 在 prod 启动时会扫描 `sys_user`，命中默认口令就 **fail-fast 终止启动**。不要用 `XINGYU_ALLOW_DEFAULT_ADMIN_PASSWORD=true` 绕过，那等于把弱口令账号留在生产。

---

## 11. 本项目专属的 10 个坑

| # | 现象 | 根因 | 处置 |
|---|---|---|---|
| 1 | 上传图片 413 | 宝塔默认 `client_max_body_size 50m`，后端允许 500MB | 调到 `512m` |
| 2 | 迁移报 `Unknown collation: utf8mb4_0900_ai_ci` | 装了 MySQL 5.7 | 必须 8.0+ |
| 3 | 服务器 CPU 100%、有陌生进程 | Redis 无密码且 `bind 0.0.0.0` | 设密码 + 绑回环 + 安全组封 6379 |
| 4 | 访问 `/pxczxn-admin/` 白屏、控制台 404 | 产物没放进 `pxczxn-admin/` 子目录 | 按第 8 节放置 |
| 5 | 刷新 `/galaxies/xxx/workbench` 返回 404 | 缺 SPA fallback | 第 7 节 `try_files` |
| 6 | 聊天连不上 / 60s 断开 | 反代没转发 `Upgrade`、`proxy_read_timeout` 太短 | 第 7 节 `/ws/` 段 |
| 7 | 接口全 502 | `proxy_pass` 末尾多了 `/`，或后端崩了 | 去掉斜杠；`tail` 应用日志 |
| 8 | 启动日志 `Could not resolve placeholder 'DB_URL'` | 环境变量没注入 / 写在 `.env` 文件里没被读取 | 用面板「环境变量」，别用 `.env` |
| 9 | 启动被 `DefaultAdminPasswordGuard` 拦住 | 未先执行 `grant-admin` | 按第 10 节第 6 步 |
| 10 | 页面时间差 8 小时 | 系统 / JVM / MySQL 时区不一致 | 三处统一 `Asia/Shanghai` |

---

## 12. 上线前勾选表

- [ ] Nginx 1.26.x / MySQL 8.0.36+（或 8.4）/ Redis 7.4.12 / JDK 21.0.x 已装，PHP 与 Tomcat 未装
- [ ] `nginx -v`、`mysql --version`、`redis-server --version`、`java -version` 四个输出已核对
- [ ] 系统时区 `Asia/Shanghai`，JVM 带 `-Duser.timezone`，MySQL `default-time-zone=+08:00`
- [ ] Redis 有密码、绑 `127.0.0.1`、安全组未开 6379
- [ ] 安全组只开 80/443（+ 面板端口限 IP）；7779/3306 未暴露
- [ ] 生产库 `utf8mb4_0900_ai_ci`，迁移至 `V076`，台账无 FAILED
- [ ] 上线前数据库全量备份已做且验证可恢复
- [ ] Java 项目环境变量齐全，`SPRING_PROFILES_ACTIVE=prod`
- [ ] 已执行 `grant-admin`，`XINGYU_DEPLOY_SECRET` 已归档
- [ ] Nginx 含 `client_max_body_size 512m`、`/api/v1/`、`/ws/` Upgrade、两级 SPA fallback
- [ ] SSL 证书生效，HTTP 已强制跳转 HTTPS
- [ ] `sys_file_config` 已配置且真实上传/回显通过
- [ ] `/api/v1/health` 返回 `UP`；登录、上传、WS、管理端握手实测通过
- [ ] 日志滚动（大小/天数）与进程守护已开
