-- ============================================
-- 清理测试数据脚本
-- 用途：删除所有测试用户和相关数据，为导入新数据做准备
-- ============================================

SET FOREIGN_KEY_CHECKS=0;

-- 删除系列章节
DELETE FROM series_chapter WHERE series_id LIKE 'series-%';

-- 删除系列
DELETE FROM series WHERE id LIKE 'series-%';

-- 删除已发布版本
DELETE FROM published_revision WHERE article_id LIKE 'art-%';

-- 删除正式版本
DELETE FROM formal_revision WHERE article_id LIKE 'art-%';

-- 删除草稿
DELETE FROM working_draft WHERE article_id LIKE 'art-%';

-- 删除文章
DELETE FROM article WHERE id LIKE 'art-%';

-- 删除创作空间
DELETE FROM community_creation_space WHERE user_id LIKE 'author-%';

-- 删除社区档案
DELETE FROM community_profile WHERE user_id LIKE 'author-%';

-- 删除测试用户
DELETE FROM community_user WHERE email LIKE '%@xingyu.test';

SET FOREIGN_KEY_CHECKS=1;

SELECT 'Test data cleanup completed!' AS status;
