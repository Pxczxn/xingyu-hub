package top.pxczxn.xingyu.community.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import top.pxczxn.xingyu.community.dto.AccountDeactivationResult;
import top.pxczxn.xingyu.community.entity.CommunitySession;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.EmailVerificationToken;
import top.pxczxn.xingyu.community.identity.AdminConsoleEligibility;
import top.pxczxn.xingyu.community.identity.CommunityIdentityService;
import top.pxczxn.xingyu.community.identity.CommunityLoginBlockReason;
import top.pxczxn.xingyu.community.identity.CommunityLoginReadiness;
import top.pxczxn.xingyu.community.mapper.AuthSecurityEventMapper;
import top.pxczxn.xingyu.community.mapper.CommunityCreationSpaceMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.CommunitySessionMapper;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.mapper.EmailVerificationTokenMapper;
import top.pxczxn.xingyu.community.mapper.RegistrationIdempotencyMapper;
import top.pxczxn.xingyu.community.mapper.ReservedWordMapper;
import top.pxczxn.xingyu.community.mapper.UsernameHistoryMapper;
import top.pxczxn.xingyu.mail.EmailService;
import top.pxczxn.xingyu.sms.SmsServiceFactory;
import top.pxczxn.xingyu.system.entity.SysConfigGroup;
import top.pxczxn.xingyu.system.helper.SystemConfigHelper;
import top.pxczxn.xingyu.system.service.CaptchaService;
import top.pxczxn.xingyu.system.service.SysConfigGroupService;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.support.TokenSupport;

