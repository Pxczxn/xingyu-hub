package top.pxczxn.xingyu.community.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import top.pxczxn.xingyu.community.entity.CommunityAccountReactivationRequest;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.Instant;

@Mapper
public interface CommunityAccountReactivationRequestMapper extends BaseMapper<CommunityAccountReactivationRequest> {

    @Select("""
            SELECT * FROM community_account_reactivation_request
            WHERE user_id = #{userId} AND status = 'PENDING'
            ORDER BY created_at DESC
            LIMIT 1
            """)
    CommunityAccountReactivationRequest findPendingByUserId(@Param("userId") String userId);

    @Update("""
            UPDATE community_account_reactivation_request
            SET status = 'APPROVED', resolved_at = #{now}
            WHERE user_id = #{userId} AND status = 'PENDING'
            """)
    int approvePending(@Param("userId") String userId, @Param("now") Instant now);

    @Select("""
            <script>
            SELECT * FROM community_account_reactivation_request
            <where>
              <if test="status != null and status != ''">
                status = #{status}
              </if>
            </where>
            ORDER BY created_at DESC
            LIMIT 200
            </script>
            """)
    java.util.List<CommunityAccountReactivationRequest> listRecent(@Param("status") String status);

    @Update("""
            UPDATE community_account_reactivation_request
            SET status = 'REJECTED', resolved_at = #{now}
            WHERE id = #{id} AND status = 'PENDING'
            """)
    int rejectById(@Param("id") String id, @Param("now") Instant now);
}
