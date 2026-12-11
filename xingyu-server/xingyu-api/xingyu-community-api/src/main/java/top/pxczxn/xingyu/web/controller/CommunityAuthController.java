package top.pxczxn.xingyu.web.controller;

import top.pxczxn.xingyu.community.dto.LoginResult;
import top.pxczxn.xingyu.community.dto.RegisterResponse;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;
import top.pxczxn.xingyu.community.service.CommunityAccountService;
import top.pxczxn.xingyu.community.service.DeactivationRecoveryService;
import top.pxczxn.xingyu.community.service.RecentAuthenticationService;
import top.pxczxn.xingyu.system.service.CaptchaService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class CommunityAuthController {

    private final CommunityAccountService accountService;
    private final RecentAuthenticationService recentAuthenticationService;
    private final CaptchaService captchaService;
    private final DeactivationRecoveryService deactivationRecoveryService;

    @PostMapping("/register")
    public RegisterResponse register(
            @RequestBody Map<String, String> body,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        return accountService.register(
                body.get("email"),
                body.get("username"),
                body.get("password"),
                body.get("termsVersion"),
                body.get("phone"),
                body.get("smsCode"),
                body.get("uuid"),
                body.get("code"),
                idempotencyKey);
    }

    @PostMapping("/sms/register")
    public Map<String, Object> sendRegisterSms(@RequestBody Map<String, String> body) {
        return accountService.sendRegisterSmsCode(body.get("phone"));
    }

    @GetMapping("/captcha")
    public Map<String, Object> captcha() {
        return captchaService.generateImageCaptcha();
    }

    @PostMapping("/login")
    public Map<String, Object> login(
            @RequestBody Map<String, Object> body,
            @RequestHeader(value = "User-Agent", required = false) String userAgent,
            jakarta.servlet.http.HttpServletRequest request,
            jakarta.servlet.http.HttpServletResponse response) {
        String login = body.get("login") != null ? body.get("login").toString() : null;
        String password = body.get("password") != null ? body.get("password").toString() : null;
        boolean rememberMe = Boolean.TRUE.equals(body.get("rememberMe"));
        String uuid = body.get("uuid") != null ? body.get("uuid").toString() : null;
        String code = body.get("code") != null ? body.get("code").toString() : null;
        LoginResult loginResult = accountService.login(
                login, password, rememberMe, uuid, code, userAgent, hashIp(request.getRemoteAddr()));
        response.setHeader("satoken", loginResult.getToken());
        return Map.of(
                "token", loginResult.getToken(),
                "mustChangePassword", loginResult.isMustChangePassword());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader(value = "satoken", required = false) String token) {
        accountService.logout(token);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/email/verify")
    public Map<String, String> verifyEmail(@RequestBody Map<String, String> body) {
        return accountService.verifyEmail(body.get("token"));
    }

    @PostMapping("/email/resend")
    public Map<String, Object> resend(@RequestBody Map<String, String> body) {
        return accountService.resendVerification(body.get("email"));
    }

    /**
     * 报告「非本人发起的邮箱换绑」（2026-11-28）。
     *
     * <p>公开端点（不在 CommunityAuthInterceptor 列表里，与 /email/verify 同构）：
     * 仅凭旧邮箱告警邮件里的 token 授权，不要求登录态——攻击者的会话可能仍有效，
     * 强制登录会挡住真实用户。该端点只冻结 pending 申请 + 撤销全部会话，不改邮箱。
     */
    @PostMapping("/email/change/report")
    public Map<String, String> reportEmailChange(@RequestBody Map<String, String> body) {
        return accountService.reportEmailChange(body.get("token"));
    }

    /**
     * 旧版邮件长 token 停用确认（公开端点）。6 位验证码必须走登录态 /me 入口。
     */
    @PostMapping("/account/deactivate/confirm")
    public Map<String, String> confirmAccountDeactivation(@RequestBody Map<String, String> body) {
        return accountService.confirmAccountDeactivation(body.get("token"));
    }

    /**
     * 停用后 36 小时内，凭账号密码立即取消停用。不要求登录态（24–36h 已无法拿到会话）。
     */
    @PostMapping("/account/deactivation/cancel")
    public ResponseEntity<Void> cancelDeactivation(@RequestBody Map<String, String> body) {
        deactivationRecoveryService.cancelWithCredentials(body.get("login"), body.get("password"));
        return ResponseEntity.noContent().build();
    }

    /**
     * 停用超过 36 小时后提交恢复申请。不立即恢复账号。
     */
    @PostMapping("/account/deactivation/reactivation-request")
    public Map<String, String> requestReactivation(@RequestBody Map<String, String> body) {
        return deactivationRecoveryService.requestReactivation(body.get("login"), body.get("password"));
    }

    @PostMapping("/password-recovery")
    public Map<String, Object> passwordRecovery(@RequestBody Map<String, String> body) {
        return accountService.requestPasswordRecovery(body.get("login"));
    }

    @PostMapping("/password-reset")
    public Map<String, String> passwordReset(@RequestBody Map<String, String> body) {
        String token = body.get("token");
        if (token != null && !token.isBlank()) {
            return accountService.resetPassword(token, body.get("password"));
        }
        return accountService.resetPasswordWithCode(body.get("login"), body.get("code"), body.get("password"));
    }

    @PostMapping("/re-authenticate")
    public Map<String, Object> reAuthenticate(@RequestBody Map<String, String> body) {
        return recentAuthenticationService.reAuthenticate(
                CommunityAuthContext.requireUser(),
                CommunityAuthContext.requireSession(),
                body.get("password"));
    }

    private static String hashIp(String ip) {
        if (ip == null) {
            return null;
        }
        return top.pxczxn.xingyu.community.support.TokenSupport.sha256(ip);
    }
}
