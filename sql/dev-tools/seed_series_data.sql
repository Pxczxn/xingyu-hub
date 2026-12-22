-- 系列测试数据种子文件
-- 包含用户、创作空间、文章和系列的完整测试数据
SET NAMES utf8mb4;

-- ============================================
-- 1. 创建测试用户
-- ============================================
-- 密码统一为: Test123456! (BCrypt hash)
INSERT INTO `community_user` (`id`, `email`, `password_hash`, `email_verified_at`, `status`, `terms_version`, `created_at`) VALUES
('test-user-001', 'author1@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('test-user-002', 'author2@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW()),
('test-user-003', 'author3@xingyu.test', '$2a$10$rB8K5qB7yN1X8QH9h3KjF.v7W8G2YZ1nX9qL3mP4oR5tS6uT7vU8w', NOW(), 'ACTIVE', 'v1.0', NOW());

-- ============================================
-- 2. 创建用户资料
-- ============================================
INSERT INTO `community_profile` (`id`, `user_id`, `username`, `display_name`, `visibility`, `created_at`) VALUES
('profile-001', 'test-user-001', 'techwriter', '技术作家小王', 'PUBLIC', NOW()),
('profile-002', 'test-user-002', 'codeguru', '代码大师李华', 'PUBLIC', NOW()),
('profile-003', 'test-user-003', 'designmaster', '设计高手张三', 'PUBLIC', NOW());

-- ============================================
-- 3. 创建创作空间
-- ============================================
INSERT INTO `community_creation_space` (`id`, `user_id`, `slug`, `created_at`) VALUES
('space-001', 'test-user-001', 'techwriter-space', NOW()),
('space-002', 'test-user-002', 'codeguru-space', NOW()),
('space-003', 'test-user-003', 'designmaster-space', NOW());

-- ============================================
-- 4. 创建文章（用于系列章节）
-- ============================================

-- 技术作家的 Java 系列文章
INSERT INTO `article` (`id`, `space_id`, `owner_id`, `category_id`, `status`, `created_at`, `updated_at`) VALUES
('article-java-001', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 30 DAY), DATE_SUB(NOW(), INTERVAL 30 DAY)),
('article-java-002', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 25 DAY), DATE_SUB(NOW(), INTERVAL 25 DAY)),
('article-java-003', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 20 DAY), DATE_SUB(NOW(), INTERVAL 20 DAY)),
('article-java-004', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_SUB(NOW(), INTERVAL 15 DAY)),
('article-java-005', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY));

-- 技术作家的 Spring Boot 系列文章
INSERT INTO `article` (`id`, `space_id`, `owner_id`, `category_id`, `status`, `created_at`, `updated_at`) VALUES
('article-spring-001', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 28 DAY), DATE_SUB(NOW(), INTERVAL 28 DAY)),
('article-spring-002', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_SUB(NOW(), INTERVAL 21 DAY)),
('article-spring-003', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
('article-spring-004', 'space-001', 'test-user-001', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY));

-- 代码大师的 React 系列文章
INSERT INTO `article` (`id`, `space_id`, `owner_id`, `category_id`, `status`, `created_at`, `updated_at`) VALUES
('article-react-001', 'space-002', 'test-user-002', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 26 DAY), DATE_SUB(NOW(), INTERVAL 26 DAY)),
('article-react-002', 'space-002', 'test-user-002', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 19 DAY), DATE_SUB(NOW(), INTERVAL 19 DAY)),
('article-react-003', 'space-002', 'test-user-002', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
('article-react-004', 'space-002', 'test-user-002', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY));

-- 设计高手的 UI/UX 系列文章
INSERT INTO `article` (`id`, `space_id`, `owner_id`, `category_id`, `status`, `created_at`, `updated_at`) VALUES
('article-design-001', 'space-003', 'test-user-003', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_SUB(NOW(), INTERVAL 24 DAY)),
('article-design-002', 'space-003', 'test-user-003', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 18 DAY), DATE_SUB(NOW(), INTERVAL 18 DAY)),
('article-design-003', 'space-003', 'test-user-003', NULL, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY));

