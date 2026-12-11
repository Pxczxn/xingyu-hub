package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import top.pxczxn.xingyu.community.entity.CollaborationInvite;

import java.time.Instant;
import java.util.List;

@Mapper
public interface CollaborationInviteMapper extends BaseMapper<CollaborationInvite> {

    @Select("SELECT * FROM collaboration_invite WHERE token = #{token} LIMIT 1")
    CollaborationInvite findByToken(String token);

    @Select("""
            SELECT * FROM collaboration_invite
            WHERE inviter_id = #{inviterId}
              AND status = 'ACTIVE'
              AND expires_at > #{now}
            ORDER BY created_at DESC, id ASC
            """)
    List<CollaborationInvite> listActiveByInviter(@Param("inviterId") String inviterId, @Param("now") Instant now);

    @Select("""
            SELECT * FROM collaboration_invite
            WHERE id = #{id} AND inviter_id = #{inviterId}
            LIMIT 1
            """)
    CollaborationInvite findByIdAndInviter(@Param("id") String id, @Param("inviterId") String inviterId);

    @Update("""
            UPDATE collaboration_invite
            SET status = 'REVOKED', expires_at = #{now}
            WHERE id = #{id} AND inviter_id = #{inviterId}
            """)
    int revokeByIdAndInviter(@Param("id") String id, @Param("inviterId") String inviterId, @Param("now") Instant now);

    @Select("SELECT * FROM collaboration_invite WHERE inviter_id = #{inviterId} AND status = 'ACTIVE' AND expires_at > #{now} ORDER BY created_at DESC LIMIT 1")
    CollaborationInvite findLatestActiveByInviter(@Param("inviterId") String inviterId, @Param("now") Instant now);

    @Update("UPDATE collaboration_invite SET status = 'REVOKED', expires_at = #{now} WHERE inviter_id = #{inviterId} AND status = 'ACTIVE' AND expires_at > #{now}")
    int expireActiveByInviter(@Param("inviterId") String inviterId, @Param("now") Instant now);
}
