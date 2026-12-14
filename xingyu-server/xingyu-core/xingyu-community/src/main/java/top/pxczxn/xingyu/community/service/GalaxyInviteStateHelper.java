package top.pxczxn.xingyu.community.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import top.pxczxn.xingyu.community.mapper.GalaxyInviteMapper;

import java.time.Instant;

/**
 * 独立事务边界的邀请状态辅助服务。
 *
 * <p>当外层 {@code @Transactional} 方法检测到邀请已过期并抛出 {@code ContractException} 时，
 * 通过 {@code REQUIRES_NEW} 独立提交 {@code EXPIRED} 状态，避免随外层异常回滚。
 */
@Service
@RequiredArgsConstructor
public class GalaxyInviteStateHelper {

    private final GalaxyInviteMapper galaxyInviteMapper;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markExpired(String inviteId, Instant now) {
        galaxyInviteMapper.transitionStatusIfPending(inviteId, "EXPIRED", now);
    }
}