-- ============================================
-- 5. 创建文章草稿和正式版本
-- ============================================

-- Java 系列文章的草稿和版本
INSERT INTO `working_draft` (`id`, `article_id`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `lock_version`, `created_at`, `updated_at`) VALUES
('draft-java-001', 'article-java-001', 'Java 基础：环境搭建与 Hello World', '从零开始学习 Java 开发环境的搭建，编写第一个 Java 程序', 'MARKDOWN', '# Java 基础：环境搭建与 Hello World\n\n本文介绍如何搭建 Java 开发环境...', 'java-basics-setup', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 30 DAY), DATE_SUB(NOW(), INTERVAL 30 DAY)),
('draft-java-002', 'article-java-002', 'Java 基础：数据类型与变量', '深入理解 Java 的基本数据类型和变量声明', 'MARKDOWN', '# Java 基础：数据类型与变量\n\nJava 是强类型语言...', 'java-basics-datatypes', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 25 DAY), DATE_SUB(NOW(), INTERVAL 25 DAY)),
('draft-java-003', 'article-java-003', 'Java 基础：流程控制语句', '掌握 if、switch、for、while 等流程控制', 'MARKDOWN', '# Java 基础：流程控制语句\n\n流程控制是编程的基础...', 'java-basics-control-flow', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 20 DAY), DATE_SUB(NOW(), INTERVAL 20 DAY)),
('draft-java-004', 'article-java-004', 'Java 基础：面向对象编程', '类、对象、继承、多态等 OOP 核心概念', 'MARKDOWN', '# Java 基础：面向对象编程\n\nJava 是面向对象语言...', 'java-basics-oop', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_SUB(NOW(), INTERVAL 15 DAY)),
('draft-java-005', 'article-java-005', 'Java 基础：异常处理与调试', '学会使用 try-catch 和调试技巧', 'MARKDOWN', '# Java 基础：异常处理与调试\n\n异常处理是健壮代码的关键...', 'java-basics-exceptions', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY));

-- Spring Boot 系列文章的草稿
INSERT INTO `working_draft` (`id`, `article_id`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `lock_version`, `created_at`, `updated_at`) VALUES
('draft-spring-001', 'article-spring-001', 'Spring Boot 入门：快速搭建第一个应用', '使用 Spring Initializr 快速创建项目', 'MARKDOWN', '# Spring Boot 入门\n\n快速搭建你的第一个 Spring Boot 应用...', 'spring-boot-quickstart', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 28 DAY), DATE_SUB(NOW(), INTERVAL 28 DAY)),
('draft-spring-002', 'article-spring-002', 'Spring Boot 核心：依赖注入与 Bean 管理', '理解 IoC 容器和依赖注入原理', 'MARKDOWN', '# 依赖注入与 Bean 管理\n\nSpring 的核心是 IoC 容器...', 'spring-boot-di-beans', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_SUB(NOW(), INTERVAL 21 DAY)),
('draft-spring-003', 'article-spring-003', 'Spring Boot 实战：构建 RESTful API', '使用 @RestController 构建现代化 API', 'MARKDOWN', '# 构建 RESTful API\n\n本文教你如何设计 RESTful 接口...', 'spring-boot-rest-api', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
('draft-spring-004', 'article-spring-004', 'Spring Boot 进阶：数据库集成与 JPA', '使用 Spring Data JPA 操作数据库', 'MARKDOWN', '# 数据库集成与 JPA\n\nSpring Data JPA 简化数据访问...', 'spring-boot-jpa', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY));

