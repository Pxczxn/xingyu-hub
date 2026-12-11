package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import top.pxczxn.xingyu.community.entity.SearchDocument;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.Instant;
import java.util.List;

@Mapper
public interface SearchDocumentMapper extends BaseMapper<SearchDocument> {

    /**
     * Refreshes an existing index row, and clears a previous removal.
     *
     * <p>Written as an explicit UPDATE rather than `updateById` because of MyBatis-Plus'
     * NOT_NULL field strategy: `updateById` OMITS a field set to null, so `removed_at = NULL`
     * would silently never be written and a re-published object would stay invisible forever.
     */
    @Update("""
            UPDATE search_document
            SET title = #{title},
                summary = #{summary},
                discovery_version = #{discoveryVersion},
                indexed_at = #{indexedAt},
                removed_at = NULL
            WHERE object_type = #{objectType} AND object_id = #{objectId}
            """)
    int refreshContent(
            @Param("objectType") String objectType,
            @Param("objectId") String objectId,
            @Param("title") String title,
            @Param("summary") String summary,
            @Param("discoveryVersion") long discoveryVersion,
            @Param("indexedAt") Instant indexedAt);

    /**
     * Marks an indexed object as no longer public.
     *
     * <p>The row is kept, not deleted: the unique key is (object_type, object_id), so keeping
     * it lets a later re-publish restore the SAME row instead of racing an insert.
     * `removed_at IS NULL` makes the call idempotent — a second removal changes nothing.
     */
    @Update("""
            UPDATE search_document
            SET removed_at = #{removedAt}
            WHERE object_type = #{objectType} AND object_id = #{objectId} AND removed_at IS NULL
            """)
    int markRemoved(
            @Param("objectType") String objectType,
            @Param("objectId") String objectId,
            @Param("removedAt") Instant removedAt);

