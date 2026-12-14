package top.pxczxn.xingyu.community.galaxy.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAuditLog;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyAuditLogMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;
import top.pxczxn.xingyu.community.support.TokenSupport;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class GalaxyAuditService {

    private final GalaxyAuditLogMapper auditLogMapper;
    private final GalaxyMapper galaxyMapper;
    private final GalaxyMemberMapper memberMapper;

    public void record(
            String galaxyId,
            String actorType,
            String actorId,
            String action,
            String targetType,
            String targetId,
            String beforeJson,
            String afterJson,
            String reason) {
        GalaxyAuditLog log = new GalaxyAuditLog();
        log.setId(TokenSupport.newId());
        log.setGalaxyId(galaxyId);
        log.setActorType(actorType);
        log.setActorId(actorId);
        log.setAction(action);
        log.setTargetType(targetType);
        log.setTargetId(targetId);
        log.setBeforeJson(beforeJson);
        log.setAfterJson(afterJson);
        log.setReason(reason);
        log.setCreatedAt(Instant.now());
        auditLogMapper.insert(log);
    }

    public List<GalaxyAuditLog> listForMember(CommunityUser user, String slug, int limit) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "仅星系成员可查看审计日志");
        }
        int effective = limit <= 0 ? 50 : Math.min(limit, 200);
        return auditLogMapper.listByGalaxy(galaxy.getId(), effective);
    }
}
