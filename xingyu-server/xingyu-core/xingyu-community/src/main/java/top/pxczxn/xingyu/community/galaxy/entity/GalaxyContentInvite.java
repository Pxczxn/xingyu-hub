package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_content_invite")
public class GalaxyContentInvite {
    @TableId
    private String id;
    private String galaxyId;
    private String inviterId;
    private String authorId;
    private String objectType;
    private String objectId;
    private String note;
    private String status;
    private Instant expiresAt;
    private Instant createdAt;
    private Instant resolvedAt;
}
