package top.pxczxn.xingyu.community.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.entity.GuidePage;
import top.pxczxn.xingyu.community.mapper.GuidePageMapper;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GuideServiceDeleteTest {

    @Test
    @DisplayName("删除存在的指南页")
    void deletesExistingGuide() {
        GuidePageMapper mapper = mock(GuidePageMapper.class);
        GuideService service = new GuideService(mapper);
        GuidePage page = new GuidePage();
        page.setId("g1");
        page.setSlug("getting-started");
        when(mapper.selectById("g1")).thenReturn(page);

        service.deleteForAdmin("g1");

        verify(mapper).deleteById("g1");
    }

    @Test
    @DisplayName("删除不存在的指南返回 NOT_FOUND")
    void missingGuideIsNotFound() {
        GuidePageMapper mapper = mock(GuidePageMapper.class);
        GuideService service = new GuideService(mapper);
        when(mapper.selectById("missing")).thenReturn(null);

        assertThatThrownBy(() -> service.deleteForAdmin("missing"))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.NOT_FOUND);
        verify(mapper, never()).deleteById("missing");
    }

    @Test
    @DisplayName("社区规则页不能删除")
    void communityRulesCannotBeDeleted() {
        GuidePageMapper mapper = mock(GuidePageMapper.class);
        GuideService service = new GuideService(mapper);
        GuidePage page = new GuidePage();
        page.setId("rules");
        page.setSlug(GuideService.COMMUNITY_RULES_SLUG);
        when(mapper.selectById("rules")).thenReturn(page);

        assertThatThrownBy(() -> service.deleteForAdmin("rules"))
                .isInstanceOf(FieldContractException.class)
                .hasMessageContaining("社区规则页不能删除");
        verify(mapper, never()).deleteById("rules");
    }
}
