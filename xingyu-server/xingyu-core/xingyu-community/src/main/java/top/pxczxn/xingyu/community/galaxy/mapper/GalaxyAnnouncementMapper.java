package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAnnouncement;

import java.util.List;

@Mapper
public interface GalaxyAnnouncementMapper extends BaseMapper<GalaxyAnnouncement> {

    @Select("""
            SELECT * FROM galaxy_announcement
            WHERE galaxy_id = #{galaxyId} AND status = 'PUBLISHED'
            ORDER BY pinned DESC, created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyAnnouncement> listPublishedByGalaxy(@Param("galaxyId") String galaxyId, @Param("limit") int limit);
}
