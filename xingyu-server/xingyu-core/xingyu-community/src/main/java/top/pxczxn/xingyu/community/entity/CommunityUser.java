package top.pxczxn.xingyu.community.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("community_user")
public class CommunityUser {
    @TableId
    private String id;
    private String email;
    private String phone;
    private String passwordHash;
    private Instant emailVerifiedAt;
    private Instant phoneVerifiedAt;
    private String status;
    /** 停用生效时间（UTC）。未停用为 null。 */
    private Instant deactivatedAt;
    /** 取消未确认停用验证码的次数。 */
    private Integer deactivationAbandonCount;
    /** 再次申请停用或封禁解除时间（UTC）。 */
    private Instant deactivationCooldownUntil;
    private String role;
    private String termsVersion;
    private Instant createdAt;
}
