package top.pxczxn.xingyu.community.dto;

import lombok.Builder;
import lombok.Value;

import java.time.Instant;
import java.util.List;

@Value
@Builder
public class CreatorSummaryView {
    String username;
    String displayName;
    String avatar;
    String bio;
    long followerCount;
    long articleCount;
    long seriesCount;
    Boolean following;
    boolean owner;
    List<String> topics;
    LatestWorkView latestWork;
    Instant lastActiveAt;

    @Value
    @Builder
    public static class LatestWorkView {
        String id;
        String title;
        String type;
        Instant publishedAt;
    }
}
