package top.pxczxn.xingyu.community.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record CreateLinkInviteRequest(
        @Min(value = 1, message = "可用次数至少为 1")
        @Max(value = 200, message = "可用次数最多为 200")
        Integer maxUses,
        @Min(value = 1, message = "有效期至少为 1 小时")
        @Max(value = 720, message = "有效期最多为 720 小时")
        Integer expiresInHours,
        @Size(max = 300, message = "邀请附言最多 300 字")
        String note) {}
