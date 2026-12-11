package top.pxczxn.xingyu.community.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.dto.CommentDetailView;
import top.pxczxn.xingyu.community.dto.CommentView;
import top.pxczxn.xingyu.community.dto.FollowUserView;
import top.pxczxn.xingyu.community.dto.MyCommentView;
import top.pxczxn.xingyu.community.dto.MyLikeView;
import top.pxczxn.xingyu.community.dto.PageResultView;
import top.pxczxn.xingyu.community.entity.Comment;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.ContentLike;
import top.pxczxn.xingyu.community.entity.UserFollow;
import top.pxczxn.xingyu.community.entity.Topic;
import top.pxczxn.xingyu.community.entity.TopicFollow;
import top.pxczxn.xingyu.community.entity.SearchDocument;
import top.pxczxn.xingyu.community.mapper.CommentMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.mapper.ContentLikeMapper;
import top.pxczxn.xingyu.community.mapper.UserFollowMapper;
import top.pxczxn.xingyu.community.mapper.TopicFollowMapper;
import top.pxczxn.xingyu.community.mapper.SearchDocumentMapper;
import top.pxczxn.xingyu.community.config.CommunityProperties;
import top.pxczxn.xingyu.community.support.ProfileSettingsSupport;
import top.pxczxn.xingyu.community.support.TokenSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class SocialService {

    private final ContentLikeMapper likeMapper;
    private final UserFollowMapper userFollowMapper;
    private final TopicFollowMapper topicFollowMapper;
    private final CommentMapper commentMapper;
    private final CommunityUserMapper userMapper;
    private final CommunityProfileMapper profileMapper;
    private final TopicService topicService;
    private final SearchDocumentMapper searchDocumentMapper;
    private final CommunityProperties communityProperties;
    private final NotificationService notificationService;
    private final ArticleService articleService;
    private final SeriesService seriesService;

    @Transactional
    public void like(CommunityUser user, String objectType, String objectId) {
        validateObjectType(objectType);
        if (likeMapper.findByUserAndObject(user.getId(), objectType, objectId) != null) {
            return;
        }
        ContentLike like = new ContentLike();
        like.setId(TokenSupport.newId());
        like.setUserId(user.getId());
        like.setObjectType(objectType);
        like.setObjectId(objectId);
        like.setCreatedAt(Instant.now());
        likeMapper.insert(like);
    }

    @Transactional
    public void unlike(CommunityUser user, String objectType, String objectId) {
        validateObjectType(objectType);
        likeMapper.deleteByUserAndObject(user.getId(), objectType, objectId);
    }

    public long likeCount(String objectType, String objectId) {
        return likeMapper.countByObject(objectType, objectId);
    }

    public boolean isLiked(CommunityUser user, String objectType, String objectId) {
        return likeMapper.findByUserAndObject(user.getId(), objectType, objectId) != null;
    }

    @Transactional
    public void followUser(CommunityUser user, String followeeId) {
        if (user.getId().equals(followeeId)) {
            throw new FieldContractException("followeeId", "不能关注自己");
        }
        if (userMapper.selectById(followeeId) == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (userFollowMapper.findByFollowerAndFollowee(user.getId(), followeeId) != null) {
            return;
        }
        UserFollow follow = new UserFollow();
        follow.setId(TokenSupport.newId());
        follow.setFollowerId(user.getId());
        follow.setFolloweeId(followeeId);
        follow.setCreatedAt(Instant.now());
        userFollowMapper.insert(follow);
        notificationService.notifyUserFollowed(user, followeeId);
    }

    @Transactional
    public void unfollowUser(CommunityUser user, String followeeId) {
        userFollowMapper.deleteByFollowerAndFollowee(user.getId(), followeeId);
    }

    /** @deprecated use {@link #followUser} */
    @Transactional
    public void followCreator(CommunityUser user, String creatorId) {
        followUser(user, creatorId);
    }

    /** @deprecated use {@link #unfollowUser} */
    @Transactional
    public void unfollowCreator(CommunityUser user, String creatorId) {
        unfollowUser(user, creatorId);
    }

    @Transactional
    public void followTopic(CommunityUser user, String topicId) {
        // 状态判定必须与 TopicService 唯一可信的 isTopicActive 语义一致（ACTIVE，
        // 兼容历史 ENABLED 行）：此前这里硬编码 == "ENABLED"，而 topic 表实际只写
        // ACTIVE，导致所有正常话题的关注请求 404（2026-10-10 P0-A 修复）。
        Topic topic = topicService.requireEnabledById(topicId);
        if (topicFollowMapper.findByUserAndTopic(user.getId(), topicId) != null) {
            return;
        }
        TopicFollow follow = new TopicFollow();
        follow.setId(TokenSupport.newId());
        follow.setUserId(user.getId());
        follow.setTopicId(topicId);
        follow.setCreatedAt(Instant.now());
        topicFollowMapper.insert(follow);
    }

    @Transactional
    public void unfollowTopic(CommunityUser user, String topicId) {
        topicFollowMapper.deleteByUserAndTopic(user.getId(), topicId);
    }

    @Transactional
    public CommentView createComment(CommunityUser user, Map<String, String> body) {
        String objectType = body.get("objectType");
        String objectId = body.get("objectId");
        String commentBody = body.get("body");
        validateObjectType(objectType);
        if (objectId == null || objectId.isBlank()) {
            throw new FieldContractException("objectId", "对象标识不能为空");
        }
        if (commentBody == null || commentBody.isBlank()) {
            throw new FieldContractException("body", "评论内容不能为空");
        }
        Instant now = Instant.now();
        Comment comment = new Comment();
        comment.setId(TokenSupport.newId());
        comment.setObjectType(objectType);
        comment.setObjectId(objectId);
        comment.setAuthorId(user.getId());
        comment.setParentId(trimToNull(body.get("parentId")));
        comment.setBody(commentBody.trim());
        comment.setStatus("VISIBLE");
        comment.setCreatedAt(now);
        comment.setUpdatedAt(now);
        commentMapper.insert(comment);
        return toView(comment);
    }

    public List<CommentView> listComments(String objectType, String objectId) {
        validateObjectType(objectType);
        return commentViews(commentMapper.listVisibleByObject(objectType, objectId));
    }

    public List<CommentView> listCommentPreview(String objectType, String objectId) {
        // Preview is always evaluated as a guest, including requests from content owners.
        switch (objectType) {
            case "ARTICLE" -> articleService.getPublicArticle(objectId, null);
            case "SERIES" -> seriesService.getPublicById(objectId);
            default -> throw new ContractException(ErrorCode.NOT_FOUND);
        }
        return commentViews(commentMapper.listPreviewByObject(objectType, objectId));
    }

    public CommentDetailView getComment(String commentId) {
        Comment comment = commentMapper.selectById(commentId);
        if (comment == null || !"VISIBLE".equals(comment.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        return toDetailView(comment);
    }

    @Transactional
    public CommentView editComment(CommunityUser user, String commentId, Map<String, String> body) {
        Comment comment = commentMapper.selectById(commentId);
        if (comment == null || !"VISIBLE".equals(comment.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!user.getId().equals(comment.getAuthorId())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN);
        }
        long elapsed = Instant.now().getEpochSecond() - comment.getCreatedAt().getEpochSecond();
        if (elapsed > communityProperties.getCommentEditWindowSeconds()) {
            throw new ContractException(ErrorCode.CONFLICT, "已超过可编辑时间窗口");
        }
        String newBody = body.get("body");
        if (newBody == null || newBody.isBlank()) {
            throw new FieldContractException("body", "评论内容不能为空");
        }
        comment.setBody(newBody.trim());
        comment.setUpdatedAt(Instant.now());
        commentMapper.updateById(comment);
        return toView(comment);
    }

    @Transactional
    public void deleteComment(CommunityUser user, String commentId) {
        Comment comment = commentMapper.selectById(commentId);
        if (comment == null || "DELETED".equals(comment.getStatus())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if (!user.getId().equals(comment.getAuthorId())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN);
        }
        comment.setStatus("DELETED");
        comment.setUpdatedAt(Instant.now());
        commentMapper.updateById(comment);
    }

    public PageResultView<FollowUserView> listFollowing(CommunityUser user, int limit) {
        if (limit <= 0) {
            limit = 20;
        }
        List<String> followeeIds = userFollowMapper.listFolloweeIdsByFollower(user.getId()).stream()
                .limit(limit)
                .toList();
        List<FollowUserView> items = followViews(user.getId(), followeeIds, true);
        return PageResultView.<FollowUserView>builder()
                .items(items)
                .nextCursor(null)
                .total((long) items.size())
                .build();
    }

    public PageResultView<FollowUserView> listFollowers(CommunityUser user, int limit) {
        return listFollowersForUser(user.getId(), user, limit);
    }

    public PageResultView<FollowUserView> listFollowersForUser(String targetUserId, CommunityUser viewer, int limit) {
        requireFollowListAccess(targetUserId, viewer);
        if (limit <= 0) {
            limit = 20;
        }
        List<String> followerIds = userFollowMapper.listFollowerIdsByFollowee(targetUserId, limit);
        List<FollowUserView> items = followViews(targetUserId, followerIds, false);
        return PageResultView.<FollowUserView>builder()
                .items(items)
                .nextCursor(null)
                .total(userFollowMapper.countFollowers(targetUserId))
                .build();
    }

    public PageResultView<FollowUserView> listFollowingForUser(String targetUserId, CommunityUser viewer, int limit) {
        requireFollowListAccess(targetUserId, viewer);
        if (limit <= 0) {
            limit = 20;
        }
        List<String> followeeIds = userFollowMapper.listFolloweeIdsByFollower(targetUserId).stream()
                .limit(limit)
                .toList();
        List<FollowUserView> items = followViews(targetUserId, followeeIds, true);
        return PageResultView.<FollowUserView>builder()
                .items(items)
                .nextCursor(null)
                .total(userFollowMapper.countFollowing(targetUserId))
                .build();
    }

    public List<MyCommentView> listMyComments(CommunityUser user, int limit) {
        if (limit <= 0) {
            limit = 20;
        }
        List<Comment> comments = commentMapper.listByAuthorId(user.getId(), limit);
        Map<String, SearchDocument> documents = documentsFor(comments.stream()
                .map(comment -> new ObjectRef(comment.getObjectType(), comment.getObjectId()))
                .toList());
        return comments.stream()
                .map(comment -> toMyCommentView(comment, documents.get(documentKey(comment.getObjectType(), comment.getObjectId()))))
                .toList();
    }

    public List<MyLikeView> listMyLikes(CommunityUser user, int limit) {
        if (limit <= 0) {
            limit = 20;
        }
        List<ContentLike> likes = likeMapper.listByUserId(user.getId(), limit);
        Map<String, SearchDocument> documents = documentsFor(likes.stream()
                .map(like -> new ObjectRef(like.getObjectType(), like.getObjectId()))
                .toList());
        return likes.stream()
                .map(like -> toMyLikeView(like, documents.get(documentKey(like.getObjectType(), like.getObjectId()))))
                .toList();
    }

    private List<FollowUserView> followViews(String fixedUserId, List<String> otherIds, boolean followingList) {
        if (otherIds.isEmpty()) {
            return List.of();
        }
        Map<String, CommunityProfile> profiles = new HashMap<>();
        for (CommunityProfile profile : profileMapper.findByUserIds(otherIds)) {
            profiles.putIfAbsent(profile.getUserId(), profile);
        }
        List<String> presentIds = otherIds.stream().filter(profiles::containsKey).toList();
        Map<String, UserFollow> follows = followRows(fixedUserId, presentIds, followingList);
        List<FollowUserView> items = new ArrayList<>();
        for (String otherId : otherIds) {
            CommunityProfile profile = profiles.get(otherId);
            if (profile == null) {
                continue;
            }
            UserFollow follow = follows.get(otherId);
            items.add(FollowUserView.builder()
                    .userId(otherId)
                    .username(profile.getUsername())
                    .displayName(profile.getDisplayName())
                    .followedAt(follow == null ? null : follow.getCreatedAt())
                    .build());
        }
        return items;
    }

    private Map<String, UserFollow> followRows(String fixedUserId, List<String> otherIds, boolean followingList) {
        if (otherIds.isEmpty()) {
            return Map.of();
        }
        Map<String, UserFollow> follows = new HashMap<>();
        List<UserFollow> rows = followingList
                ? userFollowMapper.listByFollowerAndFollowees(fixedUserId, otherIds)
                : userFollowMapper.listByFolloweeAndFollowers(fixedUserId, otherIds);
        for (UserFollow follow : rows) {
            follows.putIfAbsent(followingList ? follow.getFolloweeId() : follow.getFollowerId(), follow);
        }
        return follows;
    }

    private MyCommentView toMyCommentView(Comment comment, SearchDocument document) {
        return MyCommentView.builder()
                .id(comment.getId())
                .body(comment.getBody())
                .objectType(comment.getObjectType())
                .objectId(comment.getObjectId())
                .objectTitle(document == null ? comment.getObjectId() : document.getTitle())
                .createdAt(comment.getCreatedAt())
                .build();
    }

    private MyLikeView toMyLikeView(ContentLike like, SearchDocument document) {
        return MyLikeView.builder()
                .objectType(like.getObjectType())
                .objectId(like.getObjectId())
                .title(document == null ? like.getObjectId() : document.getTitle())
                .createdAt(like.getCreatedAt())
                .build();
    }

    private Map<String, SearchDocument> documentsFor(List<ObjectRef> refs) {
        if (refs.isEmpty()) {
            return Map.of();
        }
        Map<String, List<String>> idsByType = new LinkedHashMap<>();
        for (ObjectRef ref : refs) {
            List<String> ids = idsByType.computeIfAbsent(ref.type(), key -> new ArrayList<>());
            if (!ids.contains(ref.id())) {
                ids.add(ref.id());
            }
        }
        Map<String, SearchDocument> documents = new HashMap<>();
        for (Map.Entry<String, List<String>> entry : idsByType.entrySet()) {
            for (SearchDocument document : searchDocumentMapper.listByTypeAndIds(entry.getKey(), entry.getValue())) {
                documents.putIfAbsent(documentKey(document.getObjectType(), document.getObjectId()), document);
            }
        }
        return documents;
    }

    private static String documentKey(String objectType, String objectId) {
        return objectType + "\u0001" + objectId;
    }

    private record ObjectRef(String type, String id) {
    }

    private CommentDetailView toDetailView(Comment comment) {
        String authorUsername = null;
        CommunityProfile profile = profileMapper.findByUserId(comment.getAuthorId());
        if (profile != null) {
            authorUsername = profile.getUsername();
        }
        return CommentDetailView.builder()
                .id(comment.getId())
                .authorId(comment.getAuthorId())
                .authorUsername(authorUsername)
                .parentId(comment.getParentId())
                .body(comment.getBody())
                .objectType(comment.getObjectType())
                .objectId(comment.getObjectId())
                .createdAt(comment.getCreatedAt())
                .build();
    }

    private List<CommentView> commentViews(List<Comment> comments) {
        if (comments.isEmpty()) {
            return List.of();
        }
        List<String> authorIds = new ArrayList<>();
        for (Comment comment : comments) {
            if (comment.getAuthorId() != null && !authorIds.contains(comment.getAuthorId())) {
                authorIds.add(comment.getAuthorId());
            }
        }
        Map<String, CommunityProfile> profiles = new HashMap<>();
        if (!authorIds.isEmpty()) {
            for (CommunityProfile profile : profileMapper.findByUserIds(authorIds)) {
                profiles.putIfAbsent(profile.getUserId(), profile);
            }
        }
        return comments.stream()
                .map(comment -> toView(comment, profiles.get(comment.getAuthorId())))
                .toList();
    }

    private CommentView toView(Comment comment) {
        return toView(comment, profileMapper.findByUserId(comment.getAuthorId()));
    }

    private CommentView toView(Comment comment, CommunityProfile profile) {
        return CommentView.builder()
                .id(comment.getId())
                .authorId(comment.getAuthorId())
                .authorUsername(profile == null ? null : profile.getUsername())
                .authorAvatar(ProfileSettingsSupport.resolveAvatar(profile))
                .parentId(comment.getParentId())
                .body(comment.getBody())
                .createdAt(comment.getCreatedAt())
                .build();
    }

    public List<FollowUserView> listSuggestedCreators(CommunityUser user, int limit) {
        if (limit <= 0) {
            limit = 10;
        }
        return profileMapper.listSuggested(user.getId(), limit).stream()
                .map(profile -> FollowUserView.builder()
                        .userId(profile.getUserId())
                        .username(profile.getUsername())
                        .displayName(profile.getDisplayName())
                        .build())
                .toList();
    }

    private static void validateObjectType(String objectType) {
        if (objectType == null || objectType.isBlank()) {
            throw new FieldContractException("objectType", "对象类型不能为空");
        }
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private void requireFollowListAccess(String targetUserId, CommunityUser viewer) {
        CommunityProfile profile = profileMapper.findByUserId(targetUserId);
        if (profile == null) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        boolean isOwner = viewer != null && viewer.getId().equals(targetUserId);
        if (isOwner) {
            return;
        }
        String visibility = profile.getFollowersVisibility();
        if (visibility != null && "PRIVATE".equalsIgnoreCase(visibility)) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "关注列表未公开");
        }
    }
}