import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CommunityAccountDeactivationMailTest {

    private CommunityUserMapper userMapper;
    private EmailVerificationTokenMapper tokenMapper;
    private EmailService emailService;
    private RecentAuthenticationService recentAuth;
    private CommunityIdentityService identity;
    private CommunityAccountService service;

    @BeforeEach
    void setUp() {
        SysConfigGroupService groups = mock(SysConfigGroupService.class);
        SysConfigGroup system = new SysConfigGroup();
        system.setConfigValue("{}");
        when(groups.getByGroupCode("system")).thenReturn(system);
        when(groups.getByGroupCode("register")).thenReturn(system);
        SystemConfigHelper configHelper = new SystemConfigHelper(groups, new ObjectMapper());
        ReflectionTestUtils.setField(configHelper, "configuredPublicBaseUrl", "https://pxczxn.top/");

        userMapper = mock(CommunityUserMapper.class);
        tokenMapper = mock(EmailVerificationTokenMapper.class);
        emailService = mock(EmailService.class);
        recentAuth = mock(RecentAuthenticationService.class);
        identity = mock(CommunityIdentityService.class);
        when(tokenMapper.consumePending(anyString(), anyString(), any())).thenReturn(1);
        when(tokenMapper.insert(any())).thenReturn(1);

        service = new CommunityAccountService(
                userMapper,
                mock(CommunityProfileMapper.class),
                mock(CommunityCreationSpaceMapper.class),
                tokenMapper,
                mock(RegistrationIdempotencyMapper.class),
                mock(CommunitySessionMapper.class),
                mock(ReservedWordMapper.class),
                mock(UsernameHistoryMapper.class),
                emailService,
                mock(AuthSecurityEventMapper.class),
                recentAuth,
                configHelper,
                mock(CaptchaService.class),
                mock(SmsServiceFactory.class),
                mock(StringRedisTemplate.class),
                new ObjectMapper(),
                identity);
    }

    @Test
    void adminRequestIssuesMailAndDoesNotSuspend() {
        CommunityUser admin = activeUser("admin-1");
        when(identity.evaluateAdminConsoleEligibility("admin-1")).thenReturn(eligible());

        AccountDeactivationResult result = service.requestAccountDeletion(admin, session(), "grant-1");

        assertThat(result.pendingEmailConfirmation()).isTrue();
        verify(userMapper, never()).updateById(any());
        ArgumentCaptor<EmailVerificationToken> token = ArgumentCaptor.forClass(EmailVerificationToken.class);
        verify(tokenMapper).insert(token.capture());
        assertThat(token.getValue().getPurpose()).isEqualTo("ACCOUNT_DEACTIVATION");
        assertThat(token.getValue().getExpiresAt())
                .isEqualTo(token.getValue().getCreatedAt().plus(15, ChronoUnit.MINUTES));
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendAccountDeactivationCode(eq("admin@example.com"), code.capture(), eq(15));
        assertThat(code.getValue()).matches("\\d{6}");
        verify(emailService, never()).sendVerifyCode(anyString(), anyString(), any(Integer.class));
        verify(emailService, never()).sendEmailVerificationLink(anyString(), anyString(), anyString());
    }

    @Test
    void adminRoleStillGetsMailWhenConsoleEligibilityIsFalse() {
        CommunityUser admin = activeUser("admin-1");
        when(identity.evaluateAdminConsoleEligibility("admin-1")).thenReturn(
                new AdminConsoleEligibility(
                        false,
                        CommunityLoginReadiness.blocked(CommunityLoginBlockReason.EMAIL_UNVERIFIED),
                        List.of("admin")));

        AccountDeactivationResult result = service.requestAccountDeletion(admin, session(), "grant-1");

        assertThat(result.pendingEmailConfirmation()).isTrue();
        verify(userMapper, never()).updateById(any());
        verify(tokenMapper).insert(any());
    }

    @Test
    void regularUserStillSuspendsImmediately() {
        CommunityUser user = activeUser("user-1");
        when(identity.evaluateAdminConsoleEligibility("user-1")).thenReturn(ineligible());

        AccountDeactivationResult result = service.requestAccountDeletion(user, session(), "grant-1");

        assertThat(result.pendingEmailConfirmation()).isFalse();
        verify(userMapper).updateById(user);
        assertThat(user.getStatus()).isEqualTo("SUSPENDED");
        assertThat(user.getDeactivatedAt()).isNotNull();
        verify(tokenMapper, never()).insert(any());
        verify(emailService, never()).sendEmailVerificationLink(anyString(), anyString(), anyString());
        verify(emailService, never()).sendVerifyCode(anyString(), anyString(), any(Integer.class));
        verify(emailService, never()).sendAccountDeactivationCode(anyString(), anyString(), any(Integer.class));
    }

    @Test
    void confirmCodeSuspendsTheAdminForTheLoggedInUser() {
        EmailVerificationToken token = pendingToken();
        CommunityUser admin = activeUser("admin-1");
        when(tokenMapper.findPendingByUserPurposeAndHash(
                eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), eq(TokenSupport.sha256("123456"))))
                .thenReturn(token);
        when(tokenMapper.consumeOnce(eq("tok-1"), any())).thenReturn(1);
        when(userMapper.selectById("admin-1")).thenReturn(admin);

        Map<String, String> body = service.confirmAccountDeactivationCode(admin, "123456");

        assertThat(body.get("status")).isEqualTo("DEACTIVATED");
        assertThat(admin.getStatus()).isEqualTo("SUSPENDED");
        assertThat(admin.getDeactivatedAt()).isNotNull();
        verify(userMapper).updateById(admin);
    }

    @Test
    void abandonPendingCodeConsumesTokensAndLeavesAccountActive() {
        CommunityUser admin = activeUser("admin-1");
        when(tokenMapper.consumePending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any())).thenReturn(1);
        when(tokenMapper.countPending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any())).thenReturn(0);

        var result = service.abandonAccountDeactivationCode(admin);

        verify(tokenMapper).consumePending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any());
        verify(userMapper).updateById(admin);
        assertThat(result.strike()).isEqualTo(1);
        assertThat(result.banned()).isFalse();
        assertThat(admin.getStatus()).isEqualTo("ACTIVE");
        assertThat(admin.getDeactivationAbandonCount()).isEqualTo(1);
        assertThat(result.cooldownUntil()).isNull();
        assertThat(admin.getDeactivationCooldownUntil()).isNull();
        assertThat(service.currentUser(admin).isDeactivationCodePending()).isFalse();
    }

    @Test
    void fourthAbandonStartsOneDayCooldown() {
        CommunityUser admin = activeUser("admin-1");
        admin.setDeactivationAbandonCount(3);
        when(tokenMapper.consumePending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any())).thenReturn(1);

        var result = service.abandonAccountDeactivationCode(admin);

        assertThat(result.strike()).isEqualTo(4);
        assertThat(result.banned()).isFalse();
        assertThat(admin.getStatus()).isEqualTo("ACTIVE");
        assertThat(result.cooldownUntil()).isEqualTo(admin.getDeactivationCooldownUntil());
        verify(userMapper).updateById(admin);
    }

    @Test
    void seventhAbandonBansUntilApplication() {
        CommunityUser admin = activeUser("admin-1");
        admin.setDeactivationAbandonCount(6);
        when(tokenMapper.consumePending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any())).thenReturn(1);

        var result = service.abandonAccountDeactivationCode(admin);

        assertThat(result.strike()).isEqualTo(7);
        assertThat(result.banned()).isTrue();
        assertThat(admin.getStatus()).isEqualTo("BANNED");
        assertThat(result.cooldownUntil()).isNull();
        assertThat(admin.getDeactivationCooldownUntil()).isNull();
        verify(userMapper).updateById(admin);
    }

    @Test
    void staffRequestRejectedDuringCooldown() {
        CommunityUser admin = activeUser("admin-1");
        admin.setDeactivationCooldownUntil(java.time.Instant.now().plusSeconds(3600));
        when(identity.evaluateAdminConsoleEligibility("admin-1")).thenReturn(eligible());

        assertThatThrownBy(() -> service.requestAccountDeletion(admin, session(), "grant-1"))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_DEACTIVATION_COOLDOWN);
        verify(tokenMapper, never()).insert(any());
    }

    @Test
    void currentUserReportsPendingDeactivationCode() {
        CommunityUser admin = activeUser("admin-1");
        when(tokenMapper.countPending(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), any())).thenReturn(1);

        assertThat(service.currentUser(admin).isDeactivationCodePending()).isTrue();
    }

    @Test
    void wrongCodeDoesNotSuspend() {
        CommunityUser admin = activeUser("admin-1");
        when(tokenMapper.findPendingByUserPurposeAndHash(eq("admin-1"), eq("ACCOUNT_DEACTIVATION"), anyString()))
                .thenReturn(null);

        assertThatThrownBy(() -> service.confirmAccountDeactivationCode(admin, "000000"))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.EMAIL_TOKEN_INVALID);
        verify(userMapper, never()).updateById(any());
        verify(tokenMapper, never()).consumeOnce(anyString(), any());
    }

    @Test
    void publicConfirmRejectsSixDigitCodesWithoutLookup() {
        assertThatThrownBy(() -> service.confirmAccountDeactivation("123456"))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.EMAIL_TOKEN_INVALID);
        verify(tokenMapper, never()).findByTokenHashAndPurpose(anyString(), anyString());
        verify(userMapper, never()).updateById(any());
    }

    @Test
    void longTokenConfirmStillSuspends() {
        EmailVerificationToken token = pendingToken();
        CommunityUser admin = activeUser("admin-1");
        when(tokenMapper.findByTokenHashAndPurpose(anyString(), eq("ACCOUNT_DEACTIVATION"))).thenReturn(token);
        when(tokenMapper.consumeOnce(eq("tok-1"), any())).thenReturn(1);
        when(userMapper.selectById("admin-1")).thenReturn(admin);

        Map<String, String> body = service.confirmAccountDeactivation("raw-long-token");

        assertThat(body.get("status")).isEqualTo("DEACTIVATED");
        assertThat(admin.getStatus()).isEqualTo("SUSPENDED");
        verify(userMapper).updateById(admin);
    }

    private static EmailVerificationToken pendingToken() {
        EmailVerificationToken token = new EmailVerificationToken();
        token.setId("tok-1");
        token.setUserId("admin-1");
        token.setPurpose("ACCOUNT_DEACTIVATION");
        return token;
    }

    private static CommunityUser activeUser(String id) {
        CommunityUser user = new CommunityUser();
        user.setId(id);
        user.setEmail("admin@example.com");
        user.setStatus("ACTIVE");
        return user;
    }

    private static CommunitySession session() {
        CommunitySession session = new CommunitySession();
        session.setId("sess-1");
        session.setUserId("admin-1");
        return session;
    }

    private static AdminConsoleEligibility eligible() {
        return new AdminConsoleEligibility(true, CommunityLoginReadiness.ok(), List.of("admin"));
    }

    private static AdminConsoleEligibility ineligible() {
        return new AdminConsoleEligibility(
                false,
                new CommunityLoginReadiness(true, CommunityLoginBlockReason.NONE),
                List.of());
    }
}
