package top.pxczxn.xingyu.admin.controller.community;

import top.pxczxn.xingyu.common.result.Result;
import top.pxczxn.xingyu.community.dto.GalaxyContentView;
import top.pxczxn.xingyu.community.dto.GalaxyContentSubmissionView;
import top.pxczxn.xingyu.community.dto.GalaxyCreationApplicationView;
import top.pxczxn.xingyu.community.dto.GalaxyMemberView;
import top.pxczxn.xingyu.community.dto.GalaxyJoinRequestView;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.dto.RejectReasonRequest;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyDirectoryService;
import top.pxczxn.xingyu.community.service.GalaxyService;
import cn.dev33.satoken.stp.StpUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/community/galaxies")
@RequiredArgsConstructor
public class AdminGalaxyController {

    private final GalaxyService galaxyService;
    private final GalaxyDirectoryService galaxyDirectoryService;

    @GetMapping
    public Result<List<GalaxyView>> list() {
        return Result.ok(galaxyService.list());
    }

    @PostMapping
    public Result<GalaxyView> create(@RequestBody Map<String, Object> body) {
        return Result.ok(galaxyService.createForAdmin(body));
    }

    @PatchMapping("/{galaxyId}")
    public Result<GalaxyView> update(@PathVariable String galaxyId, @RequestBody Map<String, Object> body) {
        return Result.ok(galaxyService.updateForAdmin(galaxyId, body));
    }

    @GetMapping("/{slug}/members")
    public Result<List<GalaxyMemberView>> listMembers(
            @PathVariable String slug,
            @RequestParam(defaultValue = "50") int limit) {
        return Result.ok(galaxyService.listMembers(slug, limit));
    }

    @GetMapping("/{slug}/content")
    public Result<List<GalaxyContentView>> listContent(
            @PathVariable String slug,
            @RequestParam(defaultValue = "50") int limit) {
        return Result.ok(galaxyService.listContent(slug, limit));
    }

    @PostMapping("/{galaxyId}/content")
    public Result<GalaxyContentView> addContent(
            @PathVariable String galaxyId,
            @RequestBody Map<String, Object> body) {
        boolean pinned = Boolean.TRUE.equals(body.get("pinned")) || "true".equals(String.valueOf(body.get("pinned")));
        return Result.ok(galaxyService.addContentForAdmin(
                galaxyId,
                String.valueOf(body.get("objectType")),
                String.valueOf(body.get("objectId")),
                pinned));
    }

    @DeleteMapping("/content/{contentId}")
    public Result<Void> removeContent(@PathVariable String contentId) {
        galaxyService.removeContentForAdmin(contentId);
        return Result.ok();
    }

    @GetMapping("/{galaxyId}/join-requests")
    public Result<List<GalaxyJoinRequestView>> listJoinRequests(
            @PathVariable String galaxyId,
            @RequestParam(defaultValue = "50") int limit) {
        return Result.ok(galaxyService.listPendingJoinRequestsForAdmin(galaxyId, limit));
    }

    @PostMapping("/join-requests/{requestId}/approve")
    public Result<Void> approveJoinRequest(@PathVariable String requestId) {
        galaxyService.approveJoinRequestForAdmin(requestId);
        return Result.ok();
    }

    @PostMapping("/join-requests/{requestId}/reject")
    public Result<Void> rejectJoinRequest(@PathVariable String requestId) {
        galaxyService.rejectJoinRequestForAdmin(requestId);
        return Result.ok();
    }

    /** 待审的内容推荐（Galaxy Content Contribution，V054）。 */
    @GetMapping("/{galaxyId}/content-submissions")
    public Result<List<GalaxyContentSubmissionView>> listContentSubmissions(
            @PathVariable String galaxyId,
            @RequestParam(defaultValue = "50") int limit) {
        return Result.ok(galaxyService.listPendingContentSubmissionsForAdmin(galaxyId, limit));
    }

    /** 通过：同一事务里写入 galaxy_content 并置 APPROVED。 */
    @PostMapping("/content-submissions/{submissionId}/approve")
    public Result<Void> approveContentSubmission(@PathVariable String submissionId) {
        galaxyService.approveContentSubmissionForAdmin(submissionId, String.valueOf(StpUtil.getLoginId()));
        return Result.ok();
    }

    /** 拒绝：理由必填（作者从状态里能看到原因），不改动 galaxy_content。 */
    @PostMapping("/content-submissions/{submissionId}/reject")
    public Result<Void> rejectContentSubmission(
            @PathVariable String submissionId,
            @Valid @RequestBody RejectReasonRequest body) {
        galaxyService.rejectContentSubmissionForAdmin(
                submissionId,
                body.reason(),
                String.valueOf(StpUtil.getLoginId()));
        return Result.ok();
    }

    /** 待审社区建系申请。 */
    @GetMapping("/applications")
    public Result<List<GalaxyCreationApplicationView>> listCreationApplications(
            @RequestParam(defaultValue = "50") int limit) {
        return Result.ok(galaxyService.listPendingCreationApplicationsForAdmin(limit));
    }

    /** 审批通过建系申请：自动创建星系并赋予申请人 OWNER 角色。 */
    @PostMapping("/applications/{applicationId}/approve")
    public Result<Void> approveCreationApplication(@PathVariable String applicationId) {
        galaxyService.approveCreationApplicationForAdmin(
                applicationId, String.valueOf(StpUtil.getLoginId()));
        return Result.ok();
    }

    /** 拒绝建系申请：理由必填。 */
    @PostMapping("/applications/{applicationId}/reject")
    public Result<Void> rejectCreationApplication(
            @PathVariable String applicationId,
            @Valid @RequestBody RejectReasonRequest body) {
        galaxyService.rejectCreationApplicationForAdmin(
                applicationId,
                body.reason(),
                String.valueOf(StpUtil.getLoginId()));
        return Result.ok();
    }

    @PostMapping("/{galaxyId}/freeze")
    public Result<Void> freeze(
            @PathVariable String galaxyId,
            @Valid @RequestBody RejectReasonRequest body) {
        galaxyDirectoryService.freezeGalaxyForAdmin(galaxyId, String.valueOf(StpUtil.getLoginId()), body.reason());
        return Result.ok();
    }

    @PostMapping("/{galaxyId}/unfreeze")
    public Result<Void> unfreeze(
            @PathVariable String galaxyId,
            @RequestBody(required = false) Map<String, String> body) {
        galaxyDirectoryService.unfreezeGalaxyForAdmin(
                galaxyId,
                String.valueOf(StpUtil.getLoginId()),
                body == null ? null : body.get("reason"));
        return Result.ok();
    }

    @PatchMapping("/{galaxyId}/slug")
    public Result<Void> updateSlug(
            @PathVariable String galaxyId,
            @RequestBody Map<String, String> body) {
        galaxyDirectoryService.updateSlugForAdmin(
                galaxyId,
                body == null ? null : body.get("slug"),
                String.valueOf(StpUtil.getLoginId()),
                body == null ? null : body.get("reason"));
        return Result.ok();
    }
}
