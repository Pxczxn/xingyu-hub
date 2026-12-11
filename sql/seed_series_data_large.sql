-- 大规模系列测试数据种子文件
-- 包含 20 个系列，每个系列 10-15 章
SET NAMES utf8mb4;

-- ============================================
-- 1. 创建测试用户（扩展到 10 位作者）
-- ============================================
-- 密码统一为: Test123456! (BCrypt hash)
INSERT INTO `community_user` (`id`, `email`, `password_hash`, `email_verified_at`, `status`, `terms_version`, `created_at`) VALUES
('author-001', 'java.master@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-002', 'frontend.guru@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-003', 'python.expert@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-004', 'devops.engineer@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-005', 'database.admin@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-006', 'architect@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-007', 'mobile.dev@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-008', 'ai.researcher@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-009', 'security.expert@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('author-010', 'fullstack.dev@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW());

-- ============================================
-- 2. 创建用户资料
-- ============================================
INSERT INTO `community_profile` (`id`, `user_id`, `username`, `display_name`, `visibility`, `created_at`) VALUES
('profile-001', 'author-001', 'javamaster', 'Java 架构师老王', 'PUBLIC', NOW()),
('profile-002', 'author-002', 'frontendguru', '前端大神小李', 'PUBLIC', NOW()),
('profile-003', 'author-003', 'pythonexpert', 'Python 专家张三', 'PUBLIC', NOW()),
('profile-004', 'author-004', 'devopspro', 'DevOps 工程师赵四', 'PUBLIC', NOW()),
('profile-005', 'author-005', 'dbamaster', '数据库管理员陈五', 'PUBLIC', NOW()),
('profile-006', 'author-006', 'archmaster', '系统架构师刘六', 'PUBLIC', NOW()),
('profile-007', 'author-007', 'mobiledev', '移动开发者孙七', 'PUBLIC', NOW()),
('profile-008', 'author-008', 'airesearcher', 'AI 研究员周八', 'PUBLIC', NOW()),
('profile-009', 'author-009', 'securitypro', '安全专家吴九', 'PUBLIC', NOW()),
('profile-010', 'author-010', 'fullstackdev', '全栈开发者郑十', 'PUBLIC', NOW());

-- ============================================
-- 3. 创建创作空间
-- ============================================
INSERT INTO `community_creation_space` (`id`, `user_id`, `slug`, `created_at`) VALUES
('space-001', 'author-001', 'java-master-space', NOW()),
('space-002', 'author-002', 'frontend-guru-space', NOW()),
('space-003', 'author-003', 'python-expert-space', NOW()),
('space-004', 'author-004', 'devops-pro-space', NOW()),
('space-005', 'author-005', 'dba-master-space', NOW()),
('space-006', 'author-006', 'arch-master-space', NOW()),
('space-007', 'author-007', 'mobile-dev-space', NOW()),
('space-008', 'author-008', 'ai-researcher-space', NOW()),
('space-009', 'author-009', 'security-pro-space', NOW()),
('space-010', 'author-010', 'fullstack-dev-space', NOW());

