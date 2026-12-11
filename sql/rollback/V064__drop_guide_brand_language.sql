-- 回退 V064：恢复快速上手种子正文，删除创作与星系页，演示页重新发布。
SET NAMES utf8mb4;

UPDATE `guide_page`
SET `title` = '快速上手',
    `sort_order` = 1,
    `status` = 'PUBLISHED',
    `body` = '星语社区是一个以阅读与创作为核心的内容社区。

1. 注册并完善个人资料
2. 在发现页浏览内容
3. 进入创作工作台发布文章或系列
4. 关注感兴趣的创作者'
WHERE `slug` = 'getting-started';

DELETE FROM `guide_page`
WHERE `id` = '01900000-0000-7000-8000-000000000303'
   OR `slug` = 'creating';

UPDATE `guide_page`
SET `sort_order` = 2
WHERE `slug` = 'community-rules';

UPDATE `guide_page`
SET `status` = 'PUBLISHED'
WHERE `slug` IN ('demo-how-to-join', 'demo-write-a-note', 'demo-accounts');
