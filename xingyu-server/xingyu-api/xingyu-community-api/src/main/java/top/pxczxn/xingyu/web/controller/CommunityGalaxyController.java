package top.pxczxn.xingyu.web.controller;

import top.pxczxn.xingyu.community.dto.GalaxyContentView;
import top.pxczxn.xingyu.community.dto.GalaxyContentSubmissionView;
import top.pxczxn.xingyu.community.dto.GalaxyInviteCandidateView;
import top.pxczxn.xingyu.community.dto.GalaxyInviteView;
import top.pxczxn.xingyu.community.dto.GalaxyJoinRequestView;
import top.pxczxn.xingyu.community.dto.GalaxyMemberView;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyMembershipService;
import top.pxczxn.xingyu.community.service.GalaxyService;
import org.springframework.web.bind.annotation.RequestHeader;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import top.pxczxn.xingyu.community.dto.CreateLinkInviteRequest;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/galaxies")
@RequiredArgsConstructor
public class CommunityGalaxyController {

    private final GalaxyService galaxyService;
    private final GalaxyMembershipService galaxyMembershipService;

    @GetMapping
    public List<GalaxyView> list() {
        return galaxyService.list();
    }

    @GetMapping("/{slug}")
    public GalaxyView detail(@PathVariable String slug) {
        return galaxyService.getBySlug(slug);
    }

    @GetMapping("/{slug}/members")
    public List<GalaxyMemberView> members(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        return galaxyService.listMembers(slug, limit);
    }

