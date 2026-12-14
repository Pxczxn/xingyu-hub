package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyCollectionItem;

import java.util.List;

@Mapper
public interface GalaxyCollectionItemMapper extends BaseMapper<GalaxyCollectionItem> {

    @Select("""
            SELECT * FROM galaxy_collection_item
            WHERE collection_id = #{collectionId}
            ORDER BY sort_order ASC, created_at ASC
            """)
    List<GalaxyCollectionItem> listByCollection(String collectionId);

    @Delete("""
            DELETE FROM galaxy_collection_item
            WHERE collection_id = #{collectionId} AND object_type = #{objectType} AND object_id = #{objectId}
            """)
    int deleteItem(
            @Param("collectionId") String collectionId,
            @Param("objectType") String objectType,
            @Param("objectId") String objectId);
}
