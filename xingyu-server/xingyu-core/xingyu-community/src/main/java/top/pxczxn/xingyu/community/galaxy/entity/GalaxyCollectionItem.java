package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_collection_item")
public class GalaxyCollectionItem {
    @TableId
    private String id;
    private String collectionId;
    private String galaxyId;
    private String objectType;
    private String objectId;
    private Integer sortOrder;
    private Instant createdAt;
}
