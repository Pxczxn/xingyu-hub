package top.pxczxn.xingyu.community.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.dto.CollaborationInviteView;
import top.pxczxn.xingyu.community.dto.CollaborationParticipantView;
import top.pxczxn.xingyu.community.entity.Article;
import top.pxczxn.xingyu.community.entity.CollaborationInvite;
import top.pxczxn.xingyu.community.entity.CollaborationMember;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Series;
import top.pxczxn.xingyu.community.entity.WorkingDraft;
import top.pxczxn.xingyu.community.mapper.ArticleMapper;
import top.pxczxn.xingyu.community.mapper.CollaborationInviteMapper;
import top.pxczxn.xingyu.community.mapper.CollaborationMemberMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.SeriesMapper;
import top.pxczxn.xingyu.community.mapper.WorkingDraftMapper;
import top.pxczxn.xingyu.community.support.TokenSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CollaborationService {

    static final String ROLE_EDITOR = "EDITOR";
    static final String TARGET_SPACE = "SPACE";
    static final String TARGET_ARTICLE = "ARTICLE";
    static final String TARGET_SERIES = "SERIES";
    static final String STATUS_ACTIVE = "ACTIVE";

    private final CollaborationInviteMapper inviteMapper;
    private final CollaborationMemberMapper memberMapper;
    private final CommunityProfileMapper profileMapper;
    private final ArticleMapper articleMapper;
    private final WorkingDraftMapper draftMapper;
    private final SeriesMapper seriesMapper;

    public List<CollaborationInviteView> listActiveInvites(CommunityUser user) {
        return inviteMapper.listActiveByInviter(user.getId(), Instant.now()).stream()
                .map(this::toView)
                .toList();
    }

    public CollaborationInviteView getCurrentInvite(CommunityUser user) {
        CollaborationInvite invite = inviteMapper.findLatestActiveByInviter(user.getId(), Instant.now());
        return invite == null ? null : toView(invite);
    }

    @Transactional
    public CollaborationInviteView resetInvite(CommunityUser user, String note) {
        inviteMapper.expireActiveByInviter(user.getId(), Instant.now());
        return createInvite(user, TARGET_SPACE, null, 7, note);
    }

    @Transactional
    public CollaborationInviteView resetInviteById(CommunityUser user, String inviteId) {
        CollaborationInvite existing = inviteMapper.findByIdAndInviter(inviteId, user.getId());
        if (existing == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请不存在");
        }
        inviteMapper.revokeByIdAndInviter(inviteId, user.getId(), Instant.now());
        return createInvite(user, existing.getTargetType(), existing.getTargetId(), 7, existing.getNote());
    }

    @Transactional
    public void revokeInvite(CommunityUser user, String inviteId) {
        if (inviteMapper.revokeByIdAndInviter(inviteId, user.getId(), Instant.now()) == 0) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请不存在");
        }
    }

    @Transactional
    public CollaborationInviteView createInvite(CommunityUser user, String note) {
        return createInvite(user, TARGET_SPACE, null, 7, note);
    }

    @Transactional
    public CollaborationInviteView createInvite(
            CommunityUser user,
            String rawTargetType,
            String rawTargetId,
            Integer expiresInDays,
            String note) {
        String targetType = normalizeTargetType(rawTargetType);
        String targetId = normalizeTargetId(targetType, rawTargetId);
        verifyTargetOwnership(user, targetType, targetId);

        int days = expiresInDays == null ? 7 : Math.max(1, Math.min(30, expiresInDays));
        Instant now = Instant.now();
        CollaborationInvite invite = new CollaborationInvite();
        invite.setId(TokenSupport.newId());
        invite.setInviterId(user.getId());
        invite.setToken(UUID.randomUUID().toString().replace("-", ""));
        invite.setTargetType(targetType);
        invite.setTargetId(targetId);
        invite.setNote(note == null || note.isBlank() ? null : note.trim());
        invite.setExpiresAt(now.plus(days, ChronoUnit.DAYS));
        invite.setStatus(STATUS_ACTIVE);
        invite.setCreatedAt(now);
        inviteMapper.insert(invite);
        return toView(invite);
    }

    public Map<String, Object> resolveInvite(String token) {
        CollaborationInvite invite = inviteMapper.findByToken(token);
        if (!isInviteActive(invite)) {
            return Map.of("valid", false);
        }
        var profile = profileMapper.findByUserId(invite.getInviterId());
        Map<String, Object> result = new HashMap<>();
        result.put("valid", true);
        result.put("inviterUsername", profile == null ? invite.getInviterId() : profile.getUsername());
        result.put("inviterDisplayName", profile == null ? "" : nullToEmpty(profile.getDisplayName()));
        result.put("targetType", normalizeTargetType(invite.getTargetType()));
        result.put("targetId", nullToEmpty(invite.getTargetId()));
        result.put("targetTitle", resolveTargetTitle(invite.getTargetType(), invite.getTargetId()));
        result.put("note", nullToEmpty(invite.getNote()));
        result.put("expiresAt", invite.getExpiresAt().toString());
        return result;
    }

    @Transactional
    public Map<String, Object> acceptInvite(CommunityUser user, String token) {
        CollaborationInvite invite = inviteMapper.findByToken(token);
        if (!isInviteActive(invite)) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请已失效或不存在");
        }
        if (invite.getInviterId().equals(user.getId())) {
            throw new ContractException(ErrorCode.CONFLICT, "不能接受自己的邀请");
        }

        String targetType = normalizeTargetType(invite.getTargetType());
        String targetId = TARGET_SPACE.equals(targetType) ? "" : nullToEmpty(invite.getTargetId());

        CollaborationMember existing = memberMapper.findByScope(
                invite.getInviterId(), user.getId(), targetType, targetId);
        if (existing == null) {
            Instant now = Instant.now();
            CollaborationMember member = new CollaborationMember();
            member.setId(TokenSupport.newId());
            member.setOwnerId(invite.getInviterId());
            member.setMemberId(user.getId());
            member.setRole(ROLE_EDITOR);
            member.setTargetType(targetType);
            member.setTargetId(targetId);
            member.setNote(invite.getNote());
            member.setInviteId(invite.getId());
            member.setCreatedAt(now);
            try {
                memberMapper.insert(member);
            } catch (DuplicateKeyException ex) {
                CollaborationMember raced = memberMapper.findByScope(
                        invite.getInviterId(), user.getId(), targetType, targetId);
                if (raced == null) {
                    throw ex;
                }
            }
        }

        var profile = profileMapper.findByUserId(invite.getInviterId());
        Map<String, Object> result = new HashMap<>();
        result.put("accepted", true);
        result.put("inviterUsername", profile == null ? invite.getInviterId() : profile.getUsername());
        result.put("inviterDisplayName", profile == null ? "" : nullToEmpty(profile.getDisplayName()));
        result.put("targetType", targetType);
        result.put("targetId", targetId);
        result.put("targetTitle", resolveTargetTitle(targetType, targetId));
        result.put("note", nullToEmpty(invite.getNote()));
        return result;
    }

    public Map<String, Object> declineInvite(CommunityUser user, String token) {
        CollaborationInvite invite = inviteMapper.findByToken(token);
        if (!isInviteActive(invite)) {
            throw new ContractException(ErrorCode.NOT_FOUND, "邀请已失效或不存在");
        }
        return Map.of("declined", true);
    }

    public List<CollaborationParticipantView> listEditors(CommunityUser owner) {
        List<CollaborationMember> rows = memberMapper.listByOwnerId(owner.getId());
        Map<String, CommunityProfile> profiles = profilesByUserId(
                rows.stream().map(CollaborationMember::getMemberId).toList());
        return rows.stream()
                .map(row -> toParticipant(row.getMemberId(), row, profiles))
                .toList();
    }

    public List<CollaborationParticipantView> listHosts(CommunityUser member) {
        List<CollaborationMember> rows = memberMapper.listByMemberId(member.getId());
        Map<String, CommunityProfile> profiles = profilesByUserId(
                rows.stream().map(CollaborationMember::getOwnerId).toList());
        return rows.stream()
                .map(row -> toParticipant(row.getOwnerId(), row, profiles))
                .toList();
    }

    @Transactional
    public void removeEditor(CommunityUser owner, String idOrMemberId) {
        int deleted = memberMapper.deleteByIdAndOwner(idOrMemberId, owner.getId());
        if (deleted == 0) {
            deleted = memberMapper.deleteByOwnerAndMember(owner.getId(), idOrMemberId);
        }
        if (deleted == 0) {
            throw new ContractException(ErrorCode.NOT_FOUND, "协作者不存在");
        }
    }

    @Transactional
    public void leave(CommunityUser member, String idOrOwnerId) {
        int deleted = memberMapper.deleteByIdAndMember(idOrOwnerId, member.getId());
        if (deleted == 0) {
            deleted = memberMapper.deleteByOwnerAndMember(idOrOwnerId, member.getId());
        }
        if (deleted == 0) {
            throw new ContractException(ErrorCode.NOT_FOUND, "尚未加入该创作");
        }
    }

    private boolean isInviteActive(CollaborationInvite invite) {
        if (invite == null) {
            return false;
        }
        String status = invite.getStatus() == null ? STATUS_ACTIVE : invite.getStatus();
        return STATUS_ACTIVE.equalsIgnoreCase(status)
                && invite.getExpiresAt() != null
                && invite.getExpiresAt().isAfter(Instant.now());
    }

    private String normalizeTargetType(String raw) {
        if (raw == null || raw.isBlank()) {
            return TARGET_SPACE;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case TARGET_ARTICLE, TARGET_SERIES, TARGET_SPACE -> upper;
            default -> throw new ContractException(ErrorCode.VALIDATION_FAILED, "不支持的协作对象类型");
        };
    }

    private String normalizeTargetId(String targetType, String rawTargetId) {
        if (TARGET_SPACE.equals(targetType)) {
            return null;
        }
        if (rawTargetId == null || rawTargetId.isBlank()) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "请选择需要协作的作品");
        }
        return rawTargetId.trim();
    }

    private void verifyTargetOwnership(CommunityUser user, String targetType, String targetId) {
        if (TARGET_ARTICLE.equals(targetType)) {
            Article article = articleMapper.selectById(targetId);
            if (article == null || !user.getId().equals(article.getOwnerId())) {
                throw new ContractException(ErrorCode.NOT_FOUND, "文章不存在或无权发起协作");
            }
        } else if (TARGET_SERIES.equals(targetType)) {
            Series series = seriesMapper.selectById(targetId);
            if (series == null || !user.getId().equals(series.getOwnerId())) {
                throw new ContractException(ErrorCode.NOT_FOUND, "系列不存在或无权发起协作");
            }
        }
    }

    private String resolveTargetTitle(String rawTargetType, String targetId) {
        String targetType = rawTargetType == null ? TARGET_SPACE : rawTargetType.toUpperCase(Locale.ROOT);
        if (TARGET_ARTICLE.equals(targetType) && targetId != null && !targetId.isBlank()) {
            WorkingDraft draft = draftMapper.findByArticleId(targetId);
            if (draft != null && draft.getTitle() != null && !draft.getTitle().isBlank()) {
                return draft.getTitle();
            }
            return "未命名文章";
        }
        if (TARGET_SERIES.equals(targetType) && targetId != null && !targetId.isBlank()) {
            Series series = seriesMapper.selectById(targetId);
            if (series != null && series.getTitle() != null && !series.getTitle().isBlank()) {
                return series.getTitle();
            }
            return "未命名系列";
        }
        return "全空间草稿";
    }

    private Map<String, CommunityProfile> profilesByUserId(List<String> userIds) {
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return profileMapper.findByUserIds(userIds).stream()
                .collect(Collectors.toMap(CommunityProfile::getUserId, Function.identity(), (left, right) -> left));
    }

    private CollaborationParticipantView toParticipant(
            String userId, CollaborationMember row, Map<String, CommunityProfile> profiles) {
        CommunityProfile profile = profiles.get(userId);
        String username = profile == null || profile.getUsername() == null || profile.getUsername().isBlank()
                ? userId
                : profile.getUsername();
        String displayName = profile == null ? "" : nullToEmpty(profile.getDisplayName());
        String targetType = row.getTargetType() == null ? TARGET_SPACE : row.getTargetType();
        String targetId = nullToEmpty(row.getTargetId());
        return new CollaborationParticipantView(
                row.getId(),
                userId,
                username,
                displayName,
                row.getRole(),
                targetType,
                targetId,
                resolveTargetTitle(targetType, targetId),
                nullToEmpty(row.getNote()),
                row.getCreatedAt());
    }

    private CollaborationInviteView toView(CollaborationInvite invite) {
        String targetType = invite.getTargetType() == null ? TARGET_SPACE : invite.getTargetType();
        return new CollaborationInviteView(
                invite.getId(),
                invite.getToken(),
                "/studio/collaboration/accept?token=" + invite.getToken(),
                targetType,
                nullToEmpty(invite.getTargetId()),
                resolveTargetTitle(targetType, invite.getTargetId()),
                invite.getNote(),
                invite.getExpiresAt(),
                invite.getStatus() == null ? STATUS_ACTIVE : invite.getStatus());
    }

    private String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
