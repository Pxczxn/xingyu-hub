package top.pxczxn.xingyu.community.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.entity.GuidePage;
import top.pxczxn.xingyu.community.mapper.GuidePageMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GuideServiceSlugConflictTest {

    @Test
    @DisplayName("新建指南时别名已存在则拒绝插入")
    void duplicateSlugIsFieldError() {
        GuidePageMapper mapper = mock(GuidePageMapper.class);
        GuideService service = new GuideService(mapper);
        GuidePage existing = new GuidePage();
        existing.setSlug("getting-started");
        when(mapper.findAnyBySlug("getting-started")).thenReturn(existing);

        assertThatThrownBy(() -> service.createForAdmin(Map.of(
                        "slug", "getting-started",
                        "title", "重复",
                        "body", "正文")))
                .isInstanceOf(FieldContractException.class)
                .hasMessageContaining("别名已存在");
        verify(mapper, never()).insert(any());
    }
}