-- React 系列文章的草稿
INSERT INTO `working_draft` (`id`, `article_id`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `lock_version`, `created_at`, `updated_at`) VALUES
('draft-react-001', 'article-react-001', 'React 入门：组件与 JSX', '理解 React 的核心概念：组件化思想', 'MARKDOWN', '# React 入门：组件与 JSX\n\nReact 是现代前端框架...', 'react-components-jsx', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 26 DAY), DATE_SUB(NOW(), INTERVAL 26 DAY)),
('draft-react-002', 'article-react-002', 'React Hooks：useState 和 useEffect', '掌握 React Hooks 的基本使用', 'MARKDOWN', '# React Hooks\n\nHooks 改变了 React 开发方式...', 'react-hooks-basics', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 19 DAY), DATE_SUB(NOW(), INTERVAL 19 DAY)),
('draft-react-003', 'article-react-003', 'React 状态管理：Context 与 Reducer', '理解 React 的状态管理方案', 'MARKDOWN', '# 状态管理\n\n复杂应用需要合理的状态管理...', 'react-state-management', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
('draft-react-004', 'article-react-004', 'React 性能优化：memo 与 useMemo', '优化 React 应用的渲染性能', 'MARKDOWN', '# React 性能优化\n\n性能优化是高质量应用的关键...', 'react-performance', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY));

-- UI/UX 系列文章的草稿
INSERT INTO `working_draft` (`id`, `article_id`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `lock_version`, `created_at`, `updated_at`) VALUES
('draft-design-001', 'article-design-001', 'UI 设计基础：色彩理论与配色方案', '掌握色彩搭配的基本原则', 'MARKDOWN', '# 色彩理论与配色\n\n色彩是 UI 设计的灵魂...', 'ui-color-theory', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_SUB(NOW(), INTERVAL 24 DAY)),
('draft-design-002', 'article-design-002', 'UI 设计进阶：排版与视觉层次', '创建清晰的信息层级结构', 'MARKDOWN', '# 排版与视觉层次\n\n好的排版让信息一目了然...', 'ui-typography-hierarchy', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 18 DAY), DATE_SUB(NOW(), INTERVAL 18 DAY)),
('draft-design-003', 'article-design-003', 'UX 设计思维：用户研究与原型设计', '以用户为中心的设计方法', 'MARKDOWN', '# 用户研究与原型\n\n理解用户需求是设计的起点...', 'ux-research-prototyping', 'PUBLIC', 1, DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY));

-- 创建正式版本（简化处理，仅创建版本 1）
INSERT INTO `formal_revision` (`id`, `article_id`, `revision_number`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `source_draft_lock_version`, `frozen_at`, `created_at`)
SELECT 
    CONCAT('revision-', SUBSTRING(`id`, 7)) as id,
    `article_id`,
    1 as revision_number,
    `title`,
    `summary`,
    `body_mode`,
    `body`,
    `slug`,
    `visibility`,
    `lock_version` as source_draft_lock_version,
    `created_at` as frozen_at,
    `created_at`
FROM `working_draft`
WHERE `article_id` LIKE 'article-%';

-- 创建已发布版本指针
INSERT INTO `published_revision` (`id`, `article_id`, `formal_revision_id`, `published_at`, `publication_event_id`)
SELECT 
    CONCAT('published-', SUBSTRING(`article_id`, 9)) as id,
    `article_id`,
    `id` as formal_revision_id,
    `created_at` as published_at,
    CONCAT('publish-event-', SUBSTRING(`article_id`, 9)) as publication_event_id
FROM `formal_revision`
WHERE `article_id` LIKE 'article-%';

