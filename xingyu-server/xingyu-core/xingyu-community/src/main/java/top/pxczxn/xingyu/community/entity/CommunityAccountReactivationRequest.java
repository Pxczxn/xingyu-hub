package top.pxczxn.xingyu.community.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("community_account_reactivation_request")
public class CommunityAccountReactivationRequest {
    @TableId
    private String id;
    private String userId;
    /** PENDING / APPROVED / REJECTED */
    private String status;
    private Instant createdAt;
    private Instant resolvedAt;
}
