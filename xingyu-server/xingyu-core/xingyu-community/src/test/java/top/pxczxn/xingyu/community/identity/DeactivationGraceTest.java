package top.pxczxn.xingyu.community.identity;

import top.pxczxn.xingyu.community.entity.CommunityUser;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeactivationGraceTest {

    private static final Instant T0 = Instant.parse("2026-11-28T00:00:00Z");

    @Test
    void activeIsNone() {
        CommunityUser user = user("ACTIVE", T0);
        assertEquals(DeactivationPhase.NONE, DeactivationGrace.phase(user, T0.plusSeconds(1)));
        assertTrue(DeactivationGrace.allowsCommunitySession(DeactivationPhase.NONE));
        assertFalse(DeactivationGrace.allowsSelfCancel(DeactivationPhase.NONE));
    }

    @Test
    void first24HoursAreSettingsCancel() {
        CommunityUser user = user("SUSPENDED", T0);
        assertEquals(DeactivationPhase.SETTINGS_CANCEL, DeactivationGrace.phase(user, T0.plusSeconds(1)));
        assertEquals(
                DeactivationPhase.SETTINGS_CANCEL,
                DeactivationGrace.phase(user, T0.plus(DeactivationGrace.SETTINGS_CANCEL_WINDOW).minusSeconds(1)));
        assertTrue(DeactivationGrace.allowsCommunitySession(DeactivationPhase.SETTINGS_CANCEL));
        assertTrue(DeactivationGrace.allowsSelfCancel(DeactivationPhase.SETTINGS_CANCEL));
    }

    @Test
    void hours24To36AreLoginCancel() {
        CommunityUser user = user("SUSPENDED", T0);
        Instant at24 = T0.plus(DeactivationGrace.SETTINGS_CANCEL_WINDOW);
        Instant justBefore36 = T0.plus(DeactivationGrace.LOGIN_CANCEL_WINDOW).minusSeconds(1);
        assertEquals(DeactivationPhase.LOGIN_CANCEL, DeactivationGrace.phase(user, at24));
        assertEquals(DeactivationPhase.LOGIN_CANCEL, DeactivationGrace.phase(user, justBefore36));
        assertFalse(DeactivationGrace.allowsCommunitySession(DeactivationPhase.LOGIN_CANCEL));
        assertTrue(DeactivationGrace.allowsSelfCancel(DeactivationPhase.LOGIN_CANCEL));
    }

    @Test
    void after36HoursIsApplyOnly() {
        CommunityUser user = user("SUSPENDED", T0);
        Instant at36 = T0.plus(DeactivationGrace.LOGIN_CANCEL_WINDOW);
        assertEquals(DeactivationPhase.APPLY_ONLY, DeactivationGrace.phase(user, at36));
        assertFalse(DeactivationGrace.allowsSelfCancel(DeactivationPhase.APPLY_ONLY));
    }

    @Test
    void legacySuspendedWithoutClockIsApplyOnly() {
        CommunityUser user = user("SUSPENDED", null);
        assertEquals(DeactivationPhase.APPLY_ONLY, DeactivationGrace.phase(user, T0));
    }

    private static CommunityUser user(String status, Instant deactivatedAt) {
        CommunityUser user = new CommunityUser();
        user.setStatus(status);
        user.setDeactivatedAt(deactivatedAt);
        return user;
    }
}
