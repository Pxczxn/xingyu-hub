package top.pxczxn.xingyu.community.dto;

import lombok.Data;

import java.time.Instant;

@Data
public class CreatorLatestWorkRow {
    private String ownerId;
    private String workId;
    private String title;
    private String workType;
    private Instant publishedAt;
}
