package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import top.pxczxn.xingyu.community.entity.GalaxyCreationApplication;

import java.time.Instant;
import java.util.List;

@Mapper
public interface GalaxyCreationApplicationMapper extends BaseMapper<GalaxyCreationApplication> {

    @Select("""
            SELECT * FROM galaxy_creation_application
            WHERE slug = #{slug} AND status = 'PENDING'
            LIMIT 1
            """)
    GalaxyCreationApplication findPendingBySlug(String slug);

    @Select("""
            SELECT * FROM galaxy_creation_application
            WHERE applicant_id = #{applicantId}
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyCreationApplication> listByApplicant(String applicantId, int limit);

    @Select("""
            SELECT * FROM galaxy_creation_application
            WHERE status = #{status}
            ORDER BY created_at ASC
            LIMIT #{limit}
            """)
    List<GalaxyCreationApplication> listByStatus(String status, int limit);

    @Update("""
            UPDATE galaxy_creation_application
            SET status = 'APPROVED',
                created_galaxy_id = #{createdGalaxyId},
                resolved_by = #{resolvedBy},
                resolved_at = #{resolvedAt}
            WHERE id = #{id} AND status = 'PENDING'
            """)
    int approveIfPending(
            @Param("id") String id,
            @Param("createdGalaxyId") String createdGalaxyId,
            @Param("resolvedBy") String resolvedBy,
            @Param("resolvedAt") Instant resolvedAt);

    @Update("""
            UPDATE galaxy_creation_application
            SET status = 'REJECTED',
                reject_reason = #{rejectReason},
                resolved_by = #{resolvedBy},
                resolved_at = #{resolvedAt}
            WHERE id = #{id} AND status = 'PENDING'
            """)
    int rejectIfPending(
            @Param("id") String id,
            @Param("rejectReason") String rejectReason,
            @Param("resolvedBy") String resolvedBy,
            @Param("resolvedAt") Instant resolvedAt);
}
