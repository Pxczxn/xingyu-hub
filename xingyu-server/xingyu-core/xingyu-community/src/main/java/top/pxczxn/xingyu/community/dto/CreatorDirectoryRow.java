package top.pxczxn.xingyu.community.dto;

import lombok.Data;

import java.time.Instant;

@Data
public class CreatorDirectoryRow {
    private String userId;
    private String username;
    private String displayName;
    private String bio;
    private String settingsJson;
    private long followerCount;
    private long articleCount;
    private long seriesCount;
    private Instant lastActiveAt;
}
