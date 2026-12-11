package top.pxczxn.xingyu.community.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import top.pxczxn.xingyu.community.dto.CreatorDirectoryRow;
import top.pxczxn.xingyu.community.dto.CreatorLatestWorkRow;
import top.pxczxn.xingyu.community.dto.CreatorSummaryView;
import top.pxczxn.xingyu.community.dto.CreatorTopicFacetView;
import top.pxczxn.xingyu.community.dto.CreatorTopicNameRow;
import top.pxczxn.xingyu.community.dto.PageResultView;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.UserFollow;
import top.pxczxn.xingyu.community.mapper.CreatorDirectoryMapper;
import top.pxczxn.xingyu.community.mapper.UserFollowMapper;
import top.pxczxn.xingyu.community.support.ProfileSettingsSupport;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CreatorDirectoryService {

    private static final int DEFAULT_LIMIT = 12;
    private static final int MAX_LIMIT = 50;
    private static final int MAX_TOPICS_PER_CREATOR = 4;

    private final CreatorDirectoryMapper creatorDirectoryMapper;
    private final UserFollowMapper userFollowMapper;

    public PageResultView<CreatorSummaryView> searchCreators(
            String topicSlug,
            String keyword,
            String sort,
            int limit,
            String cursor,
            CommunityUser viewer) {
        int resolvedLimit = Math.min(Math.max(limit, 1), MAX_LIMIT);
        int offset = parseOffset(cursor);
        String normalizedTopic = normalizeBlank(topicSlug);
        String normalizedKeyword = normalizeBlank(keyword);
        String normalizedSort = normalizeSort(sort);

        List<CreatorDirectoryRow> rows = creatorDirectoryMapper.listPublicCreators(
                normalizedTopic, normalizedKeyword, normalizedSort, offset, resolvedLimit + 1);
        long total = creatorDirectoryMapper.countPublicCreators(normalizedTopic, normalizedKeyword);

        String nextCursor = null;
        if (rows.size() > resolvedLimit) {
            rows = rows.subList(0, resolvedLimit);
            nextCursor = String.valueOf(offset + resolvedLimit);
        }

        if (rows.isEmpty()) {
            return PageResultView.<CreatorSummaryView>builder()
                    .items(List.of())
                    .nextCursor(null)
                    .total(total)
                    .build();
        }

        List<String> userIds = rows.stream().map(CreatorDirectoryRow::getUserId).toList();
        Set<String> followedIds = resolveFollowedIds(viewer, userIds);
        Map<String, List<String>> topicsByUser = resolveTopics(userIds);
        Map<String, CreatorSummaryView.LatestWorkView> latestWorks = resolveLatestWorks(userIds);

        List<CreatorSummaryView> items = rows.stream()
                .map(row -> toView(row, viewer, followedIds, topicsByUser, latestWorks))
                .toList();

        return PageResultView.<CreatorSummaryView>builder()
                .items(items)
                .nextCursor(nextCursor)
                .total(total)
                .build();
    }

    public List<CreatorTopicFacetView> listTopicFacets() {
        return creatorDirectoryMapper.listTopicFacets();
    }

    private CreatorSummaryView toView(
            CreatorDirectoryRow row,
            CommunityUser viewer,
            Set<String> followedIds,
            Map<String, List<String>> topicsByUser,
            Map<String, CreatorSummaryView.LatestWorkView> latestWorks) {
        boolean isOwner = viewer != null && viewer.getId().equals(row.getUserId());
        Boolean following = (viewer == null || isOwner) ? null : followedIds.contains(row.getUserId());
        CommunityProfile stub = new CommunityProfile();
        stub.setSettingsJson(row.getSettingsJson());

        return CreatorSummaryView.builder()
                .username(row.getUsername())
                .displayName(row.getDisplayName())
                .avatar(ProfileSettingsSupport.resolveAvatar(stub))
                .bio(row.getBio())
                .followerCount(row.getFollowerCount())
                .articleCount(row.getArticleCount())
                .seriesCount(row.getSeriesCount())
                .following(following)
                .owner(isOwner)
                .topics(topicsByUser.getOrDefault(row.getUserId(), List.of()))
                .latestWork(latestWorks.get(row.getUserId()))
                .lastActiveAt(row.getLastActiveAt())
                .build();
    }

    private Set<String> resolveFollowedIds(CommunityUser viewer, List<String> userIds) {
        if (viewer == null || userIds.isEmpty()) {
            return Set.of();
        }
        Set<String> followed = new HashSet<>();
        for (UserFollow follow : userFollowMapper.listByFollowerAndFollowees(viewer.getId(), userIds)) {
            followed.add(follow.getFolloweeId());
        }
        return followed;
    }

    private Map<String, List<String>> resolveTopics(List<String> userIds) {
        Map<String, List<String>> result = new HashMap<>();
        if (userIds.isEmpty()) {
            return result;
        }
        for (CreatorTopicNameRow row : creatorDirectoryMapper.listCreatorTopics(userIds)) {
            List<String> list = result.computeIfAbsent(row.getOwnerId(), k -> new ArrayList<>());
            if (list.size() < MAX_TOPICS_PER_CREATOR && !list.contains(row.getTopicName())) {
                list.add(row.getTopicName());
            }
        }
        return result;
    }

    private Map<String, CreatorSummaryView.LatestWorkView> resolveLatestWorks(List<String> userIds) {
        Map<String, CreatorLatestWorkRow> best = new HashMap<>();
        if (userIds.isEmpty()) {
            return Map.of();
        }
        for (CreatorLatestWorkRow row : creatorDirectoryMapper.listLatestArticles(userIds)) {
            best.put(row.getOwnerId(), row);
        }
        for (CreatorLatestWorkRow row : creatorDirectoryMapper.listLatestSeries(userIds)) {
            CreatorLatestWorkRow existing = best.get(row.getOwnerId());
            if (existing == null || isLater(row, existing)) {
                best.put(row.getOwnerId(), row);
            }
        }
        Map<String, CreatorSummaryView.LatestWorkView> result = new HashMap<>();
        best.forEach((ownerId, row) -> result.put(
                ownerId,
                CreatorSummaryView.LatestWorkView.builder()
                        .id(row.getWorkId())
                        .title(row.getTitle())
                        .type(row.getWorkType())
                        .publishedAt(row.getPublishedAt())
                        .build()));
        return result;
    }

    private static boolean isLater(CreatorLatestWorkRow candidate, CreatorLatestWorkRow existing) {
        if (candidate.getPublishedAt() == null) {
            return false;
        }
        if (existing.getPublishedAt() == null) {
            return true;
        }
        return candidate.getPublishedAt().isAfter(existing.getPublishedAt());
    }

    private static int parseOffset(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return 0;
        }
        try {
            return Math.max(0, Integer.parseInt(cursor.trim()));
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    private static String normalizeBlank(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String normalizeSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return "hot";
        }
        return switch (sort.trim().toLowerCase(Locale.ROOT)) {
            case "followers" -> "followers";
            case "latest" -> "latest";
            default -> "hot";
        };
    }
}
