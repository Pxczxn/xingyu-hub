package top.pxczxn.xingyu.community.service;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.dto.RejectReasonRequest;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyInvite;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.mapper.ArticleMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentSubmissionMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyCreationApplicationMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyInviteMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyJoinRequestMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.mapper.SearchDocumentMapper;
import top.pxczxn.xingyu.community.mapper.SeriesMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GalaxyInviteConcurrencyIntegrationTest {

    @Mock
    private GalaxyMapper galaxyMapper;
    @Mock
    private GalaxyJoinRequestMapper joinRequestMapper;
    @Mock
    private GalaxyMemberMapper memberMapper;
    @Mock
    private GalaxyContentMapper contentMapper;
    @Mock
    private GalaxyContentSubmissionMapper submissionMapper;
    @Mock
    private GalaxyInviteMapper inviteMapper;
    @Mock
    private GalaxyInviteStateHelper inviteStateHelper;
    @Mock
    private GalaxyCreationApplicationMapper applicationMapper;
    @Mock
    private ArticleMapper articleMapper;
    @Mock
    private SeriesMapper seriesMapper;
    @Mock
    private ArticleAccessService articleAccessService;
    @Mock
    private CommunityProfileMapper profileMapper;
    @Mock
    private SearchDocumentMapper searchDocumentMapper;
    @Mock
    private ContentCoverService contentCoverService;
    @Mock
    private HomeFeedEnrichmentService homeFeedEnrichmentService;
    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private GalaxyService galaxyService;

    @Test
    void acceptInvite_expired_persistsExpiredInRequiresNewHelperBeforeThrowingConflict() {
        CommunityUser user = new CommunityUser();
        user.setId("u-1");
        GalaxyInvite invite = new GalaxyInvite();
        invite.setId("inv-1");
        invite.setGalaxyId("g-1");
        invite.setInviteType("DIRECT");
        invite.setInviteeUserId("u-1");
        invite.setStatus("PENDING");
        invite.setExpiresAt(Instant.now().minus(1, ChronoUnit.HOURS));

        when(inviteMapper.selectById("inv-1")).thenReturn(invite);

        assertThatThrownBy(() -> galaxyService.acceptInvite(user, "inv-1"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.CONFLICT));

        verify(inviteStateHelper).markExpired(eq("inv-1"), any(Instant.class));
    }

    @Test
    void acceptInvite_concurrentCasZero_throwsConflict() {
        CommunityUser user = new CommunityUser();
        user.setId("u-1");
        GalaxyInvite invite = new GalaxyInvite();
        invite.setId("inv-1");
        invite.setGalaxyId("g-1");
        invite.setInviteType("DIRECT");
        invite.setInviteeUserId("u-1");
        invite.setStatus("PENDING");
        invite.setExpiresAt(Instant.now().plus(1, ChronoUnit.DAYS));

        Galaxy galaxy = new Galaxy();
        galaxy.setId("g-1");
        galaxy.setSlug("dev");

        when(inviteMapper.selectById("inv-1")).thenReturn(invite);
        when(galaxyMapper.selectById("g-1")).thenReturn(galaxy);
        when(inviteMapper.acceptDirectIfPending(eq("inv-1"), any(Instant.class))).thenReturn(0);

        assertThatThrownBy(() -> galaxyService.acceptInvite(user, "inv-1"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
    }

    @Test
    void acceptLinkInvite_exhaustedMaxUses_throwsConflict() {
        CommunityUser user = new CommunityUser();
        user.setId("u-2");
        GalaxyInvite invite = new GalaxyInvite();
        invite.setId("inv-link-1");
        invite.setGalaxyId("g-1");
        invite.setInviteType("LINK");
        invite.setToken("tok-1");
        invite.setStatus("PENDING");
        invite.setMaxUses(1);
        invite.setUsedCount(1);
        invite.setExpiresAt(Instant.now().plus(1, ChronoUnit.DAYS));

        Galaxy galaxy = new Galaxy();
        galaxy.setId("g-1");
        galaxy.setSlug("dev");

        when(inviteMapper.findLinkByToken("tok-1")).thenReturn(invite);
        when(galaxyMapper.selectById("g-1")).thenReturn(galaxy);
        when(memberMapper.findByGalaxyAndUser("g-1", "u-2")).thenReturn(null);
        when(inviteMapper.consumeLinkUseIfAvailable(eq("inv-link-1"), any(Instant.class))).thenReturn(0);

        assertThatThrownBy(() -> galaxyService.acceptLinkInvite(user, "tok-1"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
    }

    @Test
    void revokeInvite_concurrentCasZero_throwsConflict() {
        CommunityUser manager = new CommunityUser();
        manager.setId("owner-1");
        Galaxy galaxy = new Galaxy();
        galaxy.setId("g-1");
        galaxy.setSlug("dev");
        GalaxyMember ownerMember = new GalaxyMember();
        ownerMember.setGalaxyId("g-1");
        ownerMember.setUserId("owner-1");
        ownerMember.setRole("OWNER");
        GalaxyInvite invite = new GalaxyInvite();
        invite.setId("inv-1");
        invite.setGalaxyId("g-1");
        invite.setStatus("PENDING");

        when(galaxyMapper.findBySlug("dev")).thenReturn(galaxy);
        when(memberMapper.findByGalaxyAndUser("g-1", "owner-1")).thenReturn(ownerMember);
        when(inviteMapper.selectById("inv-1")).thenReturn(invite);
        when(inviteMapper.transitionStatusIfPending(eq("inv-1"), eq("REVOKED"), any(Instant.class)))
                .thenReturn(0);

        assertThatThrownBy(() -> galaxyService.revokeInviteForManager(manager, "dev", "inv-1"))
                .isInstanceOf(ContractException.class)
                .satisfies(ex -> assertThat(((ContractException) ex).getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
    }

    @Test
    void rejectReasonRequest_nullOrBlankReason_failsValidation() {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        Set<ConstraintViolation<RejectReasonRequest>> nullViolations =
                validator.validate(new RejectReasonRequest(null));
        Set<ConstraintViolation<RejectReasonRequest>> blankViolations =
                validator.validate(new RejectReasonRequest("   "));

        assertThat(nullViolations).isNotEmpty();
        assertThat(blankViolations).isNotEmpty();
    }
}
