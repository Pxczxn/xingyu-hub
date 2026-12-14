package top.pxczxn.xingyu.web.interceptor;

import com.fasterxml.jackson.databind.ObjectMapper;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.ProblemDetails;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;
import top.pxczxn.xingyu.community.entity.CommunitySession;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.service.CommunityAccountService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
public class CommunityAuthInterceptor implements HandlerInterceptor {

    private final CommunityAccountService accountService;
    private final CommunityUserMapper userMapper;
    private final ObjectMapper objectMapper;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (isPublicRead(request)) {
            // A public read can still be made BY a signed-in user, and some of these endpoints
            // are viewer-dependent (bookmark status is true only for the viewer who saved it).
            // Populate the context when a token is present, and carry on as a guest when it is
            // not — refusing here would break the guest case these endpoints exist for.
            populateContextIfPresent(request);
            return true;
        }
        String token = resolveToken(request);
        CommunitySession session = accountService.requireActiveSession(token);
        CommunityUser user = userMapper.selectById(session.getUserId());
        CommunityAuthContext.set(user, session);
        if (accountService.requiresPasswordChange(user.getId()) && !isPasswordChangeAllowed(request)) {
            writeProblem(
                    response,
                    request,
                    ErrorCode.AUTH_FORBIDDEN,
                    "请先修改密码后再继续使用社区功能");
            return false;
        }
        return true;
    }

    /**
     * Best-effort session resolution for endpoints that also serve guests.
     *
     * <p>An absent, invalid or expired token is NOT an error here — the endpoint is allowed to
     * answer without one — so the request simply continues as a guest.
     */
    private void populateContextIfPresent(HttpServletRequest request) {
        String token = resolveToken(request);
        if (token == null || token.isBlank()) {
            return;
        }
        try {
            CommunitySession session = accountService.requireActiveSession(token);
            CommunityUser user = userMapper.selectById(session.getUserId());
            if (user != null) {
                CommunityAuthContext.set(user, session);
            }
        } catch (Exception ignored) {
            // Treat an unusable token as "not signed in" rather than failing a public read.
        }
    }

    /** 社区会话 token 仅接受请求头，禁止 query 传递（避免 Referer 泄漏与第三方图片诱导）。 */
    private String resolveToken(HttpServletRequest request) {
        String token = request.getHeader("satoken");
        if (token != null && !token.isBlank()) {
            return token;
        }
        return null;
    }

    private boolean isPublicRead(HttpServletRequest request) {
        if (!"GET".equalsIgnoreCase(request.getMethod())) {
            return false;
        }
        String uri = request.getRequestURI();
        return "/api/v1/moments".equals(uri)
                || uri.startsWith("/api/v1/moments/")
                || "/api/v1/me/home".equals(uri)
                // The guest home endpoint. It serves signed-out readers, but for a signed-in
                // one it must still report the session's unread count and the viewer's
                // bookmark state — so it is "public, but carry the identity if there is one".
                // Without this the notification badge was permanently 0.
                || "/api/v1/home".equals(uri)
                // Viewer-dependent, but answerable for a guest (false). Without this the
                // interceptor never ran for the route, the context stayed empty, and the
                // endpoint answered `bookmarked: false` for EVERYONE — including the user who
                // had just bookmarked the object.
                || "/api/v1/bookmarks/status".equals(uri)
                // Only the bounded comment preview is public; full lists and lookup remain authenticated.
                || uri.matches("/api/v1/comments/preview/(ARTICLE|SERIES|article|series)/[^/]+")
                // The like count is public social evidence — every discovery card
                // already reports it to guests (SearchIndexPipelineIntegrationTest
                // pins "点赞数对所有人可见"), yet this route was behind the login
                // wall, so the article page could only say 「点赞」. Allow the one
                // aggregate read; status stays viewer-scoped and still needs a session.
                || uri.matches("/api/v1/likes/(ARTICLE|SERIES|MOMENT|article|series|moment)/[^/]+/count")
                // 话题公开读取（列表/详情/内容聚合/创作者）。following 字段 viewer-dependent，
                // 必须在有 token 时带上身份；游客照常放行（following=null）。
                || uri.startsWith("/api/v1/topics")
                || uri.startsWith("/api/v1/creators")
                || uri.startsWith("/api/v1/series")
                || uri.startsWith("/api/v1/galaxies")
                || uri.startsWith("/api/v1/galaxy-invites/link")
                || uri.startsWith("/api/v1/collaboration/invites/resolve");
    }

    private boolean isPasswordChangeAllowed(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if ("GET".equalsIgnoreCase(request.getMethod()) && "/api/v1/me".equals(uri)) {
            return true;
        }
        return "POST".equalsIgnoreCase(request.getMethod())
                && "/api/v1/me/password/force-change".equals(uri);
    }

    private void writeProblem(
            HttpServletResponse response,
            HttpServletRequest request,
            ErrorCode code,
            String detail) {
        try {
            response.setStatus(code.getStatus().value());
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            ProblemDetails body = ProblemDetails.of(code, detail, request.getHeader("X-Request-Id"));
            response.getWriter().write(objectMapper.writeValueAsString(body));
        } catch (Exception ex) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        CommunityAuthContext.clear();
    }
}