-- ============================================
-- 4. 创建 20 个系列
-- ============================================
INSERT INTO `series` (`id`, `owner_id`, `space_id`, `title`, `slug`, `description`, `status`, `lock_version`, `created_at`, `updated_at`) VALUES
-- Author 1: Java 架构师 (2个系列)
('series-001', 'author-001', 'space-001', 'Java 并发编程实战', 'java-concurrency', '深入理解 Java 并发编程，掌握多线程、锁机制、并发工具类等核心技术，打造高性能并发应用。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 90 DAY), NOW()),
('series-002', 'author-001', 'space-001', 'JVM 性能调优指南', 'jvm-tuning', '全面解析 JVM 内存模型、垃圾回收、性能监控与调优，助你成为 JVM 调优专家。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 85 DAY), NOW()),

-- Author 2: 前端大神 (2个系列)
('series-003', 'author-002', 'space-002', 'Vue 3 + TypeScript 完全指南', 'vue3-typescript', '使用 Vue 3 Composition API 和 TypeScript 构建现代化前端应用，涵盖组件设计、状态管理、性能优化。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 80 DAY), NOW()),
('series-004', 'author-002', 'space-002', '前端工程化最佳实践', 'frontend-engineering', '从构建工具到 CI/CD，从代码规范到测试策略，打造专业的前端工程化体系。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 75 DAY), NOW()),

-- Author 3: Python 专家 (2个系列)
('series-005', 'author-003', 'space-003', 'Python 数据分析实战', 'python-data-analysis', '使用 Pandas、NumPy、Matplotlib 进行数据处理和可视化，从入门到精通数据分析。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 70 DAY), NOW()),
('series-006', 'author-003', 'space-003', 'Django REST Framework 开发指南', 'django-rest', '使用 Django REST Framework 构建企业级 RESTful API，包含认证、权限、序列化等核心功能。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 65 DAY), NOW()),

-- Author 4: DevOps 工程师 (2个系列)
('series-007', 'author-004', 'space-004', 'Docker 容器化实践', 'docker-practice', '从 Docker 基础到容器编排，掌握容器技术在微服务架构中的应用。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 60 DAY), NOW()),
('series-008', 'author-004', 'space-004', 'Kubernetes 生产实战', 'k8s-production', 'K8s 集群搭建、应用部署、服务治理、故障排查，打造企业级容器云平台。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 55 DAY), NOW()),

-- Author 5: 数据库管理员 (2个系列)
('series-009', 'author-005', 'space-005', 'MySQL 高性能优化', 'mysql-optimization', 'MySQL 索引优化、查询优化、架构设计，提升数据库性能的实战技巧。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 50 DAY), NOW()),
('series-010', 'author-005', 'space-005', 'Redis 实战手册', 'redis-handbook', 'Redis 数据结构、持久化、集群、缓存设计模式，构建高可用缓存系统。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 45 DAY), NOW()),

-- Author 6: 系统架构师 (2个系列)
('series-011', 'author-006', 'space-006', '微服务架构设计与实践', 'microservices-design', '微服务拆分、服务治理、分布式事务、API 网关，构建可扩展的微服务架构。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 40 DAY), NOW()),
('series-012', 'author-006', 'space-006', '分布式系统原理', 'distributed-systems', 'CAP 理论、一致性算法、分布式锁、消息队列，深入理解分布式系统核心概念。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 35 DAY), NOW()),

-- Author 7: 移动开发者 (2个系列)
('series-013', 'author-007', 'space-007', 'Flutter 跨平台开发', 'flutter-dev', '使用 Flutter 构建 iOS 和 Android 应用，掌握 Dart 语言和 Flutter 框架。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 30 DAY), NOW()),
('series-014', 'author-007', 'space-007', 'Android Jetpack 实战', 'android-jetpack', 'ViewModel、LiveData、Room、Navigation，使用 Jetpack 组件开发现代化 Android 应用。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 25 DAY), NOW()),

-- Author 8: AI 研究员 (2个系列)
('series-015', 'author-008', 'space-008', '深度学习入门到实战', 'deep-learning', 'PyTorch/TensorFlow 框架，神经网络、CNN、RNN，从零开始学习深度学习。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 20 DAY), NOW()),
('series-016', 'author-008', 'space-008', '大语言模型应用开发', 'llm-development', 'ChatGPT API、Prompt Engineering、RAG 技术，构建智能对话应用。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 15 DAY), NOW()),

-- Author 9: 安全专家 (2个系列)
('series-017', 'author-009', 'space-009', 'Web 安全攻防实战', 'web-security', 'XSS、CSRF、SQL 注入、文件上传漏洞，全面掌握 Web 安全攻防技术。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 10 DAY), NOW()),
('series-018', 'author-009', 'space-009', '网络安全渗透测试', 'penetration-testing', '信息收集、漏洞扫描、渗透利用、权限提升，成为专业的渗透测试工程师。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 5 DAY), NOW()),

-- Author 10: 全栈开发者 (2个系列)
('series-019', 'author-010', 'space-010', 'Next.js 全栈开发', 'nextjs-fullstack', '使用 Next.js 14 构建全栈应用，SSR、API Routes、数据库集成一站式解决。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 3 DAY), NOW()),
('series-020', 'author-010', 'space-010', 'GraphQL API 设计', 'graphql-api', 'Apollo Server、Schema 设计、查询优化、实时订阅，打造高效的 GraphQL API。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 1 DAY), NOW());

-- ============================================
-- 5. 批量创建文章（240 篇，每个系列 12 篇）
-- ============================================
