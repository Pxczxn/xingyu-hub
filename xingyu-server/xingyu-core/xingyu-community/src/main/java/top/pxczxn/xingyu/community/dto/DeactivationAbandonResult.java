package top.pxczxn.xingyu.community.dto;

import java.time.Instant;

public record DeactivationAbandonResult(int strike, Instant cooldownUntil, boolean banned) {
}
