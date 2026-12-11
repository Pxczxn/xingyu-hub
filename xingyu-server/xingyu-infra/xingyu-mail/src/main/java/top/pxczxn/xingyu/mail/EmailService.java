package top.pxczxn.xingyu.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import jakarta.mail.internet.MimeMessage;
import java.util.Properties;

/**
 * 邮件服务
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private final MailConfigProvider configProvider;

    /**
     * 动态创建 JavaMailSender
     * 根据数据库配置动态创建邮件发送器
     */
    private JavaMailSender createMailSender() {
        JavaMailSenderImpl mailSender = new JavaMailSenderImpl();
        
        // 从配置中获取邮件服务器信息
        String host = configProvider.getEmailHost();
        int port = configProvider.getEmailPort();
        String username = configProvider.getEmailUsername();
        String password = configProvider.getEmailPassword();
        boolean ssl = configProvider.isEmailSsl();
        
        mailSender.setHost(host);
        mailSender.setPort(port);
        mailSender.setUsername(username);
        mailSender.setPassword(password);
        mailSender.setDefaultEncoding("UTF-8");
        
        // 配置邮件属性
        Properties props = mailSender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.connectiontimeout", "10000");
        
        if (ssl) {
            props.put("mail.smtp.ssl.enable", "true");
            props.put("mail.smtp.ssl.trust", host);
            props.put("mail.smtp.socketFactory.class", "javax.net.ssl.SSLSocketFactory");
            props.put("mail.smtp.socketFactory.port", String.valueOf(port));
        } else {
            props.put("mail.smtp.starttls.enable", "true");
            props.put("mail.smtp.starttls.required", "true");
        }
        
        return mailSender;
    }

    /**
     * 发送简单文本邮件
     *
     * @param to      收件人
     * @param subject 主题
     * @param content 内容
     */
    public void sendSimpleMail(String to, String subject, String content) {
        if (!configProvider.isEmailEnabled()) {
            throw new RuntimeException("邮件服务未启用");
        }
        
        try {
            JavaMailSender mailSender = createMailSender();
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(getFromAddress());
            message.setTo(to);
            message.setSubject(subject);
            message.setText(content);
            long started = System.nanoTime();
            mailSender.send(message);
            long elapsedMs = (System.nanoTime() - started) / 1_000_000L;
            log.info("simple mail sent to={} subject={} elapsedMs={}", MailLogSupport.maskEmail(to), subject, elapsedMs);
        } catch (Exception e) {
            log.warn("simple mail failed to={} subject={} error={}",
                    MailLogSupport.maskEmail(to), subject, MailLogSupport.sanitizeException(e));
            throw new RuntimeException("邮件发送失败");
        }
    }

    /**
     * 发送HTML邮件
     *
     * @param to      收件人
     * @param subject 主题
     * @param content HTML内容
     */
    public void sendHtmlMail(String to, String subject, String content) {
        if (!configProvider.isEmailEnabled()) {
            throw new RuntimeException("邮件服务未启用");
        }
        
        try {
            JavaMailSender mailSender = createMailSender();
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(getFromAddress());
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(content, true);
            long started = System.nanoTime();
            mailSender.send(message);
            long elapsedMs = (System.nanoTime() - started) / 1_000_000L;
            log.info("html mail sent to={} subject={} elapsedMs={}", MailLogSupport.maskEmail(to), subject, elapsedMs);
        } catch (Exception e) {
            log.warn("html mail failed to={} subject={} error={}",
                    MailLogSupport.maskEmail(to), subject, MailLogSupport.sanitizeException(e));
            throw new RuntimeException("邮件发送失败");
        }
    }

    /**
     * 发送测试邮件
     *
     * @param to 收件人邮箱
     */
    public void sendTestMail(String to) {
        String siteName = configProvider.getSiteName();
        String subject = "【" + siteName + "】测试邮件";
        sendSimpleMail(to, subject, MailLogSupport.testMailBody(siteName));
    }

    /**
     * 发送验证码邮件
     *
     * @param to     收件人
     * @param code   验证码
     * @param expire 过期时间（分钟）
     */
    public void sendVerifyCode(String to, String code, int expire) {
        String template = configProvider.getEmailTemplateVerifyCode();
        String content = applyCodeAndExpire(template, code, expire);
        
        String siteName = configProvider.getSiteName();
        String subject = "【" + siteName + "】验证码";
        
        sendSimpleMail(to, subject, content);
    }

    /**
     * 发送重置密码邮件
     *
     * @param to     收件人
     * @param code   验证码
     * @param expire 过期时间（分钟）
     */
    public void sendResetPassword(String to, String code, int expire) {
        String template = configProvider.getEmailTemplateResetPassword();
        String content = applyCodeAndExpire(template, code, expire);
        
        String siteName = configProvider.getSiteName();
        String subject = "【" + siteName + "】重置密码";
        
        sendSimpleMail(to, subject, content);
    }

    /**
     * 发送社区邮箱验证链接
     */
    public void sendEmailVerificationLink(String to, String link, String subject) {
        String template = configProvider.getEmailTemplateVerifyEmailLink();
        String siteName = configProvider.getSiteName();
        String content = applyAccountTokens(template, link, siteName, null, null);
        if (subject == null || subject.isBlank()) {
            subject = "【" + siteName + "】邮箱验证";
        }
        sendSimpleMail(to, subject, content);
    }

    /**
     * 发送社区密码重置链接（可选附带 6 位验证码）
     */
    public void sendPasswordResetLink(String to, String link) {
        sendPasswordResetLink(to, link, null);
    }

    public void sendPasswordResetLink(String to, String link, String code) {
        String template = configProvider.getEmailTemplatePasswordResetLink();
        String siteName = configProvider.getSiteName();
        String content = applyAccountTokens(template, link, siteName, null, null);
        if (code != null && !code.isBlank()) {
            content = content + "\n\n您也可以在找回密码页面输入以下 6 位验证码（15 分钟内有效）：" + code;
        }
        String subject = "【" + siteName + "】重置密码";
        sendSimpleMail(to, subject, content);
    }

    /**
     * 发送邮箱换绑安全告警（发往旧邮箱）。
     *
     * <p>与验证链接的区别：这封邮件只告知「有人申请改绑」并给出报告异常的入口，
     * 不证明收信权、也不提供任何改回邮箱的能力——报告入口只冻结本次申请。
     */
    public void sendAccountDeactivationCode(String to, String code, int expire) {
        String template = configProvider.getEmailTemplateAccountDeactivation();
        String content = applyCodeAndExpire(template, code, expire);
        String siteName = configProvider.getSiteName();
        String subject = "【" + siteName + "】账号停用验证码";
        sendSimpleMail(to, subject, content);
    }

    public void sendEmailChangeAlert(String to, String newEmail, String link) {
        String template = configProvider.getEmailTemplateEmailChangeAlert();
        String siteName = configProvider.getSiteName();
        String content = applyAccountTokens(template, link, siteName, newEmail, null);
        String subject = "【" + siteName + "】登录邮箱变更提醒";
        sendSimpleMail(to, subject, content);
    }

    /**
     * 发送社区注册欢迎邮件
     */
    public void sendWelcomeEmail(String to, String username) {
        if (!configProvider.isEmailEnabled()) {
            throw new RuntimeException("邮件服务未启用");
        }
        String template = configProvider.getEmailTemplateWelcome();
        String siteName = configProvider.getSiteName();
        String content = applyAccountTokens(template, null, siteName, null, username);
        String subject = "欢迎加入" + siteName;
        sendSimpleMail(to, subject, content);
    }

    private static String applyCodeAndExpire(String template, String code, int expire) {
        String value = code == null ? "" : code;
        String minutes = String.valueOf(expire);
        return template
                .replace("{验证码}", value)
                .replace("{code}", value)
                .replace("{有效期}", minutes)
                .replace("{expire}", minutes);
    }

    private static String applyAccountTokens(
            String template, String link, String siteName, String newEmail, String username) {
        String resolvedLink = link == null ? "" : link;
        String resolvedSite = siteName == null ? "" : siteName;
        String resolvedNewEmail = newEmail == null ? "" : newEmail;
        String resolvedUsername = username == null ? "" : username;
        return template
                .replace("{链接}", resolvedLink)
                .replace("{link}", resolvedLink)
                .replace("{站点名称}", resolvedSite)
                .replace("{siteName}", resolvedSite)
                .replace("{新邮箱}", resolvedNewEmail)
                .replace("{newEmail}", resolvedNewEmail)
                .replace("{用户名}", resolvedUsername)
                .replace("{username}", resolvedUsername);
    }

    /**
     * 获取发件人地址
     */
    private String getFromAddress() {
        String fromName = configProvider.getEmailFromName();
        String username = configProvider.getEmailUsername();
        
        if (fromName != null && !fromName.isEmpty()) {
            return fromName + " <" + username + ">";
        }
        return username;
    }
}

