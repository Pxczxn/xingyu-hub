package top.pxczxn.xingyu.community.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;
import top.pxczxn.xingyu.community.dto.ObjectCountRow;
import top.pxczxn.xingyu.community.dto.GalaxyContentView;
import top.pxczxn.xingyu.community.dto.GalaxyContentSubmissionView;
import top.pxczxn.xingyu.community.dto.GalaxyCreationApplicationView;
import top.pxczxn.xingyu.community.dto.GalaxyCreationEligibilityView;
import top.pxczxn.xingyu.community.dto.GalaxyInviteCandidateView;
import top.pxczxn.xingyu.community.dto.GalaxyInviteView;
import top.pxczxn.xingyu.community.dto.GalaxyLinkInvitePreviewView;
import top.pxczxn.xingyu.community.dto.GalaxyJoinRequestView;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.entity.Article;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyContent;
import top.pxczxn.xingyu.community.entity.GalaxyContentSubmission;
import top.pxczxn.xingyu.community.entity.GalaxyCreationApplication;
import top.pxczxn.xingyu.community.entity.GalaxyInvite;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.entity.SearchDocument;
import top.pxczxn.xingyu.community.entity.Series;
import top.pxczxn.xingyu.community.mapper.ArticleMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.entity.GalaxyJoinRequest;
import top.pxczxn.xingyu.community.mapper.GalaxyCreationApplicationMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyInviteMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyJoinRequestMapper;
import top.pxczxn.xingyu.community.dto.GalaxyMemberView;
import top.pxczxn.xingyu.community.mapper.GalaxyContentMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentSubmissionMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.mapper.SearchDocumentMapper;
import top.pxczxn.xingyu.community.mapper.SeriesMapper;
import top.pxczxn.xingyu.community.support.ProfileSettingsSupport;
import top.pxczxn.xingyu.community.support.TokenSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class GalaxyService {

    private final GalaxyMapper galaxyMapper;
    private final GalaxyJoinRequestMapper joinRequestMapper;
    private final GalaxyMemberMapper memberMapper;
    private final GalaxyContentMapper contentMapper;
    private final GalaxyContentSubmissionMapper submissionMapper;
    private final GalaxyInviteMapper inviteMapper;
    private final GalaxyInviteStateHelper inviteStateHelper;
    private final GalaxyCreationApplicationMapper applicationMapper;
    private final ArticleMapper articleMapper;
    private final SeriesMapper seriesMapper;
    private final ArticleAccessService articleAccessService;
    private final CommunityProfileMapper profileMapper;
    private final SearchDocumentMapper searchDocumentMapper;
    private final ContentCoverService contentCoverService;
    private final HomeFeedEnrichmentService enrichmentService;
    private final NotificationService notificationService;

    public List<GalaxyView> list() {
        return toListViews(galaxyMapper.listAll());
    }

    /**
     * 星系详情：在公共视图之上填充 viewer 私有状态与详情专属聚合。
     * joined 每请求现查 {@code galaxy_member}（三态：游客 null）——
     * 严禁放入任何跨请求缓存；contentCount 为挂载内容计数。
     */
    public GalaxyView getBySlug(String slug) {
        Galaxy galaxy = requireGalaxy(slug);
        CommunityUser viewer = CommunityAuthContext.currentUser().orElse(null);
        GalaxyMember membership = viewer == null
                ? null
                : memberMapper.findByGalaxyAndUser(galaxy.getId(), viewer.getId());
        Boolean joined = viewer == null ? null : membership != null;
        String myRole = membership == null ? null : membership.getRole();
        Boolean pendingJoinRequest = viewer == null
                ? null
                : (membership == null && joinRequestMapper.findPending(galaxy.getId(), viewer.getId()) != null);
        return GalaxyView.builder()
                .id(galaxy.getId())
                .slug(galaxy.getSlug())
                .name(galaxy.getName())
                .official(Boolean.TRUE.equals(galaxy.getOfficial()))
                .joinMode(galaxy.getJoinMode())
                .description(galaxy.getDescription())
                .coverUrl(galaxy.getCoverUrl())
                .memberCount(memberMapper.countByGalaxyId(galaxy.getId()))
                .contentCount(contentMapper.countByGalaxyId(galaxy.getId()))
                .joined(joined)
                .myRole(myRole)
                .pendingJoinRequest(pendingJoinRequest)
                .build();
    }

    public List<GalaxyView> listMine(CommunityUser user) {
        List<String> galaxyIds = new ArrayList<>();
        for (GalaxyMember member : memberMapper.listByUserId(user.getId())) {
            if (member.getGalaxyId() != null && !galaxyIds.contains(member.getGalaxyId())) {
                galaxyIds.add(member.getGalaxyId());
            }
        }
        if (galaxyIds.isEmpty()) {
            return List.of();
        }
        Map<String, Galaxy> galaxies = new HashMap<>();
        for (Galaxy galaxy : galaxyMapper.selectBatchIds(galaxyIds)) {
            if (galaxy != null) {
                galaxies.putIfAbsent(galaxy.getId(), galaxy);
            }
        }
        List<Galaxy> ordered = new ArrayList<>();
        for (String galaxyId : galaxyIds) {
            Galaxy galaxy = galaxies.get(galaxyId);
            if (galaxy != null) {
                ordered.add(galaxy);
            }
        }
        return toListViews(ordered);
    }

    @Transactional
    public GalaxyView join(CommunityUser user, String slug) {
        Galaxy galaxy = requireGalaxy(slug);
        if ("APPROVAL".equalsIgnoreCase(galaxy.getJoinMode())) {
            throw new ContractException(ErrorCode.CONFLICT, "该星系需要申请加入");
        }
        return joinDirect(user, galaxy);
    }

    @Transactional
    public GalaxyJoinRequestView apply(CommunityUser user, String slug, Map<String, String> body) {
        Galaxy galaxy = requireGalaxy(slug);
        if (memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId()) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "已是星系成员");
        }
        if (!"APPROVAL".equalsIgnoreCase(galaxy.getJoinMode())) {
            joinDirect(user, galaxy);
            return GalaxyJoinRequestView.builder()
                    .id(null)
                    .galaxyId(galaxy.getId())
                    .galaxySlug(galaxy.getSlug())
                    .galaxyName(galaxy.getName())
                    .message(null)
                    .status("APPROVED")
                    .createdAt(Instant.now())
                    .build();
        }
        GalaxyJoinRequest pending = joinRequestMapper.findPending(galaxy.getId(), user.getId());
        if (pending != null) {
            return toJoinRequestView(pending, galaxy);
        }
        GalaxyJoinRequest request = new GalaxyJoinRequest();
        request.setId(TokenSupport.newId());
        request.setGalaxyId(galaxy.getId());
        request.setUserId(user.getId());
        request.setMessage(trimToNull(body == null ? null : body.get("message")));
        request.setStatus("PENDING");
        request.setCreatedAt(Instant.now());
        joinRequestMapper.insert(request);
        return toJoinRequestView(request, galaxy);
    }

    @Transactional
    public void approveJoinRequestForAdmin(String requestId) {
        GalaxyJoinRequest request = joinRequestMapper.selectById(requestId);
        if (request == null || !"PENDING".equals(request.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        Galaxy galaxy = galaxyMapper.selectById(request.getGalaxyId());
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (joinRequestMapper.transitionStatusIfPending(request.getId(), "APPROVED") == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }
        CommunityUser applicant = new CommunityUser();
        applicant.setId(request.getUserId());
        joinDirect(applicant, galaxy);
    }

    @Transactional
    public void rejectJoinRequestForAdmin(String requestId) {
        GalaxyJoinRequest request = joinRequestMapper.selectById(requestId);
        if (request == null || !"PENDING".equals(request.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (joinRequestMapper.transitionStatusIfPending(request.getId(), "REJECTED") == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }
    }

    public List<GalaxyJoinRequestView> listPendingJoinRequestsForAdmin(String galaxyId, int limit) {
        if (limit <= 0) {
            limit = 100;
        }
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        return toJoinRequestViews(joinRequestMapper.listPendingByGalaxy(galaxyId, limit), galaxy);
    }

    public List<GalaxyJoinRequestView> listPendingJoinRequestsForManager(
            CommunityUser user, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        int effective = limit <= 0 ? 50 : Math.min(limit, 100);
        return toJoinRequestViews(joinRequestMapper.listPendingByGalaxy(galaxy.getId(), effective), galaxy);
    }

    @Transactional
    public void approveJoinRequestForManager(CommunityUser user, String slug, String requestId) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyJoinRequest request = joinRequestMapper.selectById(requestId);
        if (request == null || !galaxy.getId().equals(request.getGalaxyId()) || !"PENDING".equals(request.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (joinRequestMapper.transitionStatusIfPending(request.getId(), "APPROVED") == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }
        CommunityUser applicant = new CommunityUser();
        applicant.setId(request.getUserId());
        joinDirect(applicant, galaxy);
        notificationService.notifyGalaxyEvent(
                request.getUserId(),
                user.getId(),
                "你的星系加入申请已通过",
                "你已加入星系「" + galaxy.getName() + "」");
    }

    @Transactional
    public void rejectJoinRequestForManager(CommunityUser user, String slug, String requestId, String reason) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyJoinRequest request = joinRequestMapper.selectById(requestId);
        if (request == null || !galaxy.getId().equals(request.getGalaxyId()) || !"PENDING".equals(request.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (joinRequestMapper.transitionStatusIfPending(request.getId(), "REJECTED") == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }
        String trimmed = trimToNull(reason);
        String body = trimmed == null
                ? "你申请加入星系「" + galaxy.getName() + "」未通过审核"
                : "你申请加入星系「" + galaxy.getName() + "」未通过审核：" + trimmed;
        notificationService.notifyGalaxyEvent(
                request.getUserId(),
                user.getId(),
                "你的星系加入申请未通过",
                body);
    }

    /**
     * 自主退出星系（Galaxy Membership Closure，2026-10-10）。
     *
     * <p>语义（以真实模型为准，不虚构契约）：
     * <ul>
     *   <li>非成员（含从未加入与已退出后重复退出）→ 404，与 requireMember 风格一致；</li>
     *   <li>非 MEMBER 角色（当前代码不存在赋值路径，但 role 列预留 MEMBER/ADMIN）
     *       → 409：管理/所有类角色不得自主退出，须先转让或由平台处置——
     *       未来引入 ADMIN/OWNER 角色时该守卫自动生效；</li>
     *   <li>成员行物理删除（uk galaxy_id+user_id 保证单行），memberCount 为实时
     *       COUNT(*)，无需补偿；galaxy_join_request 历史不清理，重新加入走既有
     *       OPEN 直入 / APPROVAL 申请链路，joined_at 为重新加入时间。</li>
     * </ul>
     */
    @Transactional
    public void leave(CommunityUser user, String slug) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "你不是该星系成员");
        }
        if (!"MEMBER".equals(member.getRole())) {
            throw new ContractException(ErrorCode.CONFLICT, "管理角色不能直接退出星系");
        }
        memberMapper.deleteById(member.getId());
    }

    private GalaxyView joinDirect(CommunityUser user, Galaxy galaxy) {
        if (memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId()) != null) {
            return toView(galaxy);
        }
        GalaxyMember member = new GalaxyMember();
        member.setId(TokenSupport.newId());
        member.setGalaxyId(galaxy.getId());
        member.setUserId(user.getId());
        member.setRole("MEMBER");
        member.setJoinedAt(Instant.now());
        memberMapper.insert(member);
        return toView(galaxy);
    }

    public List<GalaxyMemberView> listMembers(String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        if (limit <= 0) {
            limit = 50;
        }
        List<GalaxyMember> members = memberMapper.listByGalaxyId(galaxy.getId(), limit);
        if (members.isEmpty()) {
            return List.of();
        }
        Map<String, CommunityProfile> profiles = new HashMap<>();
        List<String> userIds = members.stream().map(GalaxyMember::getUserId).distinct().toList();
        if (!userIds.isEmpty()) {
            for (CommunityProfile profile : profileMapper.findByUserIds(userIds)) {
                profiles.putIfAbsent(profile.getUserId(), profile);
            }
        }
        return members.stream()
                .map(member -> toMemberView(member, profiles.get(member.getUserId())))
                .toList();
    }

    /**
     * 星系内容列表（Galaxy Content Contract，2026-10-10 Phase 4.2）。
     *
     * <p>ContentSummary 形状的填充全部走批量：一类一批查活文档
     * （{@code findLiveByTypeAndIds}，removed_at IS NULL——被治理隐藏的内容
     * 自动从星系消失，不再返回）；cover 复用 {@link ContentCoverService}；
     * authorName 复用 {@link HomeFeedEnrichmentService#enrich} 的批量
     * Presentation（viewer 传 null：内容行是静态展示，无 viewer 态）。
     * 文档缺失（未入索引/已下架）的挂载行不产生视图。
     */
    public List<GalaxyContentView> listContent(String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        if (limit <= 0) {
            limit = 20;
        }
        List<GalaxyContent> rows = contentMapper.listByGalaxyId(galaxy.getId(), limit);
        if (rows.isEmpty()) {
            return List.of();
        }

        // 一类一批取活文档（removed_at IS NULL）
        Map<String, List<String>> idsByType = new java.util.LinkedHashMap<>();
        for (GalaxyContent row : rows) {
            idsByType.computeIfAbsent(row.getObjectType(), k -> new java.util.ArrayList<>())
                    .add(row.getObjectId());
        }
        Map<String, SearchDocument> liveDocs = new java.util.HashMap<>();
        for (Map.Entry<String, List<String>> entry : idsByType.entrySet()) {
            for (SearchDocument doc : searchDocumentMapper.findLiveByTypeAndIds(
                    entry.getKey(), entry.getValue())) {
                liveDocs.put(HomeFeedEnrichmentService.key(doc.getObjectType(), doc.getObjectId()), doc);
            }
        }

        Map<String, String> covers = contentCoverService.resolveDocumentCovers(liveDocs.values());

        // 批量补 authorName（viewer=null：静态展示，无 viewer 态）
        List<HomeFeedEnrichmentService.FeedObject> refs = rows.stream()
                .map(row -> new HomeFeedEnrichmentService.FeedObject(
                        row.getObjectType(), row.getObjectId()))
                .toList();
        Map<String, HomeFeedEnrichmentService.Presentation> presentations =
                enrichmentService.enrich(refs, null);

        List<GalaxyContentView> views = new java.util.ArrayList<>();
        for (GalaxyContent row : rows) {
            SearchDocument doc = liveDocs.get(
                    HomeFeedEnrichmentService.key(row.getObjectType(), row.getObjectId()));
            if (doc == null) {
                // 未入索引或已下架：挂载前提失效，不产生视图（下架联动）
                continue;
            }
            HomeFeedEnrichmentService.Presentation presentation = presentations.get(
                    HomeFeedEnrichmentService.key(row.getObjectType(), row.getObjectId()));
            views.add(GalaxyContentView.builder()
                    .id(row.getId())
                    .objectType(row.getObjectType())
                    .objectId(row.getObjectId())
                    .title(doc.getTitle())
                    .summary(doc.getSummary())
                    .cover("ARTICLE".equals(doc.getObjectType()) ? covers.get(doc.getObjectId()) : null)
                    .authorName(presentation == null ? null : presentation.authorName())
                    .updatedAt(doc.getIndexedAt())
                    .pinned(Boolean.TRUE.equals(row.getPinned()))
                    .build());
        }
        return views;
    }

    @Transactional
    public GalaxyContentView addContentForAdmin(String galaxyId, String objectType, String objectId, boolean pinned) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        // 必须是活文档（removed_at IS NULL）：被治理下架的内容不得通过策展
        // 入口重新挂回星系（旧 findByObject 不看 removed_at，等于给下架内容
        // 留了重公开后门——尽管列表读取会过滤，语义上必须在入口拒绝）。
        if (searchDocumentMapper.findLiveByTypeAndIds(objectType, List.of(objectId)).isEmpty()) {
            throw new ContractException(ErrorCode.NOT_FOUND, "内容不存在或已下架");
        }
        GalaxyContent content = new GalaxyContent();
        content.setId(TokenSupport.newId());
        content.setGalaxyId(galaxyId);
        content.setObjectType(objectType);
        content.setObjectId(objectId);
        content.setPinned(pinned);
        content.setCreatedAt(Instant.now());
        contentMapper.insert(content);
        return toContentView(content);
    }

    @Transactional
    public void removeContentForAdmin(String contentId) {
        GalaxyContent content = contentMapper.selectById(contentId);
        if (content == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        contentMapper.deleteById(contentId);
    }

    @Transactional
    public GalaxyContentView updateContentPinForManager(
            CommunityUser user, String slug, String contentId, boolean pinned) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyContent content = contentMapper.selectById(contentId);
        if (content == null || !galaxy.getId().equals(content.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        content.setPinned(pinned);
        contentMapper.updateById(content);
        return toContentView(content);
    }

    @Transactional
    public void removeContentForManager(CommunityUser user, String slug, String contentId) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyContent content = contentMapper.selectById(contentId);
        if (content == null || !galaxy.getId().equals(content.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        contentMapper.deleteById(contentId);
    }

    // ------------------------------------------------------------------
    // 星系内容推荐（Galaxy Content Contribution，V054）
    // ------------------------------------------------------------------

    /**
     * 成员推荐自己的作品。
     *
     * <p>三条判据都复用既有权威，不新增平行判断：成员身份 → galaxy_member；
     * 作品归属 → article.owner_id；已公开发布 → {@link ArticleAccessService#findReadable}
     * 以游客身份可读（published_revision + ACTIVE + NORMAL + visibility=PUBLIC 的统一出口）。
     *
     * <p>刻意不在此处查 search_document：索引是异步的（5s 轮询），作者刚发布就
     * 来推荐会被"未入索引"误伤。最终上架那一刻由 approve 用活文档守门。
     */
    @Transactional
    public GalaxyContentSubmissionView submitContent(CommunityUser user, String slug, Map<String, String> body) {
        Galaxy galaxy = requireGalaxy(slug);
        requireMember(galaxy, user);
        String objectType = trimToNull(body == null ? null : body.get("objectType"));
        String objectId = trimToNull(body == null ? null : body.get("objectId"));
        if (objectType == null || objectId == null) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "作品类型与作品 id 不能为空");
        }
        String type = objectType.toUpperCase();
        if ("ARTICLE".equals(type)) {
            Article article = articleMapper.selectById(objectId);
            if (article == null || !user.getId().equals(article.getOwnerId())) {
                throw new ContractException(ErrorCode.NOT_FOUND, "作品不存在或不属于你");
            }
            if (articleAccessService.findReadable(objectId, null) == null) {
                throw new ContractException(ErrorCode.CONFLICT, "只有已公开发布的文章可以推荐");
            }
        } else if ("SERIES".equals(type)) {
            Series series = seriesMapper.selectById(objectId);
            if (series == null || !user.getId().equals(series.getOwnerId())) {
                throw new ContractException(ErrorCode.NOT_FOUND, "星册不存在或不属于你");
            }
            if (!"ACTIVE".equalsIgnoreCase(series.getStatus())) {
                throw new ContractException(ErrorCode.CONFLICT, "只有已公开的星册可以推荐");
            }
        } else {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "当前只支持推荐文章或星册");
        }
        if (contentMapper.findByGalaxyAndObject(galaxy.getId(), type, objectId) != null
                || submissionMapper.findApproved(galaxy.getId(), type, objectId) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "该作品已在星系内容中");
        }
        GalaxyContentSubmission pending =
                submissionMapper.findPending(galaxy.getId(), user.getId(), type, objectId);
        if (pending != null) {
            // 幂等：同一作品重复提交返回既有申请，不会堆出第二条待审记录
            return toSubmissionViews(List.of(pending), galaxy).get(0);
        }
        String note = trimToNull(body == null ? null : body.get("note"));
        if (note != null && note.length() > 500) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "推荐说明不能超过 500 字");
        }
        GalaxyContentSubmission submission = new GalaxyContentSubmission();
        submission.setId(TokenSupport.newId());
        submission.setGalaxyId(galaxy.getId());
        submission.setSubmitterId(user.getId());
        submission.setObjectType(type);
        submission.setObjectId(objectId);
        submission.setNote(note);
        submission.setStatus("PENDING");
        submission.setCreatedAt(Instant.now());
        submissionMapper.insert(submission);
        return toSubmissionViews(List.of(submission), galaxy).get(0);
    }

    /** 成员视角：我在该星系的推荐记录（含审核状态与拒绝理由）。 */
    public List<GalaxyContentSubmissionView> listMyContentSubmissions(CommunityUser user, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        requireMember(galaxy, user);
        int effective = limit <= 0 ? 20 : Math.min(limit, 100);
        return toSubmissionViews(
                submissionMapper.listBySubmitter(galaxy.getId(), user.getId(), effective), galaxy);
    }

    /** 管理端：某星系待审推荐（按提交时间正序，先到先审）。 */
    public List<GalaxyContentSubmissionView> listPendingContentSubmissionsForAdmin(String galaxyId, int limit) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        int effective = limit <= 0 ? 50 : Math.min(limit, 200);
        return toSubmissionViews(
                submissionMapper.listByGalaxyAndStatus(galaxyId, "PENDING", effective), galaxy);
    }

    /**
     * 审核通过：把作品挂进 galaxy_content（同一事务），并把推荐置为 APPROVED。
     *
     * <p>上架前用活文档守门，判据与 {@link #addContentForAdmin} 完全一致：
     * 被治理下架的内容不得通过推荐入口重新挂回星系。
     * 已挂载时只更新推荐状态，不产生第二条内容行。
     */
    @Transactional
    public void approveContentSubmissionForAdmin(String submissionId, String operatorId) {
        GalaxyContentSubmission submission = requirePendingSubmission(submissionId);
        if (searchDocumentMapper.findLiveByTypeAndIds(
                submission.getObjectType(), List.of(submission.getObjectId())).isEmpty()) {
            throw new ContractException(ErrorCode.CONFLICT, "作品已下架或不可公开，无法上架");
        }
        if (contentMapper.findByGalaxyAndObject(
                submission.getGalaxyId(), submission.getObjectType(), submission.getObjectId()) == null) {
            GalaxyContent content = new GalaxyContent();
            content.setId(TokenSupport.newId());
            content.setGalaxyId(submission.getGalaxyId());
            content.setObjectType(submission.getObjectType());
            content.setObjectId(submission.getObjectId());
            content.setPinned(false);
            content.setCreatedAt(Instant.now());
            contentMapper.insert(content);
        }
        if (submissionMapper.approveIfPending(submission.getId(), operatorId, Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该推荐已处理，请刷新后重试");
        }
    }

    /** 审核拒绝：必须给理由（作者要能从状态里知道为什么被拒），不改动 galaxy_content。 */
    @Transactional
    public void rejectContentSubmissionForAdmin(String submissionId, String reason, String operatorId) {
        GalaxyContentSubmission submission = requirePendingSubmission(submissionId);
        String trimmed = trimToNull(reason);
        if (trimmed == null) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "请填写拒绝理由");
        }
        if (trimmed.length() > 200) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "拒绝理由不能超过 200 字");
        }
        if (submissionMapper.rejectIfPending(submission.getId(), trimmed, operatorId, Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该推荐已处理，请刷新后重试");
        }
    }

    public List<GalaxyContentSubmissionView> listPendingContentSubmissionsForManager(
            CommunityUser user, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        int effective = limit <= 0 ? 50 : Math.min(limit, 200);
        return toSubmissionViews(
                submissionMapper.listByGalaxyAndStatus(galaxy.getId(), "PENDING", effective), galaxy);
    }

    @Transactional
    public void approveContentSubmissionForManager(CommunityUser user, String slug, String submissionId) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyContentSubmission submission = requirePendingSubmission(submissionId);
        if (!galaxy.getId().equals(submission.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        approveContentSubmissionForAdmin(submissionId, user.getId());
        notificationService.notifyGalaxyEvent(
                submission.getSubmitterId(),
                user.getId(),
                "你推荐的作品已上架星系",
                "你向星系「" + galaxy.getName() + "」推荐的作品已审核通过");
    }

    @Transactional
    public void rejectContentSubmissionForManager(
            CommunityUser user, String slug, String submissionId, String reason) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyContentSubmission submission = requirePendingSubmission(submissionId);
        if (!galaxy.getId().equals(submission.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        rejectContentSubmissionForAdmin(submissionId, reason, user.getId());
        notificationService.notifyGalaxyEvent(
                submission.getSubmitterId(),
                user.getId(),
                "你推荐的作品未通过星系审核",
                "你向星系「" + galaxy.getName() + "」推荐的作品未通过审核：" + trimToNull(reason));
    }

    private void requireMember(Galaxy galaxy, CommunityUser user) {
        if (memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId()) == null) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "只有星系成员可以推荐作品");
        }
    }

    private GalaxyMember requireManager(Galaxy galaxy, CommunityUser user) {
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null
                || (!"OWNER".equalsIgnoreCase(member.getRole())
                        && !"ADMIN".equalsIgnoreCase(member.getRole()))) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "只有星系管理者可以执行此操作");
        }
        return member;
    }

    private GalaxyMember requireOwner(Galaxy galaxy, CommunityUser user) {
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null || !"OWNER".equalsIgnoreCase(member.getRole())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "只有星主可以执行此操作");
        }
        return member;
    }

    // ------------------------------------------------------------------
    // 成员治理（角色变更 / 移除成员 / 转让星主）
    // ------------------------------------------------------------------

    @Transactional
    public void updateMemberRoleForOwner(
            CommunityUser user, String slug, String targetUserId, String newRole) {
        Galaxy galaxy = requireGalaxy(slug);
        requireOwner(galaxy, user);
        if (user.getId().equals(targetUserId)) {
            throw new ContractException(ErrorCode.CONFLICT, "不能修改自己的角色");
        }
        String normalized = trimRequired(newRole, "role").toUpperCase();
        if (!"ADMIN".equals(normalized) && !"MEMBER".equals(normalized)) {
            throw new FieldContractException("role", "角色仅支持 ADMIN 或 MEMBER");
        }
        GalaxyMember target = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (target == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "该星友不是星系成员");
        }
        target.setRole(normalized);
        memberMapper.updateById(target);
        notificationService.notifyGalaxyEvent(
                targetUserId,
                user.getId(),
                "你的星系角色已变更",
                "你在星系「" + galaxy.getName() + "」中的角色已调整为"
                        + ("ADMIN".equals(normalized) ? "管理员" : "普通成员"));
    }

    @Transactional
    public void removeMemberForManager(CommunityUser user, String slug, String targetUserId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember actor = requireManager(galaxy, user);
        if (user.getId().equals(targetUserId)) {
            throw new ContractException(ErrorCode.CONFLICT, "不能移出自己，请使用退出星系");
        }
        GalaxyMember target = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (target == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "该星友不是星系成员");
        }
        if ("OWNER".equalsIgnoreCase(target.getRole())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "不能移出星主");
        }
        if (!"OWNER".equalsIgnoreCase(actor.getRole()) && "ADMIN".equalsIgnoreCase(target.getRole())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "管理员不能移出其他管理员");
        }
        memberMapper.deleteById(target.getId());
        notificationService.notifyGalaxyEvent(
                targetUserId,
                user.getId(),
                "你已被移出星系",
                "你已被移出星系「" + galaxy.getName() + "」");
    }

    @Transactional
    public void transferOwner(CommunityUser user, String slug, String targetUserId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember currentOwner = requireOwner(galaxy, user);
        if (user.getId().equals(targetUserId)) {
            throw new ContractException(ErrorCode.CONFLICT, "不能转让给自己");
        }
        GalaxyMember target = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (target == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "目标星友不是该星系成员");
        }
        target.setRole("OWNER");
        memberMapper.updateById(target);
        currentOwner.setRole("ADMIN");
        memberMapper.updateById(currentOwner);
        notificationService.notifyGalaxyEvent(
                targetUserId,
                user.getId(),
                "你已成为星系新星主",
                "你已接任星系「" + galaxy.getName() + "」的星主");
    }

    // ------------------------------------------------------------------
    // 站内定向邀请（预留 LINK 站外链接扩展位）
    // ------------------------------------------------------------------

    public List<GalaxyInviteCandidateView> searchInviteCandidates(
            CommunityUser user, String slug, String query, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        String trimmed = trimToNull(query);
        if (trimmed == null) {
            return List.of();
        }
        int effective = limit <= 0 ? 10 : Math.min(limit, 20);
        List<CommunityProfile> candidates =
                profileMapper.searchDiscoverableByLatest(trimmed, effective * 2);
        List<GalaxyInviteCandidateView> results = new ArrayList<>();
        for (CommunityProfile profile : candidates) {
            if (memberMapper.findByGalaxyAndUser(galaxy.getId(), profile.getUserId()) != null) {
                continue;
            }
            results.add(GalaxyInviteCandidateView.builder()
                    .userId(profile.getUserId())
                    .username(profile.getUsername())
                    .displayName(profile.getDisplayName())
                    .avatar(ProfileSettingsSupport.resolveAvatar(profile))
                    .build());
            if (results.size() >= effective) {
                break;
            }
        }
        return results;
    }

    @Transactional
    public GalaxyInviteView createDirectInvite(
            CommunityUser user, String slug, String targetUsername, String note) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        String username = trimRequired(targetUsername, "username");
        CommunityProfile targetProfile = profileMapper.findByUsername(username);
        if (targetProfile == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "目标星友不存在");
        }
        if (memberMapper.findByGalaxyAndUser(galaxy.getId(), targetProfile.getUserId()) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "该星友已是星系成员");
        }
        GalaxyInvite existing = inviteMapper.findPendingDirect(galaxy.getId(), targetProfile.getUserId());
        if (existing != null) {
            return toInviteViews(List.of(existing), Map.of(galaxy.getId(), galaxy)).get(0);
        }
        String trimmedNote = trimToNull(note);
        if (trimmedNote != null && trimmedNote.length() > 300) {
            throw new FieldContractException("note", "邀请附言不能超过 300 字");
        }
        GalaxyInvite invite = new GalaxyInvite();
        invite.setId(TokenSupport.newId());
        invite.setGalaxyId(galaxy.getId());
        invite.setInviterId(user.getId());
        invite.setInviteType("DIRECT");
        invite.setInviteeUserId(targetProfile.getUserId());
        invite.setNote(trimmedNote);
        invite.setMaxUses(1);
        invite.setUsedCount(0);
        invite.setStatus("PENDING");
        invite.setCreatedAt(Instant.now());
        inviteMapper.insert(invite);

        String body = trimmedNote == null
                ? "邀请你加入星系「" + galaxy.getName() + "」"
                : "邀请你加入星系「" + galaxy.getName() + "」：" + trimmedNote;
        notificationService.notifyGalaxyEvent(
                targetProfile.getUserId(),
                user.getId(),
                "收到星系加入邀请",
                body);
        return toInviteViews(List.of(invite), Map.of(galaxy.getId(), galaxy)).get(0);
    }

    public List<GalaxyInviteView> listInvitesForManager(CommunityUser user, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        int effective = limit <= 0 ? 50 : Math.min(limit, 100);
        return toInviteViews(
                inviteMapper.listByGalaxy(galaxy.getId(), effective),
                Map.of(galaxy.getId(), galaxy));
    }

    @Transactional
    public void revokeInviteForManager(CommunityUser user, String slug, String inviteId) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        GalaxyInvite invite = inviteMapper.selectById(inviteId);
        if (invite == null || !galaxy.getId().equals(invite.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!"PENDING".equals(invite.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "该邀请已处理，无法撤销");
        }
        if (inviteMapper.transitionStatusIfPending(invite.getId(), "REVOKED", Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该邀请已处理，无法撤销");
        }
    }

    /** 主动邀请：生成站外邀请链接（LINK）。 */
    @Transactional
    public GalaxyInviteView createLinkInvite(
            CommunityUser user,
            String slug,
            Integer maxUses,
            Integer expiresInHours,
            String note) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        int effectiveMaxUses = maxUses == null ? 10 : Math.max(1, Math.min(maxUses, 200));
        int effectiveHours = expiresInHours == null ? 168 : Math.max(1, Math.min(expiresInHours, 720));
        Instant now = Instant.now();

        GalaxyInvite invite = new GalaxyInvite();
        invite.setId(TokenSupport.newId());
        invite.setGalaxyId(galaxy.getId());
        invite.setInviterId(user.getId());
        invite.setInviteType("LINK");
        invite.setToken(TokenSupport.newVerificationToken());
        invite.setNote(trimToNull(note));
        invite.setMaxUses(effectiveMaxUses);
        invite.setUsedCount(0);
        invite.setStatus("PENDING");
        invite.setExpiresAt(now.plus(effectiveHours, ChronoUnit.HOURS));
        invite.setCreatedAt(now);
        inviteMapper.insert(invite);

        return toInviteViews(List.of(invite), Map.of(galaxy.getId(), galaxy)).get(0);
    }

    /** 公开预览站外邀请链接（游客可用）。 */
    public GalaxyLinkInvitePreviewView previewLinkInvite(CommunityUser viewer, String token) {
        String trimmed = trimToNull(token);
        if (trimmed == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请链接不存在");
        }
        GalaxyInvite invite = inviteMapper.findLinkByToken(trimmed);
        if (invite == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请链接不存在");
        }
        Galaxy galaxy = galaxyMapper.selectById(invite.getGalaxyId());
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        Instant now = Instant.now();
        String effectiveStatus = invite.getStatus();
        if ("PENDING".equals(effectiveStatus)
                && invite.getExpiresAt() != null
                && invite.getExpiresAt().isBefore(now)) {
            inviteStateHelper.markExpired(invite.getId(), now);
            effectiveStatus = "EXPIRED";
        }
        int maxUses = invite.getMaxUses() == null ? 1 : invite.getMaxUses();
        int usedCount = invite.getUsedCount() == null ? 0 : invite.getUsedCount();
        boolean usable = "PENDING".equals(effectiveStatus) && usedCount < maxUses;
        boolean alreadyMember = viewer != null
                && memberMapper.findByGalaxyAndUser(galaxy.getId(), viewer.getId()) != null;
        long memberCount = memberMapper.countByGalaxyId(galaxy.getId());
        CommunityProfile inviterProfile = profileMapper.findByUserId(invite.getInviterId());
        String inviterName = inviterProfile == null
                ? "星系管理员"
                : (trimToNull(inviterProfile.getDisplayName()) != null
                        ? trimToNull(inviterProfile.getDisplayName())
                        : (trimToNull(inviterProfile.getUsername()) != null
                                ? trimToNull(inviterProfile.getUsername())
                                : "星系管理员"));

        return GalaxyLinkInvitePreviewView.builder()
                .inviteId(invite.getId())
                .galaxyId(galaxy.getId())
                .galaxySlug(galaxy.getSlug())
                .galaxyName(galaxy.getName())
                .galaxyDescription(galaxy.getDescription())
                .galaxyCoverUrl(galaxy.getCoverUrl())
                .official(Boolean.TRUE.equals(galaxy.getOfficial()))
                .memberCount(memberCount)
                .inviterName(inviterName)
                .note(invite.getNote())
                .status(effectiveStatus)
                .maxUses(maxUses)
                .usedCount(usedCount)
                .expiresAt(invite.getExpiresAt())
                .usable(usable)
                .alreadyMember(alreadyMember)
                .build();
    }

    /** 兑换站外邀请链接并加入星系。 */
    @Transactional
    public GalaxyView acceptLinkInvite(CommunityUser user, String token) {
        String trimmed = trimToNull(token);
        if (trimmed == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请链接不存在");
        }
        GalaxyInvite invite = inviteMapper.findLinkByToken(trimmed);
        if (invite == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请链接不存在");
        }
        Galaxy galaxy = galaxyMapper.selectById(invite.getGalaxyId());
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        if (memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId()) != null) {
            return joinDirect(user, galaxy);
        }
        Instant now = Instant.now();
        if ("PENDING".equals(invite.getStatus())
                && invite.getExpiresAt() != null
                && invite.getExpiresAt().isBefore(now)) {
            inviteStateHelper.markExpired(invite.getId(), now);
            throw new ContractException(ErrorCode.CONFLICT, "该邀请链接已过期");
        }
        if (inviteMapper.consumeLinkUseIfAvailable(invite.getId(), now) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "邀请链接已失效或已达使用上限");
        }
        return joinDirect(user, galaxy);
    }

    public List<GalaxyInviteView> listMyPendingInvites(CommunityUser user, int limit) {
        int effective = limit <= 0 ? 20 : Math.min(limit, 50);
        List<GalaxyInvite> rows = inviteMapper.listPendingForInvitee(user.getId(), effective);
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> galaxyIds = rows.stream().map(GalaxyInvite::getGalaxyId).distinct().toList();
        Map<String, Galaxy> galaxies = new HashMap<>();
        for (Galaxy g : galaxyMapper.selectBatchIds(galaxyIds)) {
            if (g != null) galaxies.putIfAbsent(g.getId(), g);
        }
        return toInviteViews(rows, galaxies);
    }

    @Transactional
    public GalaxyView acceptInvite(CommunityUser user, String inviteId) {
        GalaxyInvite invite = inviteMapper.selectById(inviteId);
        if (invite == null || !user.getId().equals(invite.getInviteeUserId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!"PENDING".equals(invite.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "该邀请已失效");
        }
        Instant now = Instant.now();
        if (invite.getExpiresAt() != null && invite.getExpiresAt().isBefore(now)) {
            inviteStateHelper.markExpired(invite.getId(), now);
            throw new ContractException(ErrorCode.CONFLICT, "该邀请已过期");
        }
        Galaxy galaxy = galaxyMapper.selectById(invite.getGalaxyId());
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (inviteMapper.acceptDirectIfPending(invite.getId(), now) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "邀请状态已变更，请刷新后重试");
        }
        return joinDirect(user, galaxy);
    }

    @Transactional
    public void declineInvite(CommunityUser user, String inviteId) {
        GalaxyInvite invite = inviteMapper.selectById(inviteId);
        if (invite == null || !user.getId().equals(invite.getInviteeUserId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!"PENDING".equals(invite.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "该邀请已失效");
        }
        if (inviteMapper.transitionStatusIfPending(invite.getId(), "DECLINED", Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "邀请状态已变更，请刷新后重试");
        }
    }

    // ------------------------------------------------------------------
    // 社区建系申请（有条件的普通星友提交 + 平台后台审批）
    // ------------------------------------------------------------------

    private static final int REQUIRED_PUBLISHED_ARTICLES_FOR_GALAXY = 1;

    public GalaxyCreationEligibilityView getCreationEligibility(CommunityUser user) {
        long publishedCount = articleMapper.countPublishedByOwner(user.getId());
        boolean eligible = publishedCount >= REQUIRED_PUBLISHED_ARTICLES_FOR_GALAXY;
        return GalaxyCreationEligibilityView.builder()
                .eligible(eligible)
                .publishedArticleCount(publishedCount)
                .requiredPublishedArticles(REQUIRED_PUBLISHED_ARTICLES_FOR_GALAXY)
                .reason(eligible ? null : "至少公开发布 " + REQUIRED_PUBLISHED_ARTICLES_FOR_GALAXY + " 篇文章后可申请创建星系")
                .build();
    }

    @Transactional
    public GalaxyCreationApplicationView submitCreationApplication(
            CommunityUser user, Map<String, Object> body) {
        GalaxyCreationEligibilityView eligibility = getCreationEligibility(user);
        if (!eligibility.eligible()) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, eligibility.reason());
        }
        if (body == null) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "请填写建系申请信息");
        }
        String name = trimRequired(String.valueOf(body.getOrDefault("name", "")), "name");
        if (name.length() > 64) {
            throw new FieldContractException("name", "星系名称不能超过 64 字");
        }
        String slug = trimRequired(String.valueOf(body.getOrDefault("slug", "")), "slug").toLowerCase();
        if (!slug.matches("^[a-z0-9]+(?:-[a-z0-9]+)*$") || slug.length() > 64) {
            throw new FieldContractException("slug", "星系别名仅支持小写字母、数字和连字符");
        }
        if (galaxyMapper.findBySlug(slug) != null || applicationMapper.findPendingBySlug(slug) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "该星系别名已被占用或正在审核中");
        }
        String reason = trimRequired(String.valueOf(body.getOrDefault("reason", "")), "reason");
        if (reason.length() > 500) {
            throw new FieldContractException("reason", "申请理由不能超过 500 字");
        }
        String description = body.get("description") == null
                ? null
                : trimToNull(String.valueOf(body.get("description")));
        if (description != null && description.length() > 512) {
            throw new FieldContractException("description", "简介不能超过 512 字");
        }
        String coverUrl = body.get("coverUrl") == null
                ? null
                : trimToNull(String.valueOf(body.get("coverUrl")));
        String joinMode = body.get("joinMode") == null
                ? "OPEN"
                : String.valueOf(body.get("joinMode")).trim().toUpperCase();
        if (!"OPEN".equals(joinMode) && !"APPROVAL".equals(joinMode)) {
            throw new FieldContractException("joinMode", "入群模式无效");
        }

        GalaxyCreationApplication app = new GalaxyCreationApplication();
        app.setId(TokenSupport.newId());
        app.setApplicantId(user.getId());
        app.setName(name);
        app.setSlug(slug);
        app.setDescription(description);
        app.setCoverUrl(coverUrl);
        app.setJoinMode(joinMode);
        app.setReason(reason);
        app.setStatus("PENDING");
        app.setCreatedAt(Instant.now());
        applicationMapper.insert(app);
        return toApplicationViews(List.of(app)).get(0);
    }

    public List<GalaxyCreationApplicationView> listMyCreationApplications(CommunityUser user, int limit) {
        int effective = limit <= 0 ? 20 : Math.min(limit, 50);
        return toApplicationViews(applicationMapper.listByApplicant(user.getId(), effective));
    }

    public List<GalaxyCreationApplicationView> listPendingCreationApplicationsForAdmin(int limit) {
        int effective = limit <= 0 ? 50 : Math.min(limit, 200);
        return toApplicationViews(applicationMapper.listByStatus("PENDING", effective));
    }

    @Transactional
    public void approveCreationApplicationForAdmin(String applicationId, String operatorId) {
        GalaxyCreationApplication app = applicationMapper.selectById(applicationId);
        if (app == null || !"PENDING".equals(app.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (galaxyMapper.findBySlug(app.getSlug()) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "星系别名已被占用");
        }
        String newGalaxyId = TokenSupport.newId();
        if (applicationMapper.approveIfPending(app.getId(), newGalaxyId, operatorId, Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }
        Galaxy galaxy = new Galaxy();
        galaxy.setId(newGalaxyId);
        galaxy.setSeedKey(app.getSlug());
        galaxy.setSlug(app.getSlug());
        galaxy.setName(app.getName());
        galaxy.setOfficial(false);
        galaxy.setDescription(app.getDescription());
        galaxy.setCoverUrl(app.getCoverUrl());
        galaxy.setJoinMode(app.getJoinMode());
        galaxyMapper.insert(galaxy);

        GalaxyMember owner = new GalaxyMember();
        owner.setId(TokenSupport.newId());
        owner.setGalaxyId(galaxy.getId());
        owner.setUserId(app.getApplicantId());
        owner.setRole("OWNER");
        owner.setJoinedAt(Instant.now());
        memberMapper.insert(owner);

        notificationService.notifyGalaxyEvent(
                app.getApplicantId(),
                null,
                "你的建系申请已通过",
                "你申请创建的星系「" + galaxy.getName() + "」已开通，你已成为星主");
    }

    @Transactional
    public void rejectCreationApplicationForAdmin(
            String applicationId, String reason, String operatorId) {
        GalaxyCreationApplication app = applicationMapper.selectById(applicationId);
        if (app == null || !"PENDING".equals(app.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        String trimmed = trimRequired(reason, "reason");
        if (trimmed.length() > 200) {
            throw new FieldContractException("reason", "拒绝理由不能超过 200 字");
        }
        if (applicationMapper.rejectIfPending(app.getId(), trimmed, operatorId, Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "该申请已处理，请刷新后重试");
        }

        notificationService.notifyGalaxyEvent(
                app.getApplicantId(),
                null,
                "你的建系申请未通过",
                "你申请创建的星系「" + app.getName() + "」未通过审核：" + trimmed);
    }

    private List<GalaxyInviteView> toInviteViews(
            List<GalaxyInvite> rows, Map<String, Galaxy> galaxies) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> userIds = new ArrayList<>();
        for (GalaxyInvite row : rows) {
            if (row.getInviterId() != null) userIds.add(row.getInviterId());
            if (row.getInviteeUserId() != null) userIds.add(row.getInviteeUserId());
        }
        Map<String, CommunityProfile> profiles = new HashMap<>();
        List<String> distinct = userIds.stream().distinct().toList();
        if (!distinct.isEmpty()) {
            for (CommunityProfile p : profileMapper.findByUserIds(distinct)) {
                profiles.putIfAbsent(p.getUserId(), p);
            }
        }
        List<GalaxyInviteView> views = new ArrayList<>();
        for (GalaxyInvite row : rows) {
            Galaxy g = galaxies.get(row.getGalaxyId());
            CommunityProfile inviter = profiles.get(row.getInviterId());
            CommunityProfile invitee = row.getInviteeUserId() == null ? null : profiles.get(row.getInviteeUserId());
            views.add(GalaxyInviteView.builder()
                    .id(row.getId())
                    .galaxyId(row.getGalaxyId())
                    .galaxySlug(g == null ? null : g.getSlug())
                    .galaxyName(g == null ? null : g.getName())
                    .inviteType(row.getInviteType())
                    .token("LINK".equals(row.getInviteType()) ? row.getToken() : null)
                    .maxUses(row.getMaxUses())
                    .usedCount(row.getUsedCount())
                    .inviterUserId(row.getInviterId())
                    .inviterUsername(inviter == null ? null : inviter.getUsername())
                    .inviterDisplayName(inviter == null ? null : inviter.getDisplayName())
                    .inviterAvatar(ProfileSettingsSupport.resolveAvatar(inviter))
                    .inviteeUserId(row.getInviteeUserId())
                    .inviteeUsername(invitee == null ? null : invitee.getUsername())
                    .inviteeDisplayName(invitee == null ? null : invitee.getDisplayName())
                    .inviteeAvatar(ProfileSettingsSupport.resolveAvatar(invitee))
                    .note(row.getNote())
                    .status(row.getStatus())
                    .createdAt(row.getCreatedAt())
                    .expiresAt(row.getExpiresAt())
                    .resolvedAt(row.getResolvedAt())
                    .build());
        }
        return views;
    }

    private List<GalaxyCreationApplicationView> toApplicationViews(List<GalaxyCreationApplication> rows) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> applicantIds = rows.stream().map(GalaxyCreationApplication::getApplicantId).distinct().toList();
        Map<String, CommunityProfile> profiles = new HashMap<>();
        for (CommunityProfile p : profileMapper.findByUserIds(applicantIds)) {
            profiles.putIfAbsent(p.getUserId(), p);
        }
        return rows.stream().map(app -> {
            CommunityProfile profile = profiles.get(app.getApplicantId());
            return GalaxyCreationApplicationView.builder()
                    .id(app.getId())
                    .applicantId(app.getApplicantId())
                    .applicantUsername(profile == null ? null : profile.getUsername())
                    .applicantDisplayName(profile == null ? null : profile.getDisplayName())
                    .applicantAvatar(ProfileSettingsSupport.resolveAvatar(profile))
                    .name(app.getName())
                    .slug(app.getSlug())
                    .description(app.getDescription())
                    .coverUrl(app.getCoverUrl())
                    .joinMode(app.getJoinMode())
                    .reason(app.getReason())
                    .status(app.getStatus())
                    .rejectReason(app.getRejectReason())
                    .createdGalaxyId(app.getCreatedGalaxyId())
                    .createdAt(app.getCreatedAt())
                    .resolvedAt(app.getResolvedAt())
                    .build();
        }).toList();
    }

    private GalaxyContentSubmission requirePendingSubmission(String submissionId) {
        GalaxyContentSubmission submission = submissionMapper.selectById(submissionId);
        if (submission == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!"PENDING".equals(submission.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "该推荐已处理");
        }
        return submission;
    }

    /**
     * 推荐视图富化：标题/摘要现查活文档（下架后为 null，前端按"内容不可用"降级），
     * 推荐人昵称批量查一次资料表，避免逐行 N+1。
     */
    private List<GalaxyContentSubmissionView> toSubmissionViews(
            List<GalaxyContentSubmission> rows, Galaxy galaxy) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> submitterIds = rows.stream()
                .map(GalaxyContentSubmission::getSubmitterId)
                .distinct()
                .toList();
        Map<String, String> submitterNames = new java.util.HashMap<>();
        for (CommunityProfile profile : profileMapper.findByUserIds(submitterIds)) {
            submitterNames.put(profile.getUserId(), profile.getUsername());
        }
        Map<String, List<String>> idsByType = new java.util.LinkedHashMap<>();
        for (GalaxyContentSubmission row : rows) {
            idsByType.computeIfAbsent(row.getObjectType(), k -> new java.util.ArrayList<>())
                    .add(row.getObjectId());
        }
        Map<String, SearchDocument> liveDocs = new java.util.HashMap<>();
        for (Map.Entry<String, List<String>> entry : idsByType.entrySet()) {
            for (SearchDocument doc : searchDocumentMapper.findLiveByTypeAndIds(
                    entry.getKey(), entry.getValue())) {
                liveDocs.put(HomeFeedEnrichmentService.key(doc.getObjectType(), doc.getObjectId()), doc);
            }
        }
        List<GalaxyContentSubmissionView> views = new java.util.ArrayList<>();
        for (GalaxyContentSubmission row : rows) {
            SearchDocument doc = liveDocs.get(
                    HomeFeedEnrichmentService.key(row.getObjectType(), row.getObjectId()));
            views.add(GalaxyContentSubmissionView.builder()
                    .id(row.getId())
                    .galaxyId(row.getGalaxyId())
                    .galaxySlug(galaxy.getSlug())
                    .galaxyName(galaxy.getName())
                    .objectType(row.getObjectType())
                    .objectId(row.getObjectId())
                    .title(doc == null ? null : doc.getTitle())
                    .summary(doc == null ? null : doc.getSummary())
                    .submitterId(row.getSubmitterId())
                    .submitterName(submitterNames.get(row.getSubmitterId()))
                    .note(row.getNote())
                    .status(row.getStatus())
                    .rejectReason(row.getRejectReason())
                    .createdAt(row.getCreatedAt())
                    .resolvedAt(row.getResolvedAt())
                    .build());
        }
        return views;
    }

    @Transactional
    public GalaxyView createForAdmin(Map<String, Object> body) {
        String slug = trimRequired(String.valueOf(body.getOrDefault("slug", "")), "slug");
        if (galaxyMapper.findBySlug(slug) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "星系别名已存在");
        }
        String seedKey = trimToNull(String.valueOf(body.getOrDefault("seedKey", "")));
        if (seedKey == null) {
            seedKey = slug;
        }
        Galaxy galaxy = new Galaxy();
        galaxy.setId(TokenSupport.newId());
        galaxy.setSeedKey(seedKey);
        galaxy.setSlug(slug);
        galaxy.setName(trimRequired(String.valueOf(body.getOrDefault("name", "")), "name"));
        galaxy.setOfficial(parseBoolean(body.get("official"), false));
        if (body.containsKey("joinMode") && body.get("joinMode") != null) {
            String joinMode = String.valueOf(body.get("joinMode")).trim().toUpperCase();
            if (!"OPEN".equals(joinMode) && !"APPROVAL".equals(joinMode)) {
                throw new FieldContractException("joinMode", "入群模式无效");
            }
            galaxy.setJoinMode(joinMode);
        }
        // create：INSERT 缺列即默认 NULL，直接内联解析（可空列语义与 update 一致）
        if (body.containsKey("description")) {
            Object raw = body.get("description");
            String description = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(description)) {
                description = null;
            }
            if (description != null && description.length() > 512) {
                throw new FieldContractException("description", "简介不能超过 512 字");
            }
            galaxy.setDescription(description);
        }
        if (body.containsKey("coverUrl")) {
            Object raw = body.get("coverUrl");
            String coverUrl = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(coverUrl)) {
                coverUrl = null;
            }
            if (coverUrl != null && coverUrl.length() > 512) {
                throw new FieldContractException("coverUrl", "封面地址不能超过 512 字");
            }
            galaxy.setCoverUrl(coverUrl);
        }
        galaxyMapper.insert(galaxy);
        return toView(galaxy);
    }

    @Transactional
    public GalaxyView updateForAdmin(String galaxyId, Map<String, Object> body) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        // 全字段走显式 SET（D3 纪律）：updateById 的 MyBatis-Plus NOT_NULL 策略会
        // 省略 null 字段，"显式 null = 清空"的语义永远落不了库。字段校验先行。
        UpdateWrapper<Galaxy> update = new UpdateWrapper<Galaxy>().eq("id", galaxyId);
        boolean hasUpdate = false;
        if (body.containsKey("name")) {
            update.set("name", trimRequired(String.valueOf(body.get("name")), "name"));
            hasUpdate = true;
        }
        if (body.containsKey("official")) {
            update.set("official", parseBoolean(body.get("official"), galaxy.getOfficial()));
            hasUpdate = true;
        }
        if (body.containsKey("joinMode")) {
            String joinMode = String.valueOf(body.get("joinMode")).trim().toUpperCase();
            if (!"OPEN".equals(joinMode) && !"APPROVAL".equals(joinMode)) {
                throw new FieldContractException("joinMode", "入群模式无效");
            }
            update.set("join_mode", joinMode);
            hasUpdate = true;
        }
        if (body.containsKey("description")) {
            Object raw = body.get("description");
            String description = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(description)) {
                description = null;
            }
            if (description != null && description.length() > 512) {
                throw new FieldContractException("description", "简介不能超过 512 字");
            }
            update.set("description", description);
            hasUpdate = true;
        }
        if (body.containsKey("coverUrl")) {
            Object raw = body.get("coverUrl");
            String coverUrl = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(coverUrl)) {
                coverUrl = null;
            }
            if (coverUrl != null && coverUrl.length() > 512) {
                throw new FieldContractException("coverUrl", "封面地址不能超过 512 字");
            }
            update.set("cover_url", coverUrl);
            hasUpdate = true;
        }
        if (hasUpdate) {
            galaxyMapper.update(null, update);
        }
        galaxy = galaxyMapper.selectById(galaxyId);
        return toView(galaxy);
    }

    @Transactional
    public GalaxyView updateForManager(CommunityUser user, String slug, Map<String, Object> body) {
        Galaxy galaxy = requireGalaxy(slug);
        requireManager(galaxy, user);
        if (body == null || body.isEmpty()) {
            return getBySlug(slug);
        }
        UpdateWrapper<Galaxy> update = new UpdateWrapper<Galaxy>().eq("id", galaxy.getId());
        boolean hasUpdate = false;
        if (body.containsKey("name")) {
            update.set("name", trimRequired(String.valueOf(body.get("name")), "name"));
            hasUpdate = true;
        }
        if (body.containsKey("joinMode")) {
            String joinMode = String.valueOf(body.get("joinMode")).trim().toUpperCase();
            if (!"OPEN".equals(joinMode) && !"APPROVAL".equals(joinMode)) {
                throw new FieldContractException("joinMode", "入群模式无效");
            }
            update.set("join_mode", joinMode);
            hasUpdate = true;
        }
        if (body.containsKey("description")) {
            Object raw = body.get("description");
            String description = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(description)) {
                description = null;
            }
            if (description != null && description.length() > 512) {
                throw new FieldContractException("description", "简介不能超过 512 字");
            }
            update.set("description", description);
            hasUpdate = true;
        }
        if (body.containsKey("coverUrl")) {
            Object raw = body.get("coverUrl");
            String coverUrl = raw == null ? null : trimToNull(String.valueOf(raw));
            if ("null".equals(coverUrl)) {
                coverUrl = null;
            }
            if (coverUrl != null && coverUrl.length() > 512) {
                throw new FieldContractException("coverUrl", "封面地址不能超过 512 字");
            }
            update.set("cover_url", coverUrl);
            hasUpdate = true;
        }
        if (hasUpdate) {
            galaxyMapper.update(null, update);
        }
        return getBySlug(slug);
    }

    private Galaxy requireGalaxy(String slug) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        return galaxy;
    }

    private GalaxyMemberView toMemberView(GalaxyMember member, CommunityProfile profile) {
        return GalaxyMemberView.builder()
                .userId(member.getUserId())
                .username(profile == null ? member.getUserId() : profile.getUsername())
                .displayName(profile == null ? null : profile.getDisplayName())
                .role(member.getRole())
                .joinedAt(member.getJoinedAt())
                .avatar(ProfileSettingsSupport.resolveAvatar(profile))
                .build();
    }

    /**
     * admin 挂载返回的精简视图：只做存在性确认，不做富化——
     * 富化属于公开列表契约（listContent），挂载响应里逐行查文档是纯浪费。
     * summary/cover/authorName 为 null，前端以 listContent 刷新为准。
     */
    private GalaxyContentView toContentView(GalaxyContent content) {
        return GalaxyContentView.builder()
                .id(content.getId())
                .objectType(content.getObjectType())
                .objectId(content.getObjectId())
                .pinned(Boolean.TRUE.equals(content.getPinned()))
                .build();
    }

    /**
     * 公共展示视图（列表/详情共用）。description/coverUrl 由 V051 列直接透传
     * （SchemaMigrator 是 ApplicationRunner：启动即执行 pending 迁移，实体加列
     * 与迁移执行在同一启动生命周期内达成一致，不会出现 Unknown column）。
     * joined/contentCount 仅由 {@link #getBySlug} 填充——列表端点不逐行查
     * viewer 状态（N+1），builder 缺省即 null。
     */
    private List<GalaxyView> toListViews(List<Galaxy> galaxies) {
        if (galaxies.isEmpty()) {
            return List.of();
        }
        List<String> galaxyIds = galaxies.stream().map(Galaxy::getId).toList();
        Map<String, Long> memberCounts = new HashMap<>();
        for (ObjectCountRow row : memberMapper.countByGalaxyIds(galaxyIds)) {
            memberCounts.put(row.getObjectId(), row.getCount());
        }
        return galaxies.stream()
                .map(galaxy -> GalaxyView.builder()
                        .id(galaxy.getId())
                        .slug(galaxy.getSlug())
                        .name(galaxy.getName())
                        .official(Boolean.TRUE.equals(galaxy.getOfficial()))
                        .joinMode(galaxy.getJoinMode())
                        .description(galaxy.getDescription())
                        .coverUrl(galaxy.getCoverUrl())
                        .memberCount(memberCounts.getOrDefault(galaxy.getId(), 0L))
                        .build())
                .toList();
    }

    private GalaxyView toView(Galaxy galaxy) {
        return GalaxyView.builder()
                .id(galaxy.getId())
                .slug(galaxy.getSlug())
                .name(galaxy.getName())
                .official(Boolean.TRUE.equals(galaxy.getOfficial()))
                .joinMode(galaxy.getJoinMode())
                .description(galaxy.getDescription())
                .coverUrl(galaxy.getCoverUrl())
                .memberCount(memberMapper.countByGalaxyId(galaxy.getId()))
                .build();
    }

    private List<GalaxyJoinRequestView> toJoinRequestViews(List<GalaxyJoinRequest> rows, Galaxy galaxy) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> userIds = rows.stream().map(GalaxyJoinRequest::getUserId).distinct().toList();
        Map<String, CommunityProfile> profiles = new HashMap<>();
        if (!userIds.isEmpty()) {
            for (CommunityProfile profile : profileMapper.findByUserIds(userIds)) {
                profiles.putIfAbsent(profile.getUserId(), profile);
            }
        }
        return rows.stream()
                .map(request -> toJoinRequestView(request, galaxy, profiles.get(request.getUserId())))
                .toList();
    }

    private GalaxyJoinRequestView toJoinRequestView(GalaxyJoinRequest request, Galaxy galaxy) {
        return toJoinRequestView(request, galaxy, null);
    }

    private GalaxyJoinRequestView toJoinRequestView(
            GalaxyJoinRequest request, Galaxy galaxy, CommunityProfile profile) {
        return GalaxyJoinRequestView.builder()
                .id(request.getId())
                .galaxyId(galaxy.getId())
                .galaxySlug(galaxy.getSlug())
                .galaxyName(galaxy.getName())
                .message(request.getMessage())
                .status(request.getStatus())
                .createdAt(request.getCreatedAt())
                .applicantUserId(request.getUserId())
                .applicantUsername(profile == null ? null : profile.getUsername())
                .applicantDisplayName(profile == null ? null : profile.getDisplayName())
                .applicantAvatar(ProfileSettingsSupport.resolveAvatar(profile))
                .build();
    }

    private static String trimToNull(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String trimRequired(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new FieldContractException(field, "不能为空");
        }
        return raw.trim();
    }

    private static boolean parseBoolean(Object raw, boolean defaultValue) {
        if (raw == null) {
            return defaultValue;
        }
        if (raw instanceof Boolean bool) {
            return bool;
        }
        return Boolean.parseBoolean(String.valueOf(raw));
    }
}
