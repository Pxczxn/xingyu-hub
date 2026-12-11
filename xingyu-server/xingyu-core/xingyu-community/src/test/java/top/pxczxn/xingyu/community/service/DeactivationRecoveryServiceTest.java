package top.pxczxn.xingyu.community.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.dto.ReactivationRequestAdminView;
import top.pxczxn.xingyu.community.entity.CommunityAccountReactivationRequest;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.mapper.AuthSecurityEventMapper;
import top.pxczxn.xingyu.community.mapper.CommunityAccountReactivationRequestMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.support.PasswordSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DeactivationRecoveryServiceTest {

    private static final String PASSWORD = "Abcd1234!";

    private CommunityUserMapper userMapper;
    private CommunityProfileMapper profileMapper;
    private CommunityAccountReactivationRequestMapper requestMapper;
    private DeactivationRecoveryService service;

    @BeforeEach
    void setUp() {
        userMapper = mock(CommunityUserMapper.class);
        profileMapper = mock(CommunityProfileMapper.class);
        requestMapper = mock(CommunityAccountReactivationRequestMapper.class);
        service = new DeactivationRecoveryService(
                userMapper,
                profileMapper,
                requestMapper,
                mock(AuthSecurityEventMapper.class));
    }

    @Test
    void cancelWithin36HoursRestoresActive() {
        CommunityUser user = suspended("u1", Instant.now().minusSeconds(60));
        when(userMapper.findByEmail("a@example.com")).thenReturn(user);

        service.cancelWithCredentials("a@example.com", PASSWORD);

        verify(userMapper).restoreActive("u1");
        verify(requestMapper).approvePending(eq("u1"), any(Instant.class));
    }

    @Test
    void cancelAfter36HoursIsApplyOnly() {
        CommunityUser user = suspended("u1", Instant.now().minusSeconds(37 * 3600L));
        when(userMapper.findByEmail("a@example.com")).thenReturn(user);

        assertThatThrownBy(() -> service.cancelWithCredentials("a@example.com", PASSWORD))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_DEACTIVATION_APPLY);
        verify(userMapper, never()).update(any(), any());
    }

    @Test
    void applyAfter36HoursInsertsPendingRequest() {
        CommunityUser user = suspended("u1", Instant.now().minusSeconds(37 * 3600L));
        when(userMapper.findByEmail("a@example.com")).thenReturn(user);
        when(requestMapper.findPendingByUserId("u1")).thenReturn(null);

        Map<String, String> body = service.requestReactivation("a@example.com", PASSWORD);

        assertThat(body.get("status")).isEqualTo("PENDING");
        ArgumentCaptor<CommunityAccountReactivationRequest> captor =
                ArgumentCaptor.forClass(CommunityAccountReactivationRequest.class);
        verify(requestMapper).insert(captor.capture());
        assertThat(captor.getValue().getUserId()).isEqualTo("u1");
        assertThat(captor.getValue().getStatus()).isEqualTo("PENDING");
    }

    @Test
    void bannedAccountCanRequestReactivation() {
        CommunityUser user = suspended("u1", Instant.now());
        user.setStatus("BANNED");
        when(userMapper.findByEmail("a@example.com")).thenReturn(user);
        when(requestMapper.findPendingByUserId("u1")).thenReturn(null);

        Map<String, String> body = service.requestReactivation("a@example.com", PASSWORD);

        assertThat(body.get("status")).isEqualTo("PENDING");
        verify(requestMapper).insert(any(CommunityAccountReactivationRequest.class));
    }

    @Test
    void applyWithin36HoursIsRejected() {
        CommunityUser user = suspended("u1", Instant.now().minusSeconds(60));
        when(userMapper.findByEmail("a@example.com")).thenReturn(user);

        assertThatThrownBy(() -> service.requestReactivation("a@example.com", PASSWORD))
                .isInstanceOf(ContractException.class)
                .extracting(ex -> ((ContractException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CONFLICT);
        verify(requestMapper, never()).insert(any());
    }

    @Test
    void sessionCancelUsesFreshUserRow() {
        CommunityUser stale = suspended("u1", Instant.now().minusSeconds(10));
        CommunityUser fresh = suspended("u1", Instant.now().minusSeconds(10));
        when(userMapper.selectById("u1")).thenReturn(fresh);

        service.cancelWithSession(stale);

        verify(userMapper).restoreActive("u1");
    }

    @Test
    void adminListJoinsUserAndProfile() {
        CommunityAccountReactivationRequest row = pending("req-1", "u1");
        when(requestMapper.listRecent("PENDING")).thenReturn(List.of(row));
        CommunityUser user = suspended("u1", Instant.parse("2026-11-01T00:00:00Z"));
        when(userMapper.selectBatchIds(List.of("u1"))).thenReturn(List.of(user));
        CommunityProfile profile = new CommunityProfile();
        profile.setUserId("u1");
        profile.setUsername("alice");
        profile.setDisplayName("Alice");
        when(profileMapper.findByUserIds(List.of("u1"))).thenReturn(List.of(profile));

        List<ReactivationRequestAdminView> views = service.listRequests("pending");

        assertThat(views).hasSize(1);
        assertThat(views.get(0).getEmail()).isEqualTo("a@example.com");
        assertThat(views.get(0).getUsername()).isEqualTo("alice");
        assertThat(views.get(0).getRequestStatus()).isEqualTo("PENDING");
    }

    @Test
    void adminApproveRestoresAccount() {
        when(requestMapper.selectById("req-1")).thenReturn(pending("req-1", "u1"));
        CommunityUser user = suspended("u1", Instant.now().minusSeconds(40 * 3600L));
        when(userMapper.selectById("u1")).thenReturn(user);

        service.approveRequest("req-1");

        verify(userMapper).restoreActive("u1");
        verify(requestMapper).approvePending(eq("u1"), any(Instant.class));
    }

    @Test
    void adminRejectDoesNotRestore() {
        when(requestMapper.selectById("req-1")).thenReturn(pending("req-1", "u1"));
        when(requestMapper.rejectById(eq("req-1"), any(Instant.class))).thenReturn(1);

        service.rejectRequest("req-1");

        verify(userMapper, never()).restoreActive(any());
        verify(requestMapper).rejectById(eq("req-1"), any(Instant.class));
    }

    private static CommunityAccountReactivationRequest pending(String id, String userId) {
        CommunityAccountReactivationRequest row = new CommunityAccountReactivationRequest();
        row.setId(id);
        row.setUserId(userId);
        row.setStatus("PENDING");
        row.setCreatedAt(Instant.parse("2026-11-28T00:00:00Z"));
        return row;
    }

    private static CommunityUser suspended(String id, Instant deactivatedAt) {
        CommunityUser user = new CommunityUser();
        user.setId(id);
        user.setEmail("a@example.com");
        user.setPasswordHash(PasswordSupport.hash(PASSWORD));
        user.setStatus("SUSPENDED");
        user.setDeactivatedAt(deactivatedAt);
        return user;
    }
}
