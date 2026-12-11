#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成系列测试数据的 SQL 脚本"""

# 20 个系列的配置信息
series_info = [
    ('series-001', 'author-001', 'space-001', 'Java并发', 12),
    ('series-002', 'author-001', 'space-001', 'JVM调优', 12),
    ('series-003', 'author-002', 'space-002', 'Vue3', 12),
    ('series-004', 'author-002', 'space-002', '前端工程化', 12),
    ('series-005', 'author-003', 'space-003', 'Python数据分析', 12),
    ('series-006', 'author-003', 'space-003', 'Django', 12),
    ('series-007', 'author-004', 'space-004', 'Docker', 12),
    ('series-008', 'author-004', 'space-004', 'K8s', 12),
    ('series-009', 'author-005', 'space-005', 'MySQL', 12),
    ('series-010', 'author-005', 'space-005', 'Redis', 12),
    ('series-011', 'author-006', 'space-006', '微服务', 12),
    ('series-012', 'author-006', 'space-006', '分布式', 12),
    ('series-013', 'author-007', 'space-007', 'Flutter', 12),
    ('series-014', 'author-007', 'space-007', 'Jetpack', 12),
    ('series-015', 'author-008', 'space-008', '深度学习', 12),
    ('series-016', 'author-008', 'space-008', 'LLM', 12),
    ('series-017', 'author-009', 'space-009', 'Web安全', 12),
    ('series-018', 'author-009', 'space-009', '渗透测试', 12),
    ('series-019', 'author-010', 'space-010', 'NextJS', 12),
    ('series-020', 'author-010', 'space-010', 'GraphQL', 12),
]

def generate_articles_sql():
    """生成文章主表 SQL"""
    values = []
    for series_id, owner_id, space_id, topic, count in series_info:
        series_num = series_id.split('-')[1]
        for i in range(1, count + 1):
            article_id = f'art-{series_num}-{i:03d}'
            days_ago = 90 - int(series_num) * 4 - i * 2
            values.append(
                f"('{article_id}', '{space_id}', '{owner_id}', NULL, 'PUBLISHED', "
                f"DATE_SUB(NOW(), INTERVAL {days_ago} DAY), DATE_SUB(NOW(), INTERVAL {days_ago} DAY))"
            )
    
    sql = "-- 文章主表\n"
    sql += "INSERT INTO `article` (`id`, `space_id`, `owner_id`, `category_id`, `status`, `created_at`, `updated_at`) VALUES\n"
    sql += ',\n'.join(values) + ';\n\n'
    return sql

def generate_drafts_sql():
    """生成工作草稿 SQL"""
    values = []
    for series_id, owner_id, space_id, topic, count in series_info:
        series_num = series_id.split('-')[1]
        for i in range(1, count + 1):
            article_id = f'art-{series_num}-{i:03d}'
            draft_id = f'draft-{series_num}-{i:03d}'
            days_ago = 90 - int(series_num) * 4 - i * 2
            title = f'{topic} 第{i}章'
            slug = f'{topic.lower()}-ch{i}'
            body = f'# {title}\\n\\n文章正文内容...'
            values.append(
                f"('{draft_id}', '{article_id}', '{title}', '{title}的内容摘要', "
                f"'MARKDOWN', '{body}', '{slug}', 'PUBLIC', 1, "
                f"DATE_SUB(NOW(), INTERVAL {days_ago} DAY), DATE_SUB(NOW(), INTERVAL {days_ago} DAY))"
            )
    
    sql = "-- 工作草稿\n"
    sql += "INSERT INTO `working_draft` (`id`, `article_id`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `lock_version`, `created_at`, `updated_at`) VALUES\n"
    sql += ',\n'.join(values) + ';\n\n'
    return sql

def generate_revisions_sql():
    """生成正式版本 SQL"""
    values = []
    for series_id, owner_id, space_id, topic, count in series_info:
        series_num = series_id.split('-')[1]
        for i in range(1, count + 1):
            article_id = f'art-{series_num}-{i:03d}'
            revision_id = f'rev-{series_num}-{i:03d}'
            days_ago = 90 - int(series_num) * 4 - i * 2
            title = f'{topic} 第{i}章'
            slug = f'{topic.lower()}-ch{i}'
            body = f'# {title}\\n\\n文章正文内容...'
            values.append(
                f"('{revision_id}', '{article_id}', 1, '{title}', '{title}的内容摘要', "
                f"'MARKDOWN', '{body}', '{slug}', 'PUBLIC', 1, "
                f"DATE_SUB(NOW(), INTERVAL {days_ago} DAY), DATE_SUB(NOW(), INTERVAL {days_ago} DAY))"
            )
    
    sql = "-- 正式版本\n"
    sql += "INSERT INTO `formal_revision` (`id`, `article_id`, `revision_number`, `title`, `summary`, `body_mode`, `body`, `slug`, `visibility`, `source_draft_lock_version`, `frozen_at`, `created_at`) VALUES\n"
    sql += ',\n'.join(values) + ';\n\n'
    return sql

def generate_published_sql():
    """生成已发布版本 SQL"""
    values = []
    for series_id, owner_id, space_id, topic, count in series_info:
        series_num = series_id.split('-')[1]
        for i in range(1, count + 1):
            article_id = f'art-{series_num}-{i:03d}'
            revision_id = f'rev-{series_num}-{i:03d}'
            pub_id = f'pub-{series_num}-{i:03d}'
            event_id = f'evt-{series_num}-{i:03d}'
            days_ago = 90 - int(series_num) * 4 - i * 2
            values.append(
                f"('{pub_id}', '{article_id}', '{revision_id}', "
                f"DATE_SUB(NOW(), INTERVAL {days_ago} DAY), '{event_id}')"
            )
    
    sql = "-- 已发布版本\n"
    sql += "INSERT INTO `published_revision` (`id`, `article_id`, `formal_revision_id`, `published_at`, `publication_event_id`) VALUES\n"
    sql += ',\n'.join(values) + ';\n\n'
    return sql

def generate_chapters_sql():
    """生成系列章节关系 SQL"""
    values = []
    for series_id, owner_id, space_id, topic, count in series_info:
        series_num = series_id.split('-')[1]
        for i in range(1, count + 1):
            article_id = f'art-{series_num}-{i:03d}'
            chapter_id = f'chap-{series_num}-{i:03d}'
            days_ago = 90 - int(series_num) * 4 - i * 2
            values.append(
                f"('{chapter_id}', '{series_id}', '{article_id}', {i}, "
                f"DATE_SUB(NOW(), INTERVAL {days_ago} DAY))"
            )
    
    sql = "-- 系列章节关系\n"
    sql += "INSERT INTO `series_chapter` (`id`, `series_id`, `article_id`, `position`, `created_at`) VALUES\n"
    sql += ',\n'.join(values) + ';\n\n'
    return sql

if __name__ == '__main__':
    # 生成所有 SQL
    total_articles = sum(c for _, _, _, _, c in series_info)
    
    output = []
    output.append('-- ============================================')
    output.append(f'-- 批量生成 {len(series_info)} 个系列，共 {total_articles} 篇文章')
    output.append('-- ============================================\n')
    
    output.append(generate_articles_sql())
    output.append(generate_drafts_sql())
    output.append(generate_revisions_sql())
    output.append(generate_published_sql())
    output.append(generate_chapters_sql())
    
    output.append('-- ============================================')
    output.append('-- 数据生成完成')
    output.append('-- ============================================')
    output.append(f'SELECT "成功创建 {len(series_info)} 个系列，共 {total_articles} 篇文章" as status;')
    
    print('\n'.join(output))
