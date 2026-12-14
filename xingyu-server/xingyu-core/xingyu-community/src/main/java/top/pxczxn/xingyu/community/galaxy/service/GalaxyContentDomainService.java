package top.pxczxn.xingyu.community.galaxy.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.entity.Article;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyContent;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.entity.Series;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAnnouncement;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyCollection;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyCollectionItem;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyAnnouncementMapper;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyCollectionItemMapper;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyCollectionMapper;
import top.pxczxn.xingyu.community.mapper.ArticleMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentSubmissionMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.mapper.SeriesMapper;
import top.pxczxn.xingyu.community.support.TokenSupport;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class GalaxyContentDomainService {

    private final GalaxyMapper galaxyMapper;
    private final GalaxyMemberMapper memberMapper;
    private final GalaxyAnnouncementMapper announcementMapper;
    private final GalaxyCollectionMapper collectionMapper;
    private final GalaxyCollectionItemMapper collectionItemMapper;
    private final GalaxyContentMapper contentMapper;
    private final GalaxyContentSubmissionMapper submissionMapper;
    private final ArticleMapper articleMapper;
    private final SeriesMapper seriesMapper;
    private final GalaxyAuditService auditService;

    public List<GalaxyAnnouncement> listAnnouncements(CommunityUser viewer, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        int effective = limit <= 0 ? 20 : Math.min(limit, 50);
        List<GalaxyAnnouncement> all = announcementMapper.listPublishedByGalaxy(galaxy.getId(), effective);
        boolean isMember = viewer != null && memberMapper.findByGalaxyAndUser(galaxy.getId(), viewer.getId()) != null;
        if (isMember) {
            return all;
        }
        return all.stream().filter(a -> "PUBLIC".equals(a.getVisibility())).toList();
    }

    @Transactional
    public GalaxyAnnouncement createAnnouncement(
            CommunityUser operator,
            String slug,
            String title,
            String body,
            boolean pinned,
            String visibility) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember member = requireMember(galaxy.getId(), operator.getId());
        GalaxyRoleSupport.requireAtLeast(member.getRole(), GalaxyRoleSupport.EDITOR, "仅编辑及以上角色可发布星系公告");

        GalaxyAnnouncement ann = new GalaxyAnnouncement();
        ann.setId(TokenSupport.newId());
        ann.setGalaxyId(galaxy.getId());
        ann.setAuthorId(operator.getId());
        ann.setTitle(title.trim());
        ann.setBody(body.trim());
        ann.setPinned(pinned);
        ann.setVisibility("INTERNAL".equalsIgnoreCase(visibility) ? "INTERNAL" : "PUBLIC");
        ann.setStatus("PUBLISHED");
        ann.setCreatedAt(Instant.now());
        announcementMapper.insert(ann);

        auditService.record(galaxy.getId(), "USER", operator.getId(), "ANNOUNCEMENT_CREATED", "ANNOUNCEMENT", ann.getId(), null, ann.getTitle(), null);
        return ann;
    }

    public List<GalaxyCollection> listCollections(CommunityUser viewer, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        int effective = limit <= 0 ? 20 : Math.min(limit, 50);
        List<GalaxyCollection> all = collectionMapper.listByGalaxy(galaxy.getId(), effective);
        boolean isMember = viewer != null && memberMapper.findByGalaxyAndUser(galaxy.getId(), viewer.getId()) != null;
        if (isMember) {
            return all;
        }
        return all.stream().filter(c -> "PUBLIC".equals(c.getVisibility())).toList();
    }

    @Transactional
    public GalaxyCollection createCollection(
            CommunityUser operator,
            String slug,
            String title,
            String description,
            String visibility) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember member = requireMember(galaxy.getId(), operator.getId());
        GalaxyRoleSupport.requireAtLeast(member.getRole(), GalaxyRoleSupport.EDITOR, "仅编辑及以上角色可创建星系合集");

        Instant now = Instant.now();
        GalaxyCollection col = new GalaxyCollection();
        col.setId(TokenSupport.newId());
        col.setGalaxyId(galaxy.getId());
        col.setTitle(title.trim());
        col.setDescription(description == null ? null : description.trim());
        col.setVisibility("INTERNAL".equalsIgnoreCase(visibility) ? "INTERNAL" : "PUBLIC");
        col.setSortOrder(0);
        col.setCreatedBy(operator.getId());
        col.setCreatedAt(now);
        col.setUpdatedAt(now);
        collectionMapper.insert(col);

        auditService.record(galaxy.getId(), "USER", operator.getId(), "COLLECTION_CREATED", "COLLECTION", col.getId(), null, col.getTitle(), null);
        return col;
    }

    @Transactional
    public void addCollectionItem(CommunityUser operator, String slug, String collectionId, String objectType, String objectId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember member = requireMember(galaxy.getId(), operator.getId());
        GalaxyRoleSupport.requireAtLeast(member.getRole(), GalaxyRoleSupport.EDITOR, "仅编辑及以上角色可编排合集");

        GalaxyCollection col = collectionMapper.selectById(collectionId);
        if (col == null || !galaxy.getId().equals(col.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND, "合集不存在");
        }
        GalaxyCollectionItem item = new GalaxyCollectionItem();
        item.setId(TokenSupport.newId());
        item.setCollectionId(collectionId);
        item.setGalaxyId(galaxy.getId());
        item.setObjectType(objectType.trim().toUpperCase(Locale.ROOT));
        item.setObjectId(objectId.trim());
        item.setSortOrder(0);
        item.setCreatedAt(Instant.now());
        collectionItemMapper.insert(item);
    }

    @Transactional
    public void withdrawSubmission(CommunityUser user, String slug, String submissionId) {
        Galaxy galaxy = requireGalaxy(slug);
        if (submissionMapper.withdrawIfPending(submissionId, user.getId(), Instant.now()) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "投稿已处理或无权撤回");
        }
        auditService.record(galaxy.getId(), "USER", user.getId(), "SUBMISSION_WITHDRAWN", "SUBMISSION", submissionId, "PENDING", "WITHDRAWN", null);
    }

    @Transactional
    public void removeCuratedContentByAuthor(CommunityUser user, String slug, String contentId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyContent content = contentMapper.selectById(contentId);
        if (content == null || !galaxy.getId().equals(content.getGalaxyId())) {
            throw new ContractException(ErrorCode.NOT_FOUND, "收录记录不存在");
        }
        if ("ORIGINAL".equals(content.getSourceType())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "星系原创作品不可由个人单方面撤回");
        }
        boolean isAuthor = false;
        if ("ARTICLE".equals(content.getObjectType())) {
            Article article = articleMapper.selectById(content.getObjectId());
            isAuthor = article != null && user.getId().equals(article.getOwnerId());
        } else if ("SERIES".equals(content.getObjectType())) {
            Series series = seriesMapper.selectById(content.getObjectId());
            isAuthor = series != null && user.getId().equals(series.getOwnerId());
        }
        if (!isAuthor) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "仅原作者可单方面撤回收录");
        }
        contentMapper.deleteById(content.getId());
        auditService.record(galaxy.getId(), "USER", user.getId(), "CURATED_CONTENT_WITHDRAWN_BY_AUTHOR", content.getObjectType(), content.getObjectId(), null, null, null);
    }

    public List<GalaxyView> listAffiliatedGalaxies(String objectType, String objectId) {
        String normalized = objectType.trim().toUpperCase(Locale.ROOT);
        List<GalaxyContent> rows = contentMapper.listByObject(normalized, objectId);
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> galaxyIds = rows.stream().map(GalaxyContent::getGalaxyId).distinct().toList();
        return galaxyMapper.selectBatchIds(galaxyIds).stream()
                .filter(g -> g != null && !"FROZEN".equals(g.getStatus()) && !"DISSOLVED".equals(g.getStatus()))
                .map(g -> GalaxyView.builder()
                        .id(g.getId())
                        .slug(g.getSlug())
                        .name(g.getName())
                        .official(Boolean.TRUE.equals(g.getOfficial()))
                        .joinMode(g.getJoinMode())
                        .description(g.getDescription())
                        .coverUrl(g.getCoverUrl())
                        .status(g.getStatus())
                        .defaultLicense(g.getDefaultLicense())
                        .build())
                .toList();
    }

    private Galaxy requireGalaxy(String slug) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        return galaxy;
    }

    private GalaxyMember requireMember(String galaxyId, String userId) {
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxyId, userId);
        if (member == null) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "你不是该星系成员");
        }
        return member;
    }
}
