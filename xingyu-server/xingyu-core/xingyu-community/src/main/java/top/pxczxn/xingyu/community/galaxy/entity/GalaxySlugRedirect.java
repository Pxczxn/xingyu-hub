package top.pxczxn.xingyu.community.galaxy.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.Instant;

@Data
@TableName("galaxy_slug_redirect")
public class GalaxySlugRedirect {
    @TableId
    private String id;
    private String oldSlug;
    private String galaxyId;
    private Instant createdAt;
}
