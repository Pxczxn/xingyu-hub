package top.pxczxn.xingyu.community.support;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.UUID;

public final class TokenSupport {
    private static final SecureRandom RANDOM = new SecureRandom();

    private TokenSupport() {
    }

    public static String newId() {
        return UUID.randomUUID().toString();
    }

    public static String newSessionToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    public static String newVerificationToken() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    /** 邮箱验证码：固定位数数字，左侧补零。 */
    public static String newNumericCode(int digits) {
        if (digits < 4 || digits > 8) {
            throw new IllegalArgumentException("digits");
        }
        int bound = 1;
        for (int i = 0; i < digits; i++) {
            bound *= 10;
        }
        return String.format("%0" + digits + "d", RANDOM.nextInt(bound));
    }

    public static String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
