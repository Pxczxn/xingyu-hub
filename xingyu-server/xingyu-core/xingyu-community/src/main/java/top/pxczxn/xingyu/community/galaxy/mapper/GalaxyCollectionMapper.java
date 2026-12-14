package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyCollection;

import java.util.List;

@Mapper
public interface GalaxyCollectionMapper extends BaseMapper<GalaxyCollection> {

    @Select("""
            SELECT * FROM galaxy_collection
            WHERE galaxy_id = #{galaxyId}
            ORDER BY sort_order ASC, created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyCollection> listByGalaxy(@Param("galaxyId") String galaxyId, @Param("limit") int limit);
}
