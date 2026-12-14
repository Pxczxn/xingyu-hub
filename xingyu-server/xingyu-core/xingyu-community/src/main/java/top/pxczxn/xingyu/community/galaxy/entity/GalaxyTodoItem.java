package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_todo_item")
public class GalaxyTodoItem {
    @TableId
    private String id;
    private String galaxyId;
    private String assigneeUserId;
    private String todoType;
    private String priority;
    private String sourceId;
    private String title;
    private Instant dueAt;
    private String status;
    private Instant createdAt;
}
