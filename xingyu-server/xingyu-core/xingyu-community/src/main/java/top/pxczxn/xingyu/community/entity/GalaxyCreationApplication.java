package top.pxczxn.xingyu.community.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_creation_application")
public class GalaxyCreationApplication {
    @TableId
    private String id;
    private String applicantId;
    private String name;
    private String slug;
    private String description;
    private String coverUrl;
    private String joinMode;
    private String reason;
    private String status;
    private String rejectReason;
    private String resolvedBy;
    private String createdGalaxyId;
    private Instant createdAt;
    private Instant resolvedAt;
}
