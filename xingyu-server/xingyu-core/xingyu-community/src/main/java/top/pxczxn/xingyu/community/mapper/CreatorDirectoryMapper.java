package top.pxczxn.xingyu.community.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.dto.CreatorDirectoryRow;
import top.pxczxn.xingyu.community.dto.CreatorLatestWorkRow;
import top.pxczxn.xingyu.community.dto.CreatorTopicFacetView;
import top.pxczxn.xingyu.community.dto.CreatorTopicNameRow;

import java.util.List;

@Mapper
public interface CreatorDirectoryMapper {

    @Select("""
            <script>
            SELECT
              cp.user_id AS userId,
              cp.username AS username,
              cp.display_name AS displayName,
              cp.bio AS bio,
              cp.settings_json AS settingsJson,
              COALESCE(fc.follower_count, 0) AS followerCount,
              COALESCE(ac.article_count, 0) AS articleCount,
              COALESCE(sc.series_count, 0) AS seriesCount,
              CASE
                WHEN ac.latest_article_at IS NULL THEN sc.latest_series_at
                WHEN sc.latest_series_at IS NULL THEN ac.latest_article_at
                WHEN ac.latest_article_at &gt;= sc.latest_series_at THEN ac.latest_article_at
                ELSE sc.latest_series_at
              END AS lastActiveAt
            FROM community_profile cp
            INNER JOIN community_user cu ON cu.id = cp.user_id AND cu.status = 'ACTIVE'
            LEFT JOIN (
              SELECT a.owner_id, COUNT(*) AS article_count, MAX(pr.published_at) AS latest_article_at
              FROM article a
              INNER JOIN published_revision pr ON pr.article_id = a.id
              INNER JOIN search_document sd ON sd.object_type = 'ARTICLE'
                AND sd.object_id = a.id
                AND sd.removed_at IS NULL
              GROUP BY a.owner_id
            ) ac ON ac.owner_id = cp.user_id
            LEFT JOIN (
              SELECT s.owner_id, COUNT(*) AS series_count, MAX(s.updated_at) AS latest_series_at
              FROM series s
              WHERE s.status = 'ACTIVE'
              GROUP BY s.owner_id
            ) sc ON sc.owner_id = cp.user_id
            LEFT JOIN (
              SELECT uf.followee_id, COUNT(*) AS follower_count
              FROM user_follow uf
              GROUP BY uf.followee_id
            ) fc ON fc.followee_id = cp.user_id
            WHERE cp.visibility = 'PUBLIC'
              AND (COALESCE(ac.article_count, 0) + COALESCE(sc.series_count, 0)) &gt; 0
              <if test="topicSlug != null and topicSlug != ''">
                AND EXISTS (
                  SELECT 1 FROM article a2
                  INNER JOIN article_topic at2 ON at2.article_id = a2.id
                  INNER JOIN topic t2 ON t2.id = at2.topic_id
                  INNER JOIN search_document sd2 ON sd2.object_type = 'ARTICLE'
                    AND sd2.object_id = a2.id
                    AND sd2.removed_at IS NULL
                  WHERE a2.owner_id = cp.user_id
                    AND LOWER(t2.slug) = LOWER(#{topicSlug})
                )
              </if>
              <if test="keyword != null and keyword != ''">
                AND (
                  LOWER(cp.username) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR LOWER(COALESCE(cp.display_name, '')) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR LOWER(COALESCE(cp.bio, '')) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR EXISTS (
                    SELECT 1 FROM article a3
                    INNER JOIN article_topic at3 ON at3.article_id = a3.id
                    INNER JOIN topic t3 ON t3.id = at3.topic_id
                    INNER JOIN search_document sd3 ON sd3.object_type = 'ARTICLE'
                      AND sd3.object_id = a3.id
                      AND sd3.removed_at IS NULL
                    WHERE a3.owner_id = cp.user_id
                      AND LOWER(t3.name) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  )
                )
              </if>
            <choose>
              <when test="sort == 'followers'">
                ORDER BY COALESCE(fc.follower_count, 0) DESC,
                         (COALESCE(ac.article_count, 0) + COALESCE(sc.series_count, 0) * 2) DESC,
                         cp.user_id ASC
              </when>
              <when test="sort == 'latest'">
                ORDER BY lastActiveAt DESC, cp.user_id ASC
              </when>
              <otherwise>
                ORDER BY (COALESCE(fc.follower_count, 0) * 3 + COALESCE(ac.article_count, 0) * 2 + COALESCE(sc.series_count, 0) * 4) DESC,
                         lastActiveAt DESC,
                         cp.user_id ASC
              </otherwise>
            </choose>
            LIMIT #{limit} OFFSET #{offset}
            </script>
            """)
    List<CreatorDirectoryRow> listPublicCreators(
            @Param("topicSlug") String topicSlug,
            @Param("keyword") String keyword,
            @Param("sort") String sort,
            @Param("offset") int offset,
            @Param("limit") int limit);