-- ============================================
-- 6. 创建系列
-- ============================================
INSERT INTO `series` (`id`, `owner_id`, `space_id`, `title`, `slug`, `description`, `status`, `lock_version`, `created_at`, `updated_at`) VALUES
('series-java-basics', 'test-user-001', 'space-001', 'Java 编程基础系列', 'java-basics', '从零开始学习 Java 编程，涵盖环境搭建、语法基础、面向对象等核心知识点，适合初学者系统学习。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 30 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY)),
('series-spring-boot', 'test-user-001', 'space-001', 'Spring Boot 实战教程', 'spring-boot-tutorial', '深入浅出学习 Spring Boot 框架，从入门到实战，帮助你快速掌握现代 Java Web 开发。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 28 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY)),
('series-react-dev', 'test-user-002', 'space-002', 'React 开发完全指南', 'react-complete-guide', 'React 从入门到精通，涵盖组件、Hooks、状态管理、性能优化等现代前端开发必备技能。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 26 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
('series-ui-ux-design', 'test-user-003', 'space-003', 'UI/UX 设计精进之路', 'ui-ux-mastery', '系统学习 UI/UX 设计理论与实践，提升设计思维和审美能力，打造出色的用户体验。', 'ACTIVE', 0, DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY));

-- ============================================
-- 7. 创建系列章节关系
-- ============================================

-- Java 基础系列的章节
INSERT INTO `series_chapter` (`id`, `series_id`, `article_id`, `position`, `created_at`) VALUES
('chapter-java-001', 'series-java-basics', 'article-java-001', 1, DATE_SUB(NOW(), INTERVAL 30 DAY)),
('chapter-java-002', 'series-java-basics', 'article-java-002', 2, DATE_SUB(NOW(), INTERVAL 25 DAY)),
('chapter-java-003', 'series-java-basics', 'article-java-003', 3, DATE_SUB(NOW(), INTERVAL 20 DAY)),
('chapter-java-004', 'series-java-basics', 'article-java-004', 4, DATE_SUB(NOW(), INTERVAL 15 DAY)),
('chapter-java-005', 'series-java-basics', 'article-java-005', 5, DATE_SUB(NOW(), INTERVAL 10 DAY));

-- Spring Boot 系列的章节
INSERT INTO `series_chapter` (`id`, `series_id`, `article_id`, `position`, `created_at`) VALUES
('chapter-spring-001', 'series-spring-boot', 'article-spring-001', 1, DATE_SUB(NOW(), INTERVAL 28 DAY)),
('chapter-spring-002', 'series-spring-boot', 'article-spring-002', 2, DATE_SUB(NOW(), INTERVAL 21 DAY)),
('chapter-spring-003', 'series-spring-boot', 'article-spring-003', 3, DATE_SUB(NOW(), INTERVAL 14 DAY)),
('chapter-spring-004', 'series-spring-boot', 'article-spring-004', 4, DATE_SUB(NOW(), INTERVAL 7 DAY));

-- React 系列的章节
INSERT INTO `series_chapter` (`id`, `series_id`, `article_id`, `position`, `created_at`) VALUES
('chapter-react-001', 'series-react-dev', 'article-react-001', 1, DATE_SUB(NOW(), INTERVAL 26 DAY)),
('chapter-react-002', 'series-react-dev', 'article-react-002', 2, DATE_SUB(NOW(), INTERVAL 19 DAY)),
('chapter-react-003', 'series-react-dev', 'article-react-003', 3, DATE_SUB(NOW(), INTERVAL 12 DAY)),
('chapter-react-004', 'series-react-dev', 'article-react-004', 4, DATE_SUB(NOW(), INTERVAL 5 DAY));

-- UI/UX 设计系列的章节
INSERT INTO `series_chapter` (`id`, `series_id`, `article_id`, `position`, `created_at`) VALUES
('chapter-design-001', 'series-ui-ux-design', 'article-design-001', 1, DATE_SUB(NOW(), INTERVAL 24 DAY)),
('chapter-design-002', 'series-ui-ux-design', 'article-design-002', 2, DATE_SUB(NOW(), INTERVAL 18 DAY)),
('chapter-design-003', 'series-ui-ux-design', 'article-design-003', 3, DATE_SUB(NOW(), INTERVAL 11 DAY));

-- ============================================
-- 完成提示
-- ============================================
SELECT '系列测试数据创建完成！' as status,
       '已创建 3 个测试用户、4 个系列、16 篇文章' as summary;
