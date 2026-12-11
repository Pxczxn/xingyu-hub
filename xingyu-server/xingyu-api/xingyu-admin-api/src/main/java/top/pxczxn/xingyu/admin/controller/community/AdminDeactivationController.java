package top.pxczxn.xingyu.admin.controller.community;

import top.pxczxn.xingyu.common.result.Result;
import top.pxczxn.xingyu.community.dto.ReactivationRequestAdminView;
import top.pxczxn.xingyu.community.service.DeactivationRecoveryService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/community/deactivation")
@RequiredArgsConstructor
public class AdminDeactivationController {

    private final DeactivationRecoveryService deactivationRecoveryService;

    @GetMapping("/requests")
    public Result<List<ReactivationRequestAdminView>> list(
            @RequestParam(required = false) String status) {
        return Result.ok(deactivationRecoveryService.listRequests(status));
    }

    @PostMapping("/requests/{requestId}/approve")
    public Result<Void> approve(@PathVariable String requestId) {
        deactivationRecoveryService.approveRequest(requestId);
        return Result.ok();
    }

    @PostMapping("/requests/{requestId}/reject")
    public Result<Void> reject(@PathVariable String requestId) {
        deactivationRecoveryService.rejectRequest(requestId);
        return Result.ok();
    }
}