    @Select("""
            SELECT sd.* FROM search_document sd
            WHERE sd.removed_at IS NULL
              AND (#{type} IS NULL OR sd.object_type = #{type})
              AND (sd.title LIKE CONCAT('%', #{query}, '%') ESCAPE '!'
                OR sd.summary LIKE CONCAT('%', #{query}, '%') ESCAPE '!')
            ORDER BY sd.indexed_at DESC, sd.object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> searchActiveByLatest(
            @Param("query") String query, @Param("type") String type, @Param("limit") int limit);

    /**
     * 关键词热度：先把 LIKE 命中的活文档与其点赞 INNER JOIN，GROUP BY 后 LIMIT K，
     * 再从同样关键词的活文档里按最新序补零点赞，外层再 LIMIT K。
     * 不先对全站 content_like 做 GROUP BY。
     */
    @Select("""
            WITH liked AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at, COUNT(*) AS like_count
              FROM search_document sd
              INNER JOIN content_like cl
                ON cl.object_type = sd.object_type AND cl.object_id = sd.object_id
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
                AND (sd.title LIKE CONCAT('%', #{query}, '%') ESCAPE '!'
                  OR sd.summary LIKE CONCAT('%', #{query}, '%') ESCAPE '!')
              GROUP BY sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                       sd.discovery_version, sd.indexed_at, sd.removed_at
              ORDER BY COUNT(*) DESC, sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            ),
            zeros AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at, 0 AS like_count
              FROM search_document sd
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
                AND (sd.title LIKE CONCAT('%', #{query}, '%') ESCAPE '!'
                  OR sd.summary LIKE CONCAT('%', #{query}, '%') ESCAPE '!')
                AND NOT EXISTS (
                  SELECT 1 FROM liked l
                  WHERE l.object_type = sd.object_type AND l.object_id = sd.object_id)
              ORDER BY sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            )
            SELECT id, object_type, object_id, title, summary, discovery_version, indexed_at, removed_at
            FROM (
              SELECT * FROM liked
              UNION ALL
              SELECT * FROM zeros
            ) ranked
            ORDER BY like_count DESC, indexed_at DESC, object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> searchActiveByHot(
            @Param("query") String query, @Param("type") String type, @Param("limit") int limit);

    @Select("""
            SELECT * FROM search_document
            WHERE removed_at IS NULL
              AND (#{type} IS NULL OR object_type = #{type})
            ORDER BY indexed_at DESC, object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> listActiveByLatest(@Param("type") String type, @Param("limit") int limit);

    /**
     * 无关键词热度：只聚合仍活着且通过类型过滤的文档上的点赞，LIMIT K，
     * 不足时按 indexed_at/object_id 补零点赞活文档。孤儿赞与已下架文档进不了 liked。
     */
    @Select("""
            WITH liked AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at, COUNT(*) AS like_count
              FROM search_document sd
              INNER JOIN content_like cl
                ON cl.object_type = sd.object_type AND cl.object_id = sd.object_id
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
              GROUP BY sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                       sd.discovery_version, sd.indexed_at, sd.removed_at
              ORDER BY COUNT(*) DESC, sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            ),
            zeros AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at, 0 AS like_count
              FROM search_document sd
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
                AND NOT EXISTS (
                  SELECT 1 FROM liked l
                  WHERE l.object_type = sd.object_type AND l.object_id = sd.object_id)
              ORDER BY sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            )
            SELECT id, object_type, object_id, title, summary, discovery_version, indexed_at, removed_at
            FROM (
              SELECT * FROM liked
              UNION ALL
              SELECT * FROM zeros
            ) ranked
            ORDER BY like_count DESC, indexed_at DESC, object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> listActiveByHot(@Param("type") String type, @Param("limit") int limit);

    @Select("""
            SELECT * FROM search_document
            WHERE object_type = #{objectType} AND object_id = #{objectId}
            """)
    SearchDocument findByObject(String objectType, String objectId);

    /**
     * 与 {@link #findByObject} 同一行集，含已下架文档。系列章节标题要保留下架文档的标题，
     * 不能改用 {@link #findLiveByTypeAndIds}。
     */
    @Select("""
            <script>
            SELECT * FROM search_document
            WHERE object_type = #{objectType}
              AND object_id IN
              <foreach collection='objectIds' item='oid' open='(' separator=',' close=')'>#{oid}</foreach>
            </script>
            """)
    List<SearchDocument> listByTypeAndIds(@Param("objectType") String objectType,
                                          @Param("objectIds") List<String> objectIds);

    @Select("""
            SELECT * FROM search_document
            WHERE removed_at IS NULL AND object_type = #{objectType}
            ORDER BY indexed_at DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> listActiveByObjectType(String objectType, int limit);

    /** Health read: rows currently live in the index. */
    @Select("SELECT COUNT(*) FROM search_document WHERE removed_at IS NULL")
    long countLive();

    /** Health read: rows kept but marked not-public. */
    @Select("SELECT COUNT(*) FROM search_document WHERE removed_at IS NOT NULL")
    long countRemoved();

    /**
     * 批量取同类型的活文档（removed_at IS NULL）。供 Galaxy 内容行等聚合面使用：
     * 一类一批，避免逐行 findByObject（N+1）；已下架/删除的文档不在结果里，
     * 上层据此跳过对应行（下架联动，2026-10-10 Phase 4.2）。
     */
    @Select("""
            <script>
            SELECT * FROM search_document
            WHERE removed_at IS NULL AND object_type = #{objectType}
              AND object_id IN
              <foreach collection='objectIds' item='oid' open='(' separator=',' close=')'>#{oid}</foreach>
            </script>
            """)
    List<SearchDocument> findLiveByTypeAndIds(@Param("objectType") String objectType,
                                              @Param("objectIds") List<String> objectIds);

    /**
     * 发现页 keyset 分页（2026-10-11 Phase 5）：按 indexed_at DESC, object_id DESC
     * 稳定排序，cursor 为上一页末条的 (indexed_at, object_id)。like_count 排序
     * 不适合做 keyset（点赞数随时变化会导致跨页重复/丢失），最热档改由
     * {@link #listDiscoverFilteredByHot} 以单页快照实现。
     */
    @Select("""
            SELECT * FROM search_document
            WHERE removed_at IS NULL
            ORDER BY indexed_at DESC, object_type ASC, object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> listActiveByRecency(@Param("limit") int limit);

    @Select("""
            SELECT * FROM search_document
            WHERE removed_at IS NULL
              AND (indexed_at < #{cursorIndexedAt}
                   OR (indexed_at = #{cursorIndexedAt}
                       AND (object_type > #{cursorObjectType}
                            OR (object_type = #{cursorObjectType}
                                AND object_id < #{cursorId}))))
            ORDER BY indexed_at DESC, object_type ASC, object_id DESC
            LIMIT #{limit}
            """)
    List<SearchDocument> listActiveByRecencyAfter(
            @Param("cursorIndexedAt") java.time.Instant cursorIndexedAt,
            @Param("cursorObjectType") String cursorObjectType,
            @Param("cursorId") String cursorId,
            @Param("limit") int limit);

    /** Discover filters are applied before the keyset boundary and page limit. */
    @Select("""
            <script>
            SELECT sd.* FROM search_document sd
            WHERE sd.removed_at IS NULL
            <if test="type != null">
              AND sd.object_type = #{type}
            </if>
            <if test="topicId != null">
              AND sd.object_type = 'ARTICLE'
              AND EXISTS (
                SELECT 1 FROM article_topic at
                INNER JOIN article a ON a.id = at.article_id
                WHERE at.article_id = sd.object_id AND at.topic_id = #{topicId}
              )
            </if>
            <if test="cursorIndexedAt != null">
              AND (sd.indexed_at &lt; #{cursorIndexedAt}
                   OR (sd.indexed_at = #{cursorIndexedAt}
                       AND (sd.object_type &gt; #{cursorObjectType}
                            OR (sd.object_type = #{cursorObjectType}
                                AND sd.object_id &lt; #{cursorId}))))
            </if>
            ORDER BY sd.indexed_at DESC, sd.object_type ASC, sd.object_id DESC
            LIMIT #{limit}
            </script>
            """)
    List<SearchDocument> listDiscoverFiltered(
            @Param("topicId") String topicId,
            @Param("type") String type,
            @Param("cursorIndexedAt") Instant cursorIndexedAt,
            @Param("cursorObjectType") String cursorObjectType,
            @Param("cursorId") String cursorId,
            @Param("limit") int limit);

    /**
     * 发现页「最热」快照（2026-12-07）：与 {@link #listActiveByHot} 同一套
     * 点赞聚合（liked + 零赞补齐），叠加发现页的话题/类型过滤。
     * 点赞序做不了 keyset 游标（赞数随时变化会导致跨页重复/丢失），所以这是
     * 单页快照——只回第一页，nextCursor 恒 null，由服务层保证。
     *
     * <p>热度定义（2026-12-08，榜单页系列榜）：ARTICLE/MOMENT = 点赞数；
     * SERIES = 订阅数（{@code series_subscription}）——系列的"赞"是动作，
     * 订阅才是它的参与信号，两者不同质。混流（type=null）里系列按订阅数
     * 参与排序；type=SERIES 时整页即订阅榜。
     */
    @Select("""
            <script>
            WITH liked AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at,
                     CASE WHEN sd.object_type = 'SERIES'
                          THEN (SELECT COUNT(*) FROM series_subscription ss
                                WHERE ss.series_id = sd.object_id)
                          ELSE COUNT(cl.object_id) END AS like_count
              FROM search_document sd
              LEFT JOIN content_like cl
                ON cl.object_type = sd.object_type AND cl.object_id = sd.object_id
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
                <if test="topicId != null">
                  AND sd.object_type = 'ARTICLE'
                  AND EXISTS (
                    SELECT 1 FROM article_topic at
                    INNER JOIN article a ON a.id = at.article_id
                    WHERE at.article_id = sd.object_id AND at.topic_id = #{topicId}
                  )
                </if>
              GROUP BY sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                       sd.discovery_version, sd.indexed_at, sd.removed_at
              HAVING like_count > 0
              ORDER BY like_count DESC, sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            ),
            zeros AS (
              SELECT sd.id, sd.object_type, sd.object_id, sd.title, sd.summary,
                     sd.discovery_version, sd.indexed_at, sd.removed_at, 0 AS like_count
              FROM search_document sd
              WHERE sd.removed_at IS NULL
                AND (#{type} IS NULL OR sd.object_type = #{type})
                <if test="topicId != null">
                  AND sd.object_type = 'ARTICLE'
                  AND EXISTS (
                    SELECT 1 FROM article_topic at2
                    INNER JOIN article a2 ON a2.id = at2.article_id
                    WHERE at2.article_id = sd.object_id AND at2.topic_id = #{topicId}
                  )
                </if>
                AND NOT EXISTS (
                  SELECT 1 FROM liked l
                  WHERE l.object_type = sd.object_type AND l.object_id = sd.object_id)
              ORDER BY sd.indexed_at DESC, sd.object_id DESC
              LIMIT #{limit}
            )
            SELECT id, object_type, object_id, title, summary, discovery_version, indexed_at, removed_at
            FROM (
              SELECT * FROM liked
              UNION ALL
              SELECT * FROM zeros
            ) ranked
            ORDER BY like_count DESC, indexed_at DESC, object_id DESC
            LIMIT #{limit}
            </script>
            """)
    List<SearchDocument> listDiscoverFilteredByHot(
            @Param("topicId") String topicId,
            @Param("type") String type,
            @Param("limit") int limit);

    /**
     * 兴趣排序：只保留挂在所选领域标签上的公开文章，游标与最新流相同。
     */
    @Select("""
            <script>
            SELECT sd.* FROM search_document sd
            WHERE sd.removed_at IS NULL
              AND sd.object_type = 'ARTICLE'
              AND EXISTS (
                SELECT 1 FROM article_tag at
                INNER JOIN domain_tag_relation dtr ON dtr.tag_id = at.tag_id
                WHERE at.article_id = sd.object_id
                  AND dtr.domain_id IN
                  <foreach collection='domainIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>
              )
            <if test="topicId != null">
              AND EXISTS (
                SELECT 1 FROM article_topic tp
                WHERE tp.article_id = sd.object_id AND tp.topic_id = #{topicId}
              )
            </if>
            <if test="cursorIndexedAt != null">
              AND (sd.indexed_at &lt; #{cursorIndexedAt}
                   OR (sd.indexed_at = #{cursorIndexedAt}
                       AND (sd.object_type &gt; #{cursorObjectType}
                            OR (sd.object_type = #{cursorObjectType}
                                AND sd.object_id &lt; #{cursorId}))))
            </if>
            ORDER BY sd.indexed_at DESC, sd.object_type ASC, sd.object_id DESC
            LIMIT #{limit}
            </script>
            """)
    List<SearchDocument> listDiscoverByDomains(
            @Param("domainIds") List<String> domainIds,
            @Param("topicId") String topicId,
            @Param("cursorIndexedAt") Instant cursorIndexedAt,
            @Param("cursorObjectType") String cursorObjectType,
            @Param("cursorId") String cursorId,
            @Param("limit") int limit);

    /**
     * 关注流批量取数（Phase 6.1，2026-10-11）：关注作者集合的 ARTICLE 活文档。
     * 公开性以活索引行（removed_at IS NULL）为准，生命周期再做一层校验；
     * 不再按 article.status 过滤——重新送审会把 status 置为 IN_REVIEW，但已发布版本
     * 仍应出现在关注流里（与搜索/详情一致）。
     */
    @Select("""
            <script>
            SELECT sd.* FROM search_document sd
            INNER JOIN article a ON a.id = sd.object_id
            WHERE sd.object_type = 'ARTICLE' AND sd.removed_at IS NULL
              AND a.lifecycle_status = 'ACTIVE'
              AND a.owner_id IN
              <foreach collection='ownerIds' item='oid' open='(' separator=',' close=')'>#{oid}</foreach>
            ORDER BY sd.indexed_at DESC, sd.object_id DESC
            LIMIT #{limit}
            </script>
            """)
    List<SearchDocument> findLiveArticlesByOwnerIds(
            @Param("ownerIds") List<String> ownerIds, @Param("limit") int limit);

    /** 关注流批量取数：ACTIVE 系列的活文档（公开规则与逐条路径一致）。 */
    @Select("""
            <script>
            SELECT sd.* FROM search_document sd
            INNER JOIN series s ON s.id = sd.object_id
            WHERE sd.object_type = 'SERIES' AND sd.removed_at IS NULL
              AND s.status = 'ACTIVE'
              AND s.owner_id IN
              <foreach collection='ownerIds' item='oid' open='(' separator=',' close=')'>#{oid}</foreach>
            ORDER BY sd.indexed_at DESC, sd.object_id DESC
            LIMIT #{limit}
            </script>
            """)
    List<SearchDocument> findLiveSeriesByOwnerIds(
            @Param("ownerIds") List<String> ownerIds, @Param("limit") int limit);

    /**
     * 关注流批量取数：每个作者的最近 N 条 PUBLISHED 动态的活文档。
     *
     * <p><b>窗口语义（与逐条路径等价，2026-10-11 Phase 6.1-F）</b>：ROW_NUMBER
     * 先在作者的全部 PUBLISHED 动态上取前 N（此时不看文档可见性），再 JOIN
     * 活文档并过滤 removed——被治理隐藏的动态<b>不回填</b>第 N+1 条（旧逐条
     * 路径先取最近 5 条再逐条查文档跳过隐藏项，行为一致）。同 created_at
     * 由 m.id 保证确定性排序。rn 比较符在 script 内使用 &lt;= 实体。
     */
    @Select("""
            <script>
            SELECT sd.* FROM (
                SELECT m.id AS moment_id,
                       ROW_NUMBER() OVER (PARTITION BY m.author_id ORDER BY m.created_at DESC, m.id DESC) rn
                FROM moment m
                WHERE m.status = 'PUBLISHED'
                  AND m.author_id IN
                  <foreach collection='ownerIds' item='oid' open='(' separator=',' close=')'>#{oid}</foreach>
            ) ranked
            INNER JOIN moment m2 ON m2.id = ranked.moment_id
            INNER JOIN search_document sd ON sd.object_type = 'MOMENT' AND sd.object_id = ranked.moment_id
            WHERE ranked.rn &lt;= #{perAuthorLimit}
              AND sd.removed_at IS NULL
            </script>
            """)
    List<SearchDocument> findRecentMomentsByAuthorIds(
            @Param("ownerIds") List<String> ownerIds,
            @Param("perAuthorLimit") int perAuthorLimit);

}
