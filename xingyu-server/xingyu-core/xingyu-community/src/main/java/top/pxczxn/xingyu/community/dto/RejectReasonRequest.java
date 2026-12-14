package top.pxczxn.xingyu.community.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejectReasonRequest(
        @NotBlank(message = "请填写拒绝理由")
        @Size(max = 200, message = "拒绝理由最多 200 字")
        String reason) {}
