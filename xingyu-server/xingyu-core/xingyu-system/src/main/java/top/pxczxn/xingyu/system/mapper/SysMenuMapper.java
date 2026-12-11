package top.pxczxn.xingyu.system.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import top.pxczxn.xingyu.system.entity.SysMenu;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/**
 * 菜单Mapper
 */
@Mapper
public interface SysMenuMapper extends BaseMapper<SysMenu> {

    /**
     * 根据用户ID获取菜单列表
     */
    @Select("SELECT DISTINCT m.* FROM sys_menu m " +
            "INNER JOIN sys_role_menu rm ON m.id = rm.menu_id " +
            "INNER JOIN sys_user_role ur ON rm.role_id = ur.role_id " +
            "INNER JOIN sys_role r ON ur.role_id = r.id " +
            "WHERE ur.user_id = #{userId} AND m.status = 1 AND m.deleted = 0 AND r.status = 1 " +
            "ORDER BY m.sort")
    List<SysMenu> selectMenusByUserId(@Param("userId") Long userId);

    @Select("SELECT DISTINCT m.* FROM sys_menu m " +
            "INNER JOIN sys_role_menu rm ON m.id = rm.menu_id " +
            "INNER JOIN community_user_role ur ON rm.role_id = ur.role_id " +
            "INNER JOIN sys_role r ON ur.role_id = r.id " +
            "WHERE ur.community_user_id = #{communityUserId} AND m.status = 1 AND m.deleted = 0 " +
            "AND r.status = 1 AND r.deleted = 0 " +
            "ORDER BY m.sort")
    List<SysMenu> selectMenusByCommunityUserId(@Param("communityUserId") String communityUserId);

    /**
     * 根据角色ID获取菜单ID列表
     */
    @Select("SELECT menu_id FROM sys_role_menu WHERE role_id = #{roleId}")
    List<Long> selectMenuIdsByRoleId(@Param("roleId") Long roleId);

    /**
     * 统计权限数量（按钮类型的菜单）
     */
    @Select("SELECT COUNT(*) FROM sys_menu WHERE type = 2 AND deleted = 0")
    Long selectPermissionCount();

    @Select("""
            SELECT DISTINCT m.permission
            FROM sys_menu m
            WHERE m.status = 1
              AND m.deleted = 0
              AND m.permission IS NOT NULL
              AND m.permission != ''
            """)
    List<String> selectEnabledPermissions();
}
