package top.pxczxn.xingyu.community.galaxy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxySlugRedirect;

@Mapper
public interface GalaxySlugRedirectMapper extends BaseMapper<GalaxySlugRedirect> {

    @Select("SELECT * FROM galaxy_slug_redirect WHERE old_slug = #{oldSlug} LIMIT 1")
    GalaxySlugRedirect findByOldSlug(String oldSlug);
}
