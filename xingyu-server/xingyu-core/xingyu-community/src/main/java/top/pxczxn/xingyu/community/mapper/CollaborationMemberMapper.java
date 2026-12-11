package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.entity.CollaborationMember;

import java.util.List;

@Mapper
public interface CollaborationMemberMapper extends BaseMapper<CollaborationMember> {

    @Select("""
            SELECT * FROM collaboration_member
            WHERE owner_id = #{ownerId} AND member_id = #{memberId}
            LIMIT 1
            """)
    CollaborationMember findByOwnerAndMember(String ownerId, String memberId);

    @Select("""
            SELECT * FROM collaboration_member
            WHERE owner_id = #{ownerId}
              AND member_id = #{memberId}
              AND target_type = #{targetType}
              AND target_id = #{targetId}
            LIMIT 1
            """)
    CollaborationMember findByScope(
            @Param("ownerId") String ownerId,
            @Param("memberId") String memberId,
            @Param("targetType") String targetType,
            @Param("targetId") String targetId);

    @Select("""
            SELECT * FROM collaboration_member
            WHERE owner_id = #{ownerId}
              AND member_id = #{memberId}
              AND (
                target_type = 'SPACE'
                OR (target_type = #{targetType} AND target_id = #{targetId})
              )
            LIMIT 1
            """)
    CollaborationMember findMatchingAccess(
            @Param("ownerId") String ownerId,
            @Param("memberId") String memberId,
            @Param("targetType") String targetType,
            @Param("targetId") String targetId);

    @Select("""
            SELECT owner_id FROM collaboration_member
            WHERE member_id = #{memberId} AND target_type = 'SPACE'
            ORDER BY created_at DESC
            """)
    List<String> listOwnerIdsByMemberId(String memberId);

    @Select("""
            SELECT target_id FROM collaboration_member
            WHERE member_id = #{memberId} AND target_type = #{targetType} AND target_id <> ''
            ORDER BY created_at DESC
            """)
    List<String> listTargetIdsByMemberAndType(@Param("memberId") String memberId, @Param("targetType") String targetType);

    @Select("""
            SELECT * FROM collaboration_member
            WHERE owner_id = #{ownerId}
            ORDER BY created_at DESC, id ASC
            """)
    List<CollaborationMember> listByOwnerId(String ownerId);

    @Select("""
            SELECT * FROM collaboration_member
            WHERE member_id = #{memberId}
            ORDER BY created_at DESC, id ASC
            """)
    List<CollaborationMember> listByMemberId(String memberId);

    @Delete("""
            DELETE FROM collaboration_member
            WHERE owner_id = #{ownerId} AND member_id = #{memberId}
            """)
    int deleteByOwnerAndMember(String ownerId, String memberId);

    @Delete("""
            DELETE FROM collaboration_member
            WHERE id = #{id} AND owner_id = #{ownerId}
            """)
    int deleteByIdAndOwner(@Param("id") String id, @Param("ownerId") String ownerId);

    @Delete("""
            DELETE FROM collaboration_member
            WHERE id = #{id} AND member_id = #{memberId}
            """)
    int deleteByIdAndMember(@Param("id") String id, @Param("memberId") String memberId);
}
