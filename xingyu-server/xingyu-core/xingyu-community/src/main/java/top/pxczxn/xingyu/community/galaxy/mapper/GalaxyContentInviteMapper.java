package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyContentInvite;

import java.time.Instant;

@Mapper
public interface GalaxyContentInviteMapper extends BaseMapper<GalaxyContentInvite> {

    @Update("""
            UPDATE galaxy_content_invite
            SET status = 'EXPIRED', resolved_at = #{now}
            WHERE status = 'PENDING' AND expires_at IS NOT NULL AND expires_at < #{now}
            """)
    int expirePendingBefore(@Param("now") Instant now);
}
