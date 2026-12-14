package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAuditLog;

import java.util.List;

@Mapper
public interface GalaxyAuditLogMapper extends BaseMapper<GalaxyAuditLog> {

    @Select("""
            SELECT * FROM galaxy_audit_log
            WHERE galaxy_id = #{galaxyId}
            ORDER BY created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyAuditLog> listByGalaxy(String galaxyId, int limit);
}
