package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_collection")
public class GalaxyCollection {
    @TableId
    private String id;
    private String galaxyId;
    private String title;
    private String description;
    private String coverUrl;
    private String visibility;
    private Integer sortOrder;
    private String createdBy;
    private Instant createdAt;
    private Instant updatedAt;
}
