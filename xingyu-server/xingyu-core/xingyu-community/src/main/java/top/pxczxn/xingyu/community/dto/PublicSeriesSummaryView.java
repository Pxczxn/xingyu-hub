package top.pxczxn.xingyu.community.dto;

import lombok.Builder;
import lombok.Value;

import java.time.Instant;

@Value
@Builder
public class PublicSeriesSummaryView {
    String id;
    String title;
    String slug;
    String description;
    String category;
    String coverUrl;
    int chapterCount;
    int subscriberCount;
    Instant updatedAt;
    PublicIdentityView author;
}
