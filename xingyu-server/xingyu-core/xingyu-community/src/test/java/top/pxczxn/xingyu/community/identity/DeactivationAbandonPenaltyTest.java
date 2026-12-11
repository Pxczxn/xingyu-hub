package top.pxczxn.xingyu.community.identity;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeactivationAbandonPenaltyTest {

    @Test
    void firstThreeStrikesAreFreeTries() {
        assertEquals(Duration.ZERO, DeactivationAbandonPenalty.durationForStrike(1));
        assertEquals(Duration.ZERO, DeactivationAbandonPenalty.durationForStrike(3));
        assertFalse(DeactivationAbandonPenalty.bansAccount(3));
        Instant now = Instant.parse("2026-11-29T07:00:00Z");
        assertNull(DeactivationAbandonPenalty.cooldownUntil(1, now));
        assertNull(DeactivationAbandonPenalty.cooldownUntil(3, now));
    }

    @Test
    void cooldownStartsAfterThreeTries() {
        assertEquals(Duration.ofHours(24), DeactivationAbandonPenalty.durationForStrike(4));
        assertEquals(Duration.ofDays(7), DeactivationAbandonPenalty.durationForStrike(5));
        assertEquals(Duration.ofDays(30), DeactivationAbandonPenalty.durationForStrike(6));
        assertFalse(DeactivationAbandonPenalty.bansAccount(6));
        Instant now = Instant.parse("2026-11-29T07:00:00Z");
        assertEquals(Instant.parse("2026-11-30T07:00:00Z"), DeactivationAbandonPenalty.cooldownUntil(4, now));
    }

    @Test
    void seventhStrikeBansUntilAdminApproves() {
        assertEquals(Duration.ZERO, DeactivationAbandonPenalty.durationForStrike(7));
        assertTrue(DeactivationAbandonPenalty.bansAccount(7));
        assertTrue(DeactivationAbandonPenalty.bansAccount(8));
        Instant now = Instant.parse("2026-11-29T07:00:00Z");
        assertNull(DeactivationAbandonPenalty.cooldownUntil(7, now));
    }
}
