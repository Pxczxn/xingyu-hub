package top.pxczxn.xingyu.community.galaxy.task;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyContentInviteMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentSubmissionMapper;

import java.time.Instant;

/**
 * 定时过期超 14 天未审投稿与超 7 天未接受作品收录邀请。
 */
@Slf4j
@Component("galaxySubmissionExpireTask")
@RequiredArgsConstructor
public class GalaxySubmissionExpireTask {

    private final GalaxyContentSubmissionMapper submissionMapper;
    private final GalaxyContentInviteMapper contentInviteMapper;

    @Scheduled(fixedDelay = 900_000, initialDelay = 60_000)
    public void expirePending() {
        Instant now = Instant.now();
        int expiredSubs = submissionMapper.expirePendingBefore(now);
        int expiredInvites = contentInviteMapper.expirePendingBefore(now);
        if (expiredSubs > 0 || expiredInvites > 0) {
            log.info("GalaxySubmissionExpireTask expired submissions={} contentInvites={}",
                    expiredSubs, expiredInvites);
        }
    }
}