    @GetMapping("/{slug}/content")
    public List<GalaxyContentView> content(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "20") int limit) {
        return galaxyService.listContent(slug, limit);
    }

    @PostMapping("/{slug}/join")
    public GalaxyView join(@PathVariable String slug) {
        return galaxyService.join(CommunityAuthContext.requireUser(), slug);
    }

    @DeleteMapping("/{slug}/members")
    public ResponseEntity<Void> leave(@PathVariable String slug) {
        galaxyService.leave(CommunityAuthContext.requireUser(), slug);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{slug}/apply")
    public GalaxyJoinRequestView apply(
            @PathVariable String slug,
            @RequestBody(required = false) Map<String, String> body) {
        return galaxyService.apply(CommunityAuthContext.requireUser(), slug, body);
    }

    /**
     * 成员推荐自己的作品（Galaxy Content Contribution，V054）。
     * 非成员 403；非本人作品 404；未公开发布或已在该星系 409；重复提交返回既有待审申请。
     */
    @PostMapping("/{slug}/content-submissions")
    public GalaxyContentSubmissionView submitContent(
            @PathVariable String slug,
            @RequestBody(required = false) Map<String, String> body) {
        return galaxyService.submitContent(CommunityAuthContext.requireUser(), slug, body);
    }

    /** 成员视角：我在该星系的推荐记录与审核状态。 */
    @GetMapping("/{slug}/content-submissions/mine")
    public List<GalaxyContentSubmissionView> myContentSubmissions(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "20") int limit) {
        return galaxyService.listMyContentSubmissions(CommunityAuthContext.requireUser(), slug, limit);
    }

    /** 管理者视角：更新星系资料、封面与入群方式。 */
    @PatchMapping("/{slug}")
    public GalaxyView update(
            @PathVariable String slug,
            @RequestBody(required = false) Map<String, Object> body) {
        return galaxyService.updateForManager(CommunityAuthContext.requireUser(), slug, body);
    }

    /** 管理者视角：待审入群申请列表。 */
    @GetMapping("/{slug}/join-requests")
    public List<GalaxyJoinRequestView> joinRequests(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        return galaxyService.listPendingJoinRequestsForManager(CommunityAuthContext.requireUser(), slug, limit);
    }

    @PostMapping("/{slug}/join-requests/{requestId}/approve")
    public ResponseEntity<Void> approveJoinRequest(
            @PathVariable String slug,
            @PathVariable String requestId) {
        galaxyService.approveJoinRequestForManager(CommunityAuthContext.requireUser(), slug, requestId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{slug}/join-requests/{requestId}/reject")
    public ResponseEntity<Void> rejectJoinRequest(
            @PathVariable String slug,
            @PathVariable String requestId,
            @RequestBody(required = false) Map<String, String> body) {
        galaxyService.rejectJoinRequestForManager(
                CommunityAuthContext.requireUser(),
                slug,
                requestId,
                body == null ? null : body.get("reason"));
        return ResponseEntity.noContent().build();
    }

    /** 管理者视角：待审内容推荐列表。 */
    @GetMapping("/{slug}/content-submissions")
    public List<GalaxyContentSubmissionView> contentSubmissions(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        return galaxyService.listPendingContentSubmissionsForManager(
                CommunityAuthContext.requireUser(), slug, limit);
    }

    @PostMapping("/{slug}/content-submissions/{submissionId}/approve")
    public ResponseEntity<Void> approveContentSubmission(
            @PathVariable String slug,
            @PathVariable String submissionId) {
        galaxyService.approveContentSubmissionForManager(
                CommunityAuthContext.requireUser(), slug, submissionId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{slug}/content-submissions/{submissionId}/reject")
    public ResponseEntity<Void> rejectContentSubmission(
            @PathVariable String slug,
            @PathVariable String submissionId,
            @RequestBody(required = false) Map<String, String> body) {
        galaxyService.rejectContentSubmissionForManager(
                CommunityAuthContext.requireUser(),
                slug,
                submissionId,
                body == null ? null : body.get("reason"));
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{slug}/content/{contentId}")
    public GalaxyContentView updateContentPin(
            @PathVariable String slug,
            @PathVariable String contentId,
            @RequestBody(required = false) Map<String, Object> body) {
        boolean pinned = body != null
                && (Boolean.TRUE.equals(body.get("pinned")) || "true".equals(String.valueOf(body.get("pinned"))));
        return galaxyService.updateContentPinForManager(
                CommunityAuthContext.requireUser(), slug, contentId, pinned);
    }

    @DeleteMapping("/{slug}/content/{contentId}")
    public ResponseEntity<Void> removeContent(
            @PathVariable String slug,
            @PathVariable String contentId) {
        galaxyService.removeContentForManager(CommunityAuthContext.requireUser(), slug, contentId);
        return ResponseEntity.noContent().build();
    }

    /** 成员治理：调整角色（仅星主）。 */
    @PatchMapping("/{slug}/members/{userId}/role")
    public ResponseEntity<Void> updateMemberRole(
            @PathVariable String slug,
            @PathVariable String userId,
            @RequestBody(required = false) Map<String, String> body) {
        galaxyService.updateMemberRoleForOwner(
                CommunityAuthContext.requireUser(),
                slug,
                userId,
                body == null ? null : body.get("role"));
        return ResponseEntity.noContent().build();
    }

    /** 成员治理：移出成员（星主/管理员）。 */
    @DeleteMapping("/{slug}/members/{userId}")
    public ResponseEntity<Void> removeMember(
            @PathVariable String slug,
            @PathVariable String userId) {
        galaxyService.removeMemberForManager(CommunityAuthContext.requireUser(), slug, userId);
        return ResponseEntity.noContent().build();
    }

    /** 成员治理：转让星主（仅星主，强制 X-Recent-Auth）。 */
    @PostMapping("/{slug}/transfer-owner")
    public ResponseEntity<Void> transferOwner(
            @PathVariable String slug,
            @RequestHeader(value = "X-Recent-Auth", required = false) String recentAuthId,
            @RequestBody(required = false) Map<String, String> body) {
        galaxyMembershipService.transferOwnerWithReauth(
                CommunityAuthContext.requireUser(),
                CommunityAuthContext.requireSession(),
                recentAuthId,
                slug,
                body == null ? null : body.get("userId"));
        return ResponseEntity.noContent().build();
    }

    /** 主动邀请：搜索可邀请的星友候选人。 */
    @GetMapping("/{slug}/invite-candidates")
    public List<GalaxyInviteCandidateView> inviteCandidates(
            @PathVariable String slug,
            @RequestParam(value = "q", defaultValue = "") String query,
            @RequestParam(value = "limit", defaultValue = "10") int limit) {
        return galaxyService.searchInviteCandidates(
                CommunityAuthContext.requireUser(), slug, query, limit);
    }

    /** 主动邀请：星系邀请记录。 */
    @GetMapping("/{slug}/invites")
    public List<GalaxyInviteView> invites(
            @PathVariable String slug,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        return galaxyService.listInvitesForManager(CommunityAuthContext.requireUser(), slug, limit);
    }

    /** 主动邀请：站内定向邀请星友。 */
    @PostMapping("/{slug}/invites")
    public GalaxyInviteView createInvite(
            @PathVariable String slug,
            @RequestBody(required = false) Map<String, String> body) {
        return galaxyService.createDirectInvite(
                CommunityAuthContext.requireUser(),
                slug,
                body == null ? null : body.get("username"),
                body == null ? null : body.get("note"));
    }

    /** 主动邀请：生成站外邀请链接（LINK）。 */
    @PostMapping("/{slug}/invites/link")
    public GalaxyInviteView createLinkInvite(
            @PathVariable String slug,
            @Valid @RequestBody(required = false) CreateLinkInviteRequest body) {
        return galaxyService.createLinkInvite(
                CommunityAuthContext.requireUser(),
                slug,
                body == null ? null : body.maxUses(),
                body == null ? null : body.expiresInHours(),
                body == null ? null : body.note());
    }

    /** 主动邀请：撤销待处理邀请。 */
    @DeleteMapping("/{slug}/invites/{inviteId}")
    public ResponseEntity<Void> revokeInvite(
            @PathVariable String slug,
            @PathVariable String inviteId) {
        galaxyService.revokeInviteForManager(CommunityAuthContext.requireUser(), slug, inviteId);
        return ResponseEntity.noContent().build();
    }
}
