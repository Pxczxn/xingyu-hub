package top.pxczxn.xingyu.community.galaxy.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.entity.CommunitySession;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyMemberBan;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyMemberBanMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.service.NotificationService;
import top.pxczxn.xingyu.community.service.RecentAuthenticationService;
import top.pxczxn.xingyu.community.support.TokenSupport;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
@RequiredArgsConstructor
public class GalaxyMembershipService {

    private final GalaxyMapper galaxyMapper;
    private final GalaxyMemberMapper memberMapper;
    private final GalaxyMemberBanMapper banMapper;
    private final RecentAuthenticationService recentAuthenticationService;
    private final GalaxyAuditService auditService;
    private final NotificationService notificationService;

    @Transactional
    public void updateMemberRole(CommunityUser operator, String slug, String targetUserId, String newRole) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember operatorMember = requireMember(galaxy.getId(), operator.getId());
        String operatorRole = GalaxyRoleSupport.normalize(operatorMember.getRole());
        GalaxyRoleSupport.requireAtLeast(operatorRole, GalaxyRoleSupport.ADMIN, "仅管理员或星主可调整成员角色");

        String targetRole = GalaxyRoleSupport.normalize(newRole);
        if (GalaxyRoleSupport.OWNER.equals(targetRole)) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "请通过转让星主功能移交 OWNER");
        }
        GalaxyMember targetMember = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (targetMember == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "成员不存在");
        }
        String currentTargetRole = GalaxyRoleSupport.normalize(targetMember.getRole());
        if (GalaxyRoleSupport.OWNER.equals(currentTargetRole)) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "不可调整星主角色");
        }
        if (GalaxyRoleSupport.ADMIN.equals(operatorRole)
                && (GalaxyRoleSupport.ADMIN.equals(currentTargetRole) || GalaxyRoleSupport.ADMIN.equals(targetRole))) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "管理员不可任免同级管理员");
        }

        targetMember.setRole(targetRole);
        memberMapper.updateById(targetMember);
        auditService.record(
                galaxy.getId(),
                "USER",
                operator.getId(),
                "MEMBER_ROLE_CHANGED",
                "USER",
                targetUserId,
                currentTargetRole,
                targetRole,
                null);
    }

    @Transactional
    public void transferOwnerWithReauth(
            CommunityUser operator,
            CommunitySession session,
            String recentAuthId,
            String slug,
            String targetUserId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember operatorMember = requireMember(galaxy.getId(), operator.getId());
        if (!GalaxyRoleSupport.OWNER.equals(GalaxyRoleSupport.normalize(operatorMember.getRole()))) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "仅星主可转让星主身份");
        }
        if (operator.getId().equals(targetUserId)) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "不能转让给自己");
        }
        GalaxyMember targetMember = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (targetMember == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "目标用户不是该星系成员");
        }
        recentAuthenticationService.requireAndConsumeRecentAuth(operator, session, recentAuthId);

        String beforeTargetRole = GalaxyRoleSupport.normalize(targetMember.getRole());
        operatorMember.setRole(GalaxyRoleSupport.ADMIN);
        targetMember.setRole(GalaxyRoleSupport.OWNER);
        memberMapper.updateById(operatorMember);
        memberMapper.updateById(targetMember);

        auditService.record(
                galaxy.getId(),
                "USER",
                operator.getId(),
                "OWNER_TRANSFERRED",
                "USER",
                targetUserId,
                beforeTargetRole,
                GalaxyRoleSupport.OWNER,
                null);
        notificationService.notifyGalaxyEvent(
                targetUserId,
                operator.getId(),
                "你已成为星系「" + galaxy.getName() + "」的星主",
                "原星主已将星系管理权移交给你");
    }

    @Transactional
    public GalaxyMemberBan banMember(
            CommunityUser operator,
            String slug,
            String targetUserId,
            String reason,
            Integer durationDays) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember operatorMember = requireMember(galaxy.getId(), operator.getId());
        String operatorRole = GalaxyRoleSupport.normalize(operatorMember.getRole());
        GalaxyRoleSupport.requireAtLeast(operatorRole, GalaxyRoleSupport.ADMIN, "仅管理员或星主可执行拉黑");

        GalaxyMember targetMember = memberMapper.findByGalaxyAndUser(galaxy.getId(), targetUserId);
        if (targetMember != null) {
            String targetRole = GalaxyRoleSupport.normalize(targetMember.getRole());
            if (GalaxyRoleSupport.rank(targetRole) >= GalaxyRoleSupport.rank(operatorRole)) {
                throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "不可拉黑同级或更高权限成员");
            }
            memberMapper.deleteById(targetMember.getId());
        }

        Instant now = Instant.now();
        GalaxyMemberBan ban = new GalaxyMemberBan();
        ban.setId(TokenSupport.newId());
        ban.setGalaxyId(galaxy.getId());
        ban.setUserId(targetUserId);
        ban.setOperatorId(operator.getId());
        ban.setReason(reason);
        ban.setExpiresAt(durationDays == null || durationDays <= 0 ? null : now.plus(durationDays, ChronoUnit.DAYS));
        ban.setStatus("ACTIVE");
        ban.setCreatedAt(now);
        banMapper.insert(ban);

        auditService.record(galaxy.getId(), "USER", operator.getId(), "MEMBER_BANNED", "USER", targetUserId, null, "ACTIVE", reason);
        return ban;
    }

    @Transactional
    public void unbanMember(CommunityUser operator, String slug, String targetUserId) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember operatorMember = requireMember(galaxy.getId(), operator.getId());
        GalaxyRoleSupport.requireAtLeast(operatorMember.getRole(), GalaxyRoleSupport.ADMIN, "仅管理员或星主可解除拉黑");

        GalaxyMemberBan active = banMapper.findActiveBan(galaxy.getId(), targetUserId);
        if (active == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "未找到生效中的拉黑记录");
        }
        active.setStatus("LIFTED");
        active.setLiftedAt(Instant.now());
        banMapper.updateById(active);
        auditService.record(galaxy.getId(), "USER", operator.getId(), "MEMBER_UNBANNED", "USER", targetUserId, "ACTIVE", "LIFTED", null);
    }

    public List<GalaxyMemberBan> listBans(CommunityUser operator, String slug, int limit) {
        Galaxy galaxy = requireGalaxy(slug);
        GalaxyMember operatorMember = requireMember(galaxy.getId(), operator.getId());
        GalaxyRoleSupport.requireAtLeast(operatorMember.getRole(), GalaxyRoleSupport.ADMIN, "仅管理员或星主可查看拉黑列表");
        return banMapper.listActiveByGalaxy(galaxy.getId(), limit <= 0 ? 50 : Math.min(limit, 200));
    }

    private Galaxy requireGalaxy(String slug) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        return galaxy;
    }

    private GalaxyMember requireMember(String galaxyId, String userId) {
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxyId, userId);
        if (member == null) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "你不是该星系成员");
        }
        return member;
    }
}
