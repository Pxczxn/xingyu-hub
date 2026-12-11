package top.pxczxn.xingyu.community.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.dto.ReactivationRequestAdminView;
import top.pxczxn.xingyu.community.entity.CommunityAccountReactivationRequest;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.identity.CommunityAccountStatusRules;
import top.pxczxn.xingyu.community.identity.DeactivationGrace;
import top.pxczxn.xingyu.community.identity.DeactivationPhase;
import top.pxczxn.xingyu.community.mapper.AuthSecurityEventMapper;
import top.pxczxn.xingyu.community.mapper.CommunityAccountReactivationRequestMapper;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.support.PasswordSupport;
import top.pxczxn.xingyu.community.support.TokenSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DeactivationRecoveryService {

    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_PENDING = "PENDING";

    private final CommunityUserMapper userMapper;
    private final CommunityProfileMapper profileMapper;
    private final CommunityAccountReactivationRequestMapper reactivationRequestMapper;
    private final AuthSecurityEventMapper securityEventMapper;

    @Transactional
    public void cancelWithSession(CommunityUser user) {
        restoreIfSelfCancellable(requireCurrent(user), Instant.now());
    }

    @Transactional
    public void cancelWithCredentials(String login, String password) {
        CommunityUser user = requireUserWithPassword(login, password);
        restoreIfSelfCancellable(user, Instant.now());
    }

    @Transactional
    public Map<String, String> requestReactivation(String login, String password) {
        CommunityUser user = requireUserWithPassword(login, password);
        Instant now = Instant.now();
        if (!CommunityAccountStatusRules.BANNED.equals(user.getStatus())) {
            DeactivationPhase phase = DeactivationGrace.phase(user, now);
            if (phase != DeactivationPhase.APPLY_ONLY) {
                throw new ContractException(ErrorCode.CONFLICT, "仍可自行取消停用，无需申请");
            }
        }
        CommunityAccountReactivationRequest existing = reactivationRequestMapper.findPendingByUserId(user.getId());
        if (existing != null) {
            return Map.of("status", STATUS_PENDING);
        }
        CommunityAccountReactivationRequest request = new CommunityAccountReactivationRequest();
        request.setId(TokenSupport.newId());
        request.setUserId(user.getId());
        request.setStatus(STATUS_PENDING);
        request.setCreatedAt(now);
        reactivationRequestMapper.insert(request);
        securityEventMapper.insert(user.getId(), "ACCOUNT_REACTIVATION_REQUESTED", "self-service after 36h", null, now);
        return Map.of("status", STATUS_PENDING);
    }

    @Transactional
    public void restoreByAdmin(String userId) {
        CommunityUser user = userMapper.selectById(userId);
        if (user == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "用户不存在");
        }
        if (STATUS_ACTIVE.equals(user.getStatus())) {
            return;
        }
        restore(user, Instant.now(), "restored by admin");
    }

    public List<ReactivationRequestAdminView> listRequests(String status) {
        String normalized = status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        List<CommunityAccountReactivationRequest> rows = reactivationRequestMapper.listRecent(normalized);
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> userIds = rows.stream().map(CommunityAccountReactivationRequest::getUserId).distinct().toList();
        Map<String, CommunityUser> users = new HashMap<>();
        for (CommunityUser user : userMapper.selectBatchIds(userIds)) {
            users.put(user.getId(), user);
        }
        Map<String, CommunityProfile> profiles = profileMapper.findByUserIds(userIds).stream()
                .collect(Collectors.toMap(CommunityProfile::getUserId, profile -> profile, (a, b) -> a));
        List<ReactivationRequestAdminView> views = new ArrayList<>(rows.size());
        for (CommunityAccountReactivationRequest row : rows) {
            CommunityUser user = users.get(row.getUserId());
            CommunityProfile profile = profiles.get(row.getUserId());
            views.add(ReactivationRequestAdminView.builder()
                    .id(row.getId())
                    .userId(row.getUserId())
                    .email(user != null ? user.getEmail() : null)
                    .username(profile != null ? profile.getUsername() : null)
                    .displayName(profile != null ? profile.getDisplayName() : null)
                    .userStatus(user != null ? user.getStatus() : null)
                    .requestStatus(row.getStatus())
                    .deactivatedAt(user != null && user.getDeactivatedAt() != null ? user.getDeactivatedAt().toString() : null)
                    .createdAt(row.getCreatedAt() != null ? row.getCreatedAt().toString() : null)
                    .resolvedAt(row.getResolvedAt() != null ? row.getResolvedAt().toString() : null)
                    .build());
        }
        return views;
    }

    @Transactional
    public void approveRequest(String requestId) {
        CommunityAccountReactivationRequest request = requirePending(requestId);
        restoreByAdmin(request.getUserId());
    }

    @Transactional
    public void rejectRequest(String requestId) {
        requirePending(requestId);
        Instant now = Instant.now();
        if (reactivationRequestMapper.rejectById(requestId, now) == 0) {
            throw new ContractException(ErrorCode.CONFLICT, "申请已被处理");
        }
        CommunityAccountReactivationRequest request = reactivationRequestMapper.selectById(requestId);
        if (request != null) {
            securityEventMapper.insert(request.getUserId(), "ACCOUNT_REACTIVATION_REJECTED", "rejected by admin", null, now);
        }
    }

    private CommunityAccountReactivationRequest requirePending(String requestId) {
        if (requestId == null || requestId.isBlank()) {
            throw new ContractException(ErrorCode.NOT_FOUND, "申请不存在");
        }
        CommunityAccountReactivationRequest request = reactivationRequestMapper.selectById(requestId);
        if (request == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "申请不存在");
        }
        if (!STATUS_PENDING.equals(request.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "申请已被处理");
        }
        return request;
    }

    private CommunityUser requireCurrent(CommunityUser user) {
        if (user == null || user.getId() == null) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED);
        }
        CommunityUser fresh = userMapper.selectById(user.getId());
        if (fresh == null) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED);
        }
        return fresh;
    }

    private void restoreIfSelfCancellable(CommunityUser user, Instant now) {
        DeactivationPhase phase = DeactivationGrace.phase(user, now);
        if (DeactivationGrace.allowsSelfCancel(phase)) {
            restore(user, now, "self-service cancel");
            return;
        }
        if (phase == DeactivationPhase.NONE) {
            return;
        }
        throw new ContractException(
                ErrorCode.ACCOUNT_DEACTIVATION_APPLY,
                "账号已停用超过 36 小时，请申请恢复");
    }

    private void restore(CommunityUser user, Instant now, String detail) {
        userMapper.restoreActive(user.getId());
        reactivationRequestMapper.approvePending(user.getId(), now);
        securityEventMapper.insert(user.getId(), "ACCOUNT_REACTIVATED", detail, null, now);
    }

    private CommunityUser requireUserWithPassword(String login, String password) {
        if (login == null || login.isBlank()) {
            throw new FieldContractException("login", "请输入账号");
        }
        if (password == null || password.isBlank()) {
            throw new FieldContractException("password", "请输入密码");
        }
        String normalized = login.trim().toLowerCase(Locale.ROOT);
        CommunityUser user = userMapper.findByEmail(normalized);
        if (user == null) {
            CommunityProfile profile = profileMapper.findByUsername(normalized);
            if (profile != null) {
                user = userMapper.selectById(profile.getUserId());
            }
        }
        if (user == null || !PasswordSupport.matches(password, user.getPasswordHash())) {
            throw new ContractException(ErrorCode.AUTH_INVALID_CREDENTIALS);
        }
        return user;
    }
}
