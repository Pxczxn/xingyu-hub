package top.pxczxn.xingyu.community.galaxy.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.entity.CommunitySession;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyMemberBanMapper;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxySlugRedirectMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.service.NotificationService;
import top.pxczxn.xingyu.community.service.RecentAuthenticationService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GalaxyPhase1PermissionAndLifecycleTest {

    @Mock
    private GalaxyMapper galaxyMapper;
    @Mock
    private GalaxyMemberMapper memberMapper;
    @Mock
    private GalaxyMemberBanMapper banMapper;
    @Mock
    private GalaxySlugRedirectMapper slugRedirectMapper;
    @Mock
    private RecentAuthenticationService recentAuthenticationService;
    @Mock
    private GalaxyAuditService auditService;
    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private GalaxyMembershipService membershipService;

    @InjectMocks
    private GalaxyDirectoryService directoryService;

    @Test
    void roleSupport_normalizesLegacyMemberToAuthorAndRanksCorrectly() {
        assertThat(GalaxyRoleSupport.normalize("MEMBER")).isEqualTo("AUTHOR");
        assertThat(GalaxyRoleSupport.isAtLeast("OWNER", "ADMIN")).isTrue();
        assertThat(GalaxyRoleSupport.isAtLeast("EDITOR", "ADMIN")).isFalse();
    }

    @Test
    void adminCannotPromoteMemberToAdmin_throwsForbidden() {
        CommunityUser admin = user("u-admin");
        Galaxy galaxy = galaxy("g-1", "dev");
        when(galaxyMapper.findBySlug("dev")).thenReturn(galaxy);
        when(memberMapper.findByGalaxyAndUser("g-1", "u-admin")).thenReturn(member("g-1", "u-admin", "ADMIN"));
        when(memberMapper.findByGalaxyAndUser("g-1", "u-author")).thenReturn(member("g-1", "u-author", "AUTHOR"));

        assertThatThrownBy(() -> membershipService.updateMemberRole(admin, "dev", "u-author", "ADMIN"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.AUTH_FORBIDDEN));
    }

    @Test
    void transferOwnerWithReauth_missingRecentAuth_throwsAndDoesNotMutate() {
        CommunityUser owner = user("u-owner");
        CommunitySession session = new CommunitySession();
        Galaxy galaxy = galaxy("g-1", "dev");
        when(galaxyMapper.findBySlug("dev")).thenReturn(galaxy);
        when(memberMapper.findByGalaxyAndUser("g-1", "u-owner")).thenReturn(member("g-1", "u-owner", "OWNER"));
        when(memberMapper.findByGalaxyAndUser("g-1", "u-target")).thenReturn(member("g-1", "u-target", "ADMIN"));
        doThrow(new ContractException(ErrorCode.AUTH_FORBIDDEN))
                .when(recentAuthenticationService).requireAndConsumeRecentAuth(owner, session, null);

        assertThatThrownBy(() -> membershipService.transferOwnerWithReauth(owner, session, null, "dev", "u-target"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.AUTH_FORBIDDEN));
    }

    @Test
    void dissolveGalaxy_validReauth_writesAuditLog() {
        CommunityUser owner = user("u-owner");
        CommunitySession session = new CommunitySession();
        Galaxy galaxy = galaxy("g-1", "dev");
        galaxy.setStatus("ACTIVE");
        galaxy.setOfficial(false);
        when(galaxyMapper.findBySlug("dev")).thenReturn(galaxy);
        when(memberMapper.findByGalaxyAndUser("g-1", "u-owner")).thenReturn(member("g-1", "u-owner", "OWNER"));

        directoryService.dissolveGalaxy(owner, session, "reauth-123", "dev", "完成使命");

        verify(recentAuthenticationService).requireAndConsumeRecentAuth(owner, session, "reauth-123");
        verify(auditService).record(
                eq("g-1"), eq("USER"), eq("u-owner"), eq("GALAXY_DISSOLVED"),
                eq("GALAXY"), eq("g-1"), eq("ACTIVE"), eq("DISSOLVED"), eq("完成使命"));
    }

    private static CommunityUser user(String id) {
        CommunityUser u = new CommunityUser();
        u.setId(id);
        return u;
    }

    private static Galaxy galaxy(String id, String slug) {
        Galaxy g = new Galaxy();
        g.setId(id);
        g.setSlug(slug);
        g.setName("Dev");
        return g;
    }

    private static GalaxyMember member(String galaxyId, String userId, String role) {
        GalaxyMember m = new GalaxyMember();
        m.setId("m-" + userId);
        m.setGalaxyId(galaxyId);
        m.setUserId(userId);
        m.setRole(role);
        return m;
    }
}
