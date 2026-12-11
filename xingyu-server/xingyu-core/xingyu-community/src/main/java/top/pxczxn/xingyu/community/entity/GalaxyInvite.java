package top.pxczxn.xingyu.community.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_invite")
public class GalaxyInvite {
    @TableId
    private String id;
    private String galaxyId;
    private String inviterId;
    private String inviteType;
    private String inviteeUserId;
    private String token;
    private String note;
    private Integer maxUses;
    private Integer usedCount;
    private String status;
    private Instant expiresAt;
    private Instant createdAt;
    private Instant resolvedAt;
}
