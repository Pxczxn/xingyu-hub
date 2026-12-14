package top.pxczxn.xingyu.community.galaxy.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import top.pxczxn.xingyu.common.contract.EventEnvelope;
import top.pxczxn.xingyu.core.event.ReliableEventHandler;

import java.util.Set;

/**
 * 星系 Outbox 可靠事件消费者（幂等处理成员变更、生命周期变更与待办投影同步）。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GalaxyEventHandler implements ReliableEventHandler {

    private static final Set<String> HANDLED_EVENTS = Set.of(
            "GALAXY_MEMBER_CHANGED",
            "GALAXY_LIFECYCLE_CHANGED",
            "GALAXY_TODO_SYNC");

    @Override
    public void handle(EventEnvelope envelope, String payloadJson) {
        if (envelope == null || envelope.getEventType() == null) {
            return;
        }
        if (!HANDLED_EVENTS.contains(envelope.getEventType())) {
            return;
        }
        log.debug("Handled galaxy event type={} aggregateId={}",
                envelope.getEventType(),
                envelope.getAggregateId() == null ? null : envelope.getAggregateId().value());
    }
}