    @Select("""
            <script>
            SELECT COUNT(*)
            FROM community_profile cp
            INNER JOIN community_user cu ON cu.id = cp.user_id AND cu.status = 'ACTIVE'
            LEFT JOIN (
              SELECT a.owner_id, COUNT(*) AS article_count
              FROM article a
              INNER JOIN published_revision pr ON pr.article_id = a.id
              INNER JOIN search_document sd ON sd.object_type = 'ARTICLE'
                AND sd.object_id = a.id
                AND sd.removed_at IS NULL
              GROUP BY a.owner_id
            ) ac ON ac.owner_id = cp.user_id
            LEFT JOIN (
              SELECT s.owner_id, COUNT(*) AS series_count
              FROM series s
              WHERE s.status = 'ACTIVE'
              GROUP BY s.owner_id
            ) sc ON sc.owner_id = cp.user_id
            WHERE cp.visibility = 'PUBLIC'
              AND (COALESCE(ac.article_count, 0) + COALESCE(sc.series_count, 0)) &gt; 0
              <if test="topicSlug != null and topicSlug != ''">
                AND EXISTS (
                  SELECT 1 FROM article a2
                  INNER JOIN article_topic at2 ON at2.article_id = a2.id
                  INNER JOIN topic t2 ON t2.id = at2.topic_id
                  INNER JOIN search_document sd2 ON sd2.object_type = 'ARTICLE'
                    AND sd2.object_id = a2.id
                    AND sd2.removed_at IS NULL
                  WHERE a2.owner_id = cp.user_id
                    AND LOWER(t2.slug) = LOWER(#{topicSlug})
                )
              </if>
              <if test="keyword != null and keyword != ''">
                AND (
                  LOWER(cp.username) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR LOWER(COALESCE(cp.display_name, '')) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR LOWER(COALESCE(cp.bio, '')) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  OR EXISTS (
                    SELECT 1 FROM article a3
                    INNER JOIN article_topic at3 ON at3.article_id = a3.id
                    INNER JOIN topic t3 ON t3.id = at3.topic_id
                    INNER JOIN search_document sd3 ON sd3.object_type = 'ARTICLE'
                      AND sd3.object_id = a3.id
                      AND sd3.removed_at IS NULL
                    WHERE a3.owner_id = cp.user_id
                      AND LOWER(t3.name) LIKE CONCAT('%', LOWER(#{keyword}), '%')
                  )
                )
              </if>
            </script>
            """)
    long countPublicCreators(
            @Param("topicSlug") String topicSlug,
            @Param("keyword") String keyword);

    @Select("""
            SELECT
              t.slug AS slug,
              t.name AS name,
              COUNT(DISTINCT cp.user_id) AS creatorCount,
              COUNT(DISTINCT a.id) AS articleCount
            FROM topic t
            LEFT JOIN article_topic at ON at.topic_id = t.id
            LEFT JOIN article a ON a.id = at.article_id
            LEFT JOIN search_document sd ON sd.object_type = 'ARTICLE'
              AND sd.object_id = a.id
              AND sd.removed_at IS NULL
            LEFT JOIN community_profile cp ON cp.user_id = a.owner_id
              AND cp.visibility = 'PUBLIC'
              AND sd.object_id IS NOT NULL
            LEFT JOIN community_user cu ON cu.id = cp.user_id
              AND cu.status = 'ACTIVE'
            WHERE t.status IN ('ACTIVE', 'ENABLED')
            GROUP BY t.id, t.slug, t.name
            ORDER BY creatorCount DESC, articleCount DESC, t.slug ASC
            """)
    List<CreatorTopicFacetView> listTopicFacets();

    @Select("""
            <script>
            SELECT DISTINCT a.owner_id AS ownerId, t.name AS topicName
            FROM article a
            INNER JOIN article_topic at ON at.article_id = a.id
            INNER JOIN topic t ON t.id = at.topic_id
            INNER JOIN search_document sd ON sd.object_type = 'ARTICLE'
              AND sd.object_id = a.id
              AND sd.removed_at IS NULL
            WHERE t.status IN ('ACTIVE', 'ENABLED')
              AND a.owner_id IN
              <foreach collection='userIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>
            ORDER BY a.owner_id ASC, t.name ASC
            </script>
            """)
    List<CreatorTopicNameRow> listCreatorTopics(@Param("userIds") List<String> userIds);

    @Select("""
            <script>
            SELECT ownerId, workId, title, workType, publishedAt
            FROM (
              SELECT
                a.owner_id AS ownerId,
                a.id AS workId,
                sd.title AS title,
                'ARTICLE' AS workType,
                pr.published_at AS publishedAt,
                ROW_NUMBER() OVER (PARTITION BY a.owner_id ORDER BY pr.published_at DESC, a.id DESC) AS rn
              FROM article a
              INNER JOIN published_revision pr ON pr.article_id = a.id
              INNER JOIN search_document sd ON sd.object_type = 'ARTICLE'
                AND sd.object_id = a.id
                AND sd.removed_at IS NULL
              WHERE a.owner_id IN
              <foreach collection='userIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>
            ) ranked
            WHERE rn = 1
            </script>
            """)
    List<CreatorLatestWorkRow> listLatestArticles(@Param("userIds") List<String> userIds);

    @Select("""
            <script>
            SELECT ownerId, workId, title, workType, publishedAt
            FROM (
              SELECT
                s.owner_id AS ownerId,
                s.id AS workId,
                s.title AS title,
                'SERIES' AS workType,
                s.updated_at AS publishedAt,
                ROW_NUMBER() OVER (PARTITION BY s.owner_id ORDER BY s.updated_at DESC, s.id DESC) AS rn
              FROM series s
              WHERE s.status = 'ACTIVE'
                AND s.owner_id IN
                <foreach collection='userIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>
            ) ranked
            WHERE rn = 1
            </script>
            """)
    List<CreatorLatestWorkRow> listLatestSeries(@Param("userIds") List<String> userIds);
}
