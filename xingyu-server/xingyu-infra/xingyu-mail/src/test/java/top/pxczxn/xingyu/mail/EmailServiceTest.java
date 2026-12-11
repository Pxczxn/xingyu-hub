package top.pxczxn.xingyu.mail;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EmailServiceTest {

    @Test
    void sendTestMailBodyOmitsSmtpHostAndCredentials() {
        MailConfigProvider config = mock(MailConfigProvider.class);
        when(config.getSiteName()).thenReturn("星语");
        when(config.isEmailEnabled()).thenReturn(true);
        EmailService service = spy(new EmailService(config));
        doNothing().when(service).sendSimpleMail(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString());

        service.sendTestMail("reader@example.com");

        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(service).sendSimpleMail(org.mockito.ArgumentMatchers.eq("reader@example.com"),
                org.mockito.ArgumentMatchers.contains("测试邮件"),
                body.capture());
        assertThat(body.getValue())
                .contains("测试邮件")
                .doesNotContain("smtp")
                .doesNotContain("发件服务器")
                .doesNotContain("smtp.qq.com")
                .doesNotContain("password");
    }

    /** 换绑告警邮件（2026-11-28）：发往旧邮箱，正文带新邮箱与报告链接，占位符不得残留。 */
    @Test
    void sendEmailChangeAlertRendersTemplateForOldAddress() {
        MailConfigProvider config = mock(MailConfigProvider.class);
        when(config.getSiteName()).thenReturn("星语");
        when(config.isEmailEnabled()).thenReturn(true);
        when(config.getEmailTemplateEmailChangeAlert())
                .thenReturn("有人申请将{站点名称}账号的邮箱改为 {新邮箱}。若非本人：{链接}");
        EmailService service = spy(new EmailService(config));
        doNothing().when(service).sendSimpleMail(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString());

        service.sendEmailChangeAlert("old@example.com", "new@example.com",
                "https://pxczxn.top/report-email-change?token=abc");

        ArgumentCaptor<String> to = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> subject = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(service).sendSimpleMail(to.capture(), subject.capture(), body.capture());
        assertThat(to.getValue()).isEqualTo("old@example.com");
        assertThat(subject.getValue()).contains("登录邮箱变更提醒");
        assertThat(body.getValue())
                .contains("星语")
                .contains("new@example.com")
                .contains("https://pxczxn.top/report-email-change?token=abc")
                .doesNotContain("{站点名称}")
                .doesNotContain("{siteName}")
                .doesNotContain("{新邮箱}")
                .doesNotContain("{newEmail}")
                .doesNotContain("{链接}")
                .doesNotContain("{link}");
    }

    @Test
    void sendAccountDeactivationCodeUsesDedicatedTemplate() {
        MailConfigProvider config = mock(MailConfigProvider.class);
        when(config.getSiteName()).thenReturn("星语");
        when(config.isEmailEnabled()).thenReturn(true);
        when(config.getEmailTemplateAccountDeactivation())
                .thenReturn("停用确认码 {验证码}，{有效期} 分钟内有效。");
        EmailService service = spy(new EmailService(config));
        doNothing().when(service).sendSimpleMail(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString());

        service.sendAccountDeactivationCode("staff@example.com", "123456", 15);

        ArgumentCaptor<String> subject = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(service).sendSimpleMail(
                org.mockito.ArgumentMatchers.eq("staff@example.com"),
                subject.capture(),
                body.capture());
        assertThat(subject.getValue()).contains("账号停用验证码");
        assertThat(body.getValue())
                .contains("123456")
                .contains("15")
                .doesNotContain("{验证码}")
                .doesNotContain("{code}")
                .doesNotContain("{有效期}")
                .doesNotContain("{expire}");
    }

    @Test
    void sendSimpleMailWhenDisabledThrowsWithoutSmtpDetails() {
        MailConfigProvider config = mock(MailConfigProvider.class);
        when(config.isEmailEnabled()).thenReturn(false);
        when(config.getEmailPassword()).thenReturn("smtp-pass-secret");
        EmailService service = new EmailService(config);

        assertThatThrownBy(() -> service.sendSimpleMail("reader@example.com", "s", "c"))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("邮件服务未启用")
                .hasMessageNotContaining("smtp-pass-secret");
    }
}
