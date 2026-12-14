package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyMemberBan;

import java.util.List;

@Mapper
public interface GalaxyMemberBanMapper extends BaseMapper<GalaxyMemberBan> {

    @Select("""
            SELECT * FROM galaxy_member_ban
            WHERE galaxy_id = #{galaxyId} AND user_id = #{userId} AND status = 'ACTIVE'
              AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
            LIMIT 1
            """)
    GalaxyMemberBan findActiveBan(@Param("galaxyId") String galaxyId, @Param("userId") String userId);

    @Select("""
            SELECT * FROM galaxy_member_ban
            WHERE galaxy_id = #{galaxyId} AND status = 'ACTIVE'
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyMemberBan> listActiveByGalaxy(@Param("galaxyId") String galaxyId, @Param("limit") int limit);
}
