package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyTodoItem;

import java.util.List;

@Mapper
public interface GalaxyTodoItemMapper extends BaseMapper<GalaxyTodoItem> {

    @Select("""
            SELECT * FROM galaxy_todo_item
            WHERE galaxy_id = #{galaxyId} AND assignee_user_id = #{userId} AND status = 'OPEN'
            ORDER BY CASE WHEN due_at IS NULL THEN 1 ELSE 0 END, due_at ASC, created_at DESC
            LIMIT #{limit}
            """)
    List<GalaxyTodoItem> listOpenByGalaxyAndUser(
            @Param("galaxyId") String galaxyId,
            @Param("userId") String userId,
            @Param("limit") int limit);

    @Update("""
            UPDATE galaxy_todo_item
            SET status = 'DONE'
            WHERE assignee_user_id = #{userId} AND todo_type = #{todoType} AND source_id = #{sourceId} AND status = 'OPEN'
            """)
    int markDoneBySource(
            @Param("userId") String userId,
            @Param("todoType") String todoType,
            @Param("sourceId") String sourceId);
}
