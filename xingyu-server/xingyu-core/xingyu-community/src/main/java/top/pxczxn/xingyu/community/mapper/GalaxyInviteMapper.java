package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.entity.GalaxyInvite;

import java.util.List;

@Mapper
public interface GalaxyInviteMapper extends BaseMapper<GalaxyInvite> {

    @Select("""
            SELECT * FROM galaxy_invite
            WHERE galaxy_id = #{galaxyId}
              AND invite_type = 'DIRECT'
              AND invitee_user_id = #{inviteeUserId}
              AND status = 'PENDING'
            LIMIT 1
            """)
    GalaxyInvite findPendingDirect(String galaxyId, String inviteeUserId);

    @Select("""
            SELECT * FROM galaxy_invite
            WHERE galaxy_id = #{galaxyId}
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyInvite> listByGalaxy(String galaxyId, int limit);

    @Select("""
            SELECT * FROM galaxy_invite
            WHERE invite_type = 'DIRECT'
              AND invitee_user_id = #{inviteeUserId}
              AND status = 'PENDING'
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyInvite> listPendingForInvitee(String inviteeUserId, int limit);
}
