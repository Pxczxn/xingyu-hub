package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import top.pxczxn.xingyu.community.entity.GalaxyInvite;

import java.time.Instant;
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

    @Select("""
            SELECT * FROM galaxy_invite
            WHERE token = #{token} AND invite_type = 'LINK'
            LIMIT 1
            """)
    GalaxyInvite findLinkByToken(String token);

    @Update("""
            UPDATE galaxy_invite
            SET status = #{newStatus}, resolved_at = #{resolvedAt}
            WHERE id = #{id} AND status = 'PENDING'
            """)
    int transitionStatusIfPending(
            @Param("id") String id,
            @Param("newStatus") String newStatus,
            @Param("resolvedAt") Instant resolvedAt);

    @Update("""
            UPDATE galaxy_invite
            SET status = 'ACCEPTED', used_count = used_count + 1, resolved_at = #{resolvedAt}
            WHERE id = #{id} AND invite_type = 'DIRECT' AND status = 'PENDING'
            """)
    int acceptDirectIfPending(@Param("id") String id, @Param("resolvedAt") Instant resolvedAt);

    @Update("""
            UPDATE galaxy_invite
            SET used_count = used_count + 1,
                status = CASE WHEN used_count + 1 >= max_uses THEN 'ACCEPTED' ELSE status END,
                resolved_at = CASE WHEN used_count + 1 >= max_uses THEN #{now} ELSE resolved_at END
            WHERE id = #{id}
              AND invite_type = 'LINK'
              AND status = 'PENDING'
              AND used_count < max_uses
              AND (expires_at IS NULL OR expires_at > #{now})
            """)
    int consumeLinkUseIfAvailable(@Param("id") String id, @Param("now") Instant now);
}
