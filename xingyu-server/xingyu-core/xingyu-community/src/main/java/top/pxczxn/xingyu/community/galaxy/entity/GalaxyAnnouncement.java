package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_announcement")
public class GalaxyAnnouncement {
    @TableId
    private String id;
    private String galaxyId;
    private String authorId;
    private String title;
    private String body;
    private Boolean pinned;
    private String visibility;
    private String status;
    private Instant expiresAt;
    private Instant createdAt;
}
