package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_audit_log")
public class GalaxyAuditLog {
    @TableId
    private String id;
    private String galaxyId;
    private String actorType;
    private String actorId;
    private String action;
    private String targetType;
    private String targetId;
    private String beforeJson;
    private String afterJson;
    private String reason;
    private Instant createdAt;
}
