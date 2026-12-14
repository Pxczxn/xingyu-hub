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
import top.pxczxn.xingyu.community.galaxy.entity.GalaxySlugRedirect;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxySlugRedirectMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.service.RecentAuthenticationService;
import top.pxczxn.xingyu.community.support.TokenSupport;

import java.time.Instant;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class GalaxyDirectoryService {

    private final GalaxyMapper galaxyMapper;
    private final GalaxyMemberMapper memberMapper;
    private final GalaxySlugRedirectMapper slugRedirectMapper;
    private final RecentAuthenticationService recentAuthenticationService;
    private final GalaxyAuditService auditService;

    @Transactional
    public Galaxy pauseGalaxy(CommunityUser user, String slug, String reason) {
        Galaxy galaxy = requireOwnerGalaxy(user, slug);
        if ("DISSOLVED".equals(galaxy.getStatus()) || "FROZEN".equals(galaxy.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "当前星系状态不允许暂停");
        }
        String before = galaxy.getStatus();
        galaxy.setStatus("PAUSED");
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "USER", user.getId(), "GALAXY_PAUSED", "GALAXY", galaxy.getId(), before, "PAUSED", reason);
        return galaxy;
    }

    @Transactional
    public Galaxy resumeGalaxy(CommunityUser user, String slug) {
        Galaxy galaxy = requireOwnerGalaxy(user, slug);
        if (!"PAUSED".equals(galaxy.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "仅暂停中的星系可恢复运营");
        }
        galaxy.setStatus("ACTIVE");
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "USER", user.getId(), "GALAXY_RESUMED", "GALAXY", galaxy.getId(), "PAUSED", "ACTIVE", null);
        return galaxy;
    }

    @Transactional
    public void dissolveGalaxy(
            CommunityUser user,
            CommunitySession session,
            String recentAuthId,
            String slug,
            String reason) {
        Galaxy galaxy = requireOwnerGalaxy(user, slug);
        if (Boolean.TRUE.equals(galaxy.getOfficial())) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "官方星系不可由成员发起解散");
        }
        if ("DISSOLVED".equals(galaxy.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "星系已解散");
        }
        recentAuthenticationService.requireAndConsumeRecentAuth(user, session, recentAuthId);
        String before = galaxy.getStatus();
        galaxy.setStatus("DISSOLVED");
        galaxy.setDissolvedAt(Instant.now());
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "USER", user.getId(), "GALAXY_DISSOLVED", "GALAXY", galaxy.getId(), before, "DISSOLVED", reason);
    }

    @Transactional
    public void freezeGalaxyForAdmin(String galaxyId, String operatorId, String reason) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        if ("DISSOLVED".equals(galaxy.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "已解散星系不可冻结");
        }
        String before = galaxy.getStatus();
        galaxy.setStatus("FROZEN");
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "ADMIN", operatorId, "GALAXY_FROZEN", "GALAXY", galaxy.getId(), before, "FROZEN", reason);
    }

    @Transactional
    public void unfreezeGalaxyForAdmin(String galaxyId, String operatorId, String reason) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        if (!"FROZEN".equals(galaxy.getStatus())) {
            throw new ContractException(ErrorCode.CONFLICT, "仅冻结中的星系可解冻");
        }
        galaxy.setStatus("ACTIVE");
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "ADMIN", operatorId, "GALAXY_UNFROZEN", "GALAXY", galaxy.getId(), "FROZEN", "ACTIVE", reason);
    }

    @Transactional
    public Galaxy updateSlugForAdmin(String galaxyId, String newSlug, String operatorId, String reason) {
        Galaxy galaxy = galaxyMapper.selectById(galaxyId);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        String normalized = newSlug == null ? "" : newSlug.trim().toLowerCase(Locale.ROOT);
        if (normalized.isBlank()) {
            throw new ContractException(ErrorCode.VALIDATION_FAILED, "新别名不能为空");
        }
        if (galaxyMapper.findBySlug(normalized) != null || slugRedirectMapper.findByOldSlug(normalized) != null) {
            throw new ContractException(ErrorCode.CONFLICT, "该别名已被占用或已保留");
        }
        String oldSlug = galaxy.getSlug();
        GalaxySlugRedirect redirect = new GalaxySlugRedirect();
        redirect.setId(TokenSupport.newId());
        redirect.setOldSlug(oldSlug);
        redirect.setGalaxyId(galaxy.getId());
        redirect.setCreatedAt(Instant.now());
        slugRedirectMapper.insert(redirect);

        galaxy.setSlug(normalized);
        galaxyMapper.updateById(galaxy);
        auditService.record(galaxy.getId(), "ADMIN", operatorId, "GALAXY_SLUG_CHANGED", "GALAXY", galaxy.getId(), oldSlug, normalized, reason);
        return galaxy;
    }

    private Galaxy requireOwnerGalaxy(CommunityUser user, String slug) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null || !GalaxyRoleSupport.OWNER.equals(GalaxyRoleSupport.normalize(member.getRole()))) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "仅星主可执行此操作");
        }
        return galaxy;
    }
}
