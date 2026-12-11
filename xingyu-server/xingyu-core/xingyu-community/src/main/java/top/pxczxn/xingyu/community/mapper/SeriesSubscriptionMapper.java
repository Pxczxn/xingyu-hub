package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.entity.SeriesSubscription;

import java.util.List;
import java.util.Map;

@Mapper
public interface SeriesSubscriptionMapper extends BaseMapper<SeriesSubscription> {

    @Select("""
            SELECT * FROM series_subscription
            WHERE user_id = #{userId} AND series_id = #{seriesId}
            LIMIT 1
            """)
    SeriesSubscription findByUserAndSeries(String userId, String seriesId);

    @Select("""
            SELECT * FROM series_subscription
            WHERE user_id = #{userId}
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<SeriesSubscription> listByUserId(String userId, int limit);

    /**
     * 批量订阅计数（2026-12-08，榜单页系列榜）：feed 富化是固定查询预算的
     * 批量通道，这里一次 GROUP BY 带回整页系列的订阅数——禁止逐行 COUNT。
     * 未出现在结果里的系列即 0 订阅（与 likeCounts 的 lookup 契约一致）。
     */
    @Select("""
            <script>
            SELECT series_id, COUNT(*) AS cnt FROM series_subscription
            WHERE series_id IN
            <foreach collection='seriesIds' item='id' open='(' separator=',' close=')'>#{id}</foreach>
            GROUP BY series_id
            </script>
            """)
    List<Map<String, Object>> countBySeriesIds(@Param("seriesIds") List<String> seriesIds);
}
