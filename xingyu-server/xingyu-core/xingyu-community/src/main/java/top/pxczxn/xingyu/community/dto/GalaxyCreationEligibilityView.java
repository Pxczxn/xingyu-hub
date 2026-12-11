package top.pxczxn.xingyu.community.dto;

import lombok.Builder;

@Builder
public record GalaxyCreationEligibilityView(
        boolean eligible,
        long publishedArticleCount,
        int requiredPublishedArticles,
        String reason) {
}
