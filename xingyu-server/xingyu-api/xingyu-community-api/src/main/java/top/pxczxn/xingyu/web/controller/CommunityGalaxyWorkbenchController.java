package top.pxczxn.xingyu.web.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAnnouncement;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAuditLog;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyCollection;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyMemberBan;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyAuditService;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyContentDomainService;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyDirectoryService;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyMembershipService;
import top.pxczxn.xingyu.community.galaxy.service.GalaxyWorkbenchService;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class CommunityGalaxyWorkbenchController {

    private final GalaxyWorkbenchService workbenchService;
    private final GalaxyDirectoryService directoryService;
    private final GalaxyMembershipService membershipService;
    private final GalaxyContentDomainService contentDomainService;
    private final GalaxyAuditService auditService;

    @GetMapping("/me/galaxy-workbenches")
    public List<GalaxyWorkbenchService.WorkbenchSummary> listMyWorkbenches() {
        return workbenchService.listMyWorkbenches(CommunityAuthContext.requireUser());
    }

    @GetMapping("/galaxies/{slug}/workbench/overview")
    public GalaxyWorkbenchService.WorkbenchOverview overview(@PathVariable String slug) {
        return workbenchService.getOverview(CommunityAuthContext.requireUser(), slug);
    }

    @PostMapping("/galaxies/{slug}/pause")
    public ResponseEntity<Void> pause(
            @PathVariable String slug,
            @RequestBody(required = false) ReasonRequest body) {
        directoryService.pauseGalaxy(CommunityAuthContext.requireUser(), slug, body == null ? null : body.reason());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/galaxies/{slug}/resume")
    public ResponseEntity<Void> resume(@PathVariable String slug) {
        directoryService.resumeGalaxy(CommunityAuthContext.requireUser(), slug);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/galaxies/{slug}/dissolve")
    public ResponseEntity<Void> dissolve(
            @PathVariable String slug,
            @RequestHeader(value = "X-Recent-Auth", required = false) String recentAuthId,
            @RequestBody(required = false) ReasonRequest body) {
        directoryService.dissolveGalaxy(
                CommunityAuthContext.requireUser(),
                CommunityAuthContext.requireSession(),
                recentAuthId,
                slug,
                body == null ? null : body.reason());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/galaxies/{slug}/members/{userId}/role-v2")
    public ResponseEntity<Void> updateRoleV2(
            @PathVariable String slug,
            @PathVariable String userId,
            @Valid @RequestBody RoleRequest body) {
        membershipService.updateMemberRole(CommunityAuthContext.requireUser(), slug, userId, body.role());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/galaxies/{slug}/bans")
    public List<GalaxyMemberBan> listBans(
            @PathVariable String slug,
            @RequestParam(defaultValue = "50") int limit) {
        return membershipService.listBans(CommunityAuthContext.requireUser(), slug, limit);
    }

    @PostMapping("/galaxies/{slug}/bans")
    public GalaxyMemberBan banMember(
            @PathVariable String slug,
            @Valid @RequestBody BanMemberRequest body) {
        return membershipService.banMember(
                CommunityAuthContext.requireUser(),
                slug,
                body.userId(),
                body.reason(),
                body.durationDays());
    }

    @DeleteMapping("/galaxies/{slug}/bans/{userId}")
    public ResponseEntity<Void> unbanMember(
            @PathVariable String slug,
            @PathVariable String userId) {
        membershipService.unbanMember(CommunityAuthContext.requireUser(), slug, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/galaxies/{slug}/announcements")
    public List<GalaxyAnnouncement> listAnnouncements(
            @PathVariable String slug,
            @RequestParam(defaultValue = "20") int limit) {
        return contentDomainService.listAnnouncements(CommunityAuthContext.currentUser().orElse(null), slug, limit);
    }

    @PostMapping("/galaxies/{slug}/announcements")
    public GalaxyAnnouncement createAnnouncement(
            @PathVariable String slug,
            @Valid @RequestBody CreateAnnouncementRequest body) {
        return contentDomainService.createAnnouncement(
                CommunityAuthContext.requireUser(),
                slug,
                body.title(),
                body.body(),
                Boolean.TRUE.equals(body.pinned()),
                body.visibility());
    }

    @GetMapping("/galaxies/{slug}/collections")
    public List<GalaxyCollection> listCollections(
            @PathVariable String slug,
            @RequestParam(defaultValue = "20") int limit) {
        return contentDomainService.listCollections(CommunityAuthContext.currentUser().orElse(null), slug, limit);
    }

    @PostMapping("/galaxies/{slug}/collections")
    public GalaxyCollection createCollection(
            @PathVariable String slug,
            @Valid @RequestBody CreateCollectionRequest body) {
        return contentDomainService.createCollection(
                CommunityAuthContext.requireUser(),
                slug,
                body.title(),
                body.description(),
                body.visibility());
    }

    @PostMapping("/galaxies/{slug}/collections/{collectionId}/items")
    public ResponseEntity<Void> addCollectionItem(
            @PathVariable String slug,
            @PathVariable String collectionId,
            @Valid @RequestBody AddCollectionItemRequest body) {
        contentDomainService.addCollectionItem(
                CommunityAuthContext.requireUser(),
                slug,
                collectionId,
                body.objectType(),
                body.objectId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/galaxies/{slug}/content-submissions/{submissionId}/withdraw")
    public ResponseEntity<Void> withdrawSubmission(
            @PathVariable String slug,
            @PathVariable String submissionId) {
        contentDomainService.withdrawSubmission(CommunityAuthContext.requireUser(), slug, submissionId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/galaxies/{slug}/content/{contentId}/by-author")
    public ResponseEntity<Void> removeCuratedByAuthor(
            @PathVariable String slug,
            @PathVariable String contentId) {
        contentDomainService.removeCuratedContentByAuthor(CommunityAuthContext.requireUser(), slug, contentId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/galaxies/{slug}/audit-logs")
    public List<GalaxyAuditLog> listAuditLogs(
            @PathVariable String slug,
            @RequestParam(defaultValue = "50") int limit) {
        return auditService.listForMember(CommunityAuthContext.requireUser(), slug, limit);
    }

    @GetMapping("/articles/{articleId}/galaxies")
    public List<GalaxyView> articleGalaxies(@PathVariable String articleId) {
        return contentDomainService.listAffiliatedGalaxies("ARTICLE", articleId);
    }

    @GetMapping("/series/{seriesId}/galaxies")
    public List<GalaxyView> seriesGalaxies(@PathVariable String seriesId) {
        return contentDomainService.listAffiliatedGalaxies("SERIES", seriesId);
    }

    public record ReasonRequest(@Size(max = 300) String reason) {}

    public record RoleRequest(@NotBlank String role) {}

    public record BanMemberRequest(
            @NotBlank String userId,
            @NotBlank @Size(max = 200) String reason,
            Integer durationDays) {}

    public record CreateAnnouncementRequest(
            @NotBlank @Size(max = 120) String title,
            @NotBlank @Size(max = 4000) String body,
            Boolean pinned,
            String visibility) {}

    public record CreateCollectionRequest(
            @NotBlank @Size(max = 80) String title,
            @Size(max = 300) String description,
            String visibility) {}

    public record AddCollectionItemRequest(
            @NotBlank String objectType,
            @NotBlank String objectId) {}
}
