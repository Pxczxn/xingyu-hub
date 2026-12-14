package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_member_ban")
public class GalaxyMemberBan {
    @TableId
    private String id;
    private String galaxyId;
    private String userId;
    private String operatorId;
    private String reason;
    private Instant expiresAt;
    private String status;
    private Instant createdAt;
    private Instant liftedAt;
}
