package top.pxczxn.xingyu.community.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatorTopicFacetView {
    private String slug;
    private String name;
    private long creatorCount;
    private long articleCount;
}
