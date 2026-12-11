package top.pxczxn.xingyu.community.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.common.contract.FieldContractException;
import top.pxczxn.xingyu.community.dto.ApiTokenCreatedView;
import top.pxczxn.xingyu.community.dto.ApiTokenView;
import top.pxczxn.xingyu.community.entity.CommunityApiToken;
import top.pxczxn.xingyu.community.entity.CommunitySession;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.mapper.CommunityApiTokenMapper;
import top.pxczxn.xingyu.community.mapper.CommunityUserMapper;
import top.pxczxn.xingyu.community.support.TokenSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CommunityApiTokenService {

    private static final Set<String> ALLOWED_SCOPES = Set.of("read:profile", "read:articles");
    private static final String USER_STATUS_ACTIVE = "ACTIVE";

    private final CommunityApiTokenMapper tokenMapper;
    private final CommunityUserMapper userMapper;
    private final RecentAuthenticationService recentAuthenticationService;

    public List<ApiTokenView> listMine(CommunityUser user, int limit) {
        if (limit <= 0) {
            limit = 20;
        }
        return tokenMapper.listByUserId(user.getId(), limit).stream()
                .map(this::toView)
                .toList();
    }

    /** 与前端 API_TOKEN_NAME_MAX_LENGTH 对齐：DB 列 varchar(128)，超长在 STRICT 模式下是 500。 */
    private static final int NAME_MAX_LENGTH = 128;

    @Transactional
    public ApiTokenCreatedView create(
            CommunityUser user,
            CommunitySession session,
            String recentAuthId,
            Map<String, Object> body) {
        // 创建长期凭证 = 敏感操作，要求 15 分钟内有效的身份再认证（只校验不消费）。
        // 与停用账号同级；缺 grant 时独立于后续 name/scopes 校验失败，便于定位。
        recentAuthenticationService.requireValidRecentAuth(user, session, recentAuthId);
        // name 必须真的是字符串：null 用 getOrDefault 取到的是 key 存在但值为 null，
        // String.valueOf(null) 会得到字面量 "null" 并创建出一个叫 "null" 的 token。
        // 非字符串（数字/对象）同样拒绝，避免 String.valueOf 的隐式转换。
        Object rawName = body.get("name");
        if (!(rawName instanceof String nameText)) {
            throw new FieldContractException("name", "不能为空");
        }
        String name = trimRequired(nameText, "name");
        if (name.length() > NAME_MAX_LENGTH) {
            throw new FieldContractException("name", "不能超过 " + NAME_MAX_LENGTH + " 个字符");
        }
        List<String> scopes = parseScopes(body.get("scopes"));
        String rawToken = "xy_" + TokenSupport.newSessionToken();
        Instant now = Instant.now();

        CommunityApiToken token = new CommunityApiToken();
        token.setId(TokenSupport.newId());
        token.setUserId(user.getId());
        token.setName(name);
        token.setTokenPrefix(rawToken.substring(0, Math.min(12, rawToken.length())));
        token.setTokenHash(TokenSupport.sha256(rawToken));
        token.setScopes(String.join(",", scopes));
        token.setStatus("ACTIVE");
        token.setCreatedAt(now);
        tokenMapper.insert(token);

        return ApiTokenCreatedView.builder()
                .id(token.getId())
                .name(token.getName())
                .token(rawToken)
                .scopes(scopes)
                .build();
    }

    @Transactional
    public void revoke(
            CommunityUser user,
            CommunitySession session,
            String recentAuthId,
            String tokenId) {
        // 撤销同样铸/废长期凭证的敏感操作，要求有效再认证。
        recentAuthenticationService.requireValidRecentAuth(user, session, recentAuthId);
        CommunityApiToken token = tokenMapper.selectById(tokenId);
        if (token == null || !user.getId().equals(token.getUserId())) {
            throw new ContractException(ErrorCode.NOT_FOUND);
        }
        if ("REVOKED".equals(token.getStatus())) {
            return;
        }
        token.setStatus("REVOKED");
        token.setRevokedAt(Instant.now());
        tokenMapper.updateById(token);
    }

    /**
     * 校验 Bearer Token 并返回其记录。
     *
     * <p><b>2026-10-08 加固</b>：原实现只查 {@code status='ACTIVE'}，<b>不检查账号状态</b>，
     * 于是「停用账号」这一操作只挡住了浏览器会话，挡不住 API Token ——
     * 已发行的 token 能继续访问 {@code /open/profile} 与 {@code /open/articles}。
     *
     * <p><b>为什么在这里查状态，而不是停用时批量撤销 token</b>：账号状态是<b>唯一事实源</b>。
     * 批量撤销会引入第二处需要同步的状态（token.status 与 user.status），
     * 只要有一条路径漏掉就又不一致了。查一次库换来的是「不可能漏」——
     * 所有走 {@code requireActiveToken} 的入口自动受管，将来新增端点也不会绕过。
     *
     * <p>这与 {@code CommunityAccountService.requireActiveSession} 的做法一致
     * （它同样在鉴权时检查 {@code USER_STATUS_ACTIVE}），所以停用对两类凭证是同一种语义：
     * <b>不需要主动撤销就已经失效</b>。
     *
     * <p>停用后 token 行仍是 {@code ACTIVE}，所以用户在 UI 上仍能看到自己的 token 列表；
     * 这是<b>如实</b>的 —— token 本身没被撤销，只是账号已停用故一律拒绝。
     */
    public CommunityApiToken requireActiveToken(String authorizationHeader) {
        String raw = extractBearer(authorizationHeader);
        CommunityApiToken token = tokenMapper.findActiveByHash(TokenSupport.sha256(raw));
        if (token == null) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED, "API Token 无效或已撤销");
        }
        CommunityUser owner = userMapper.selectById(token.getUserId());
        if (owner == null || !USER_STATUS_ACTIVE.equals(owner.getStatus())) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED, "API Token 无效或已撤销");
        }
        tokenMapper.touchLastUsed(token.getId(), Instant.now());
        return token;
    }

    public void requireScope(CommunityApiToken token, String requiredScope) {
        Set<String> scopes = Arrays.stream(token.getScopes().split(","))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .collect(Collectors.toSet());
        if (!scopes.contains(requiredScope)) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "Token 权限不足");
        }
    }

    private ApiTokenView toView(CommunityApiToken token) {
        return ApiTokenView.builder()
                .id(token.getId())
                .name(token.getName())
                .tokenPrefix(token.getTokenPrefix())
                .scopes(parseScopeList(token.getScopes()))
                .status(token.getStatus())
                .lastUsedAt(token.getLastUsedAt())
                .createdAt(token.getCreatedAt())
                .build();
    }

    private static List<String> parseScopes(Object raw) {
        if (raw == null) {
            return List.of("read:profile", "read:articles");
        }
        List<String> scopes;
        if (raw instanceof List<?> list) {
            scopes = list.stream().map(String::valueOf).map(String::trim).filter(s -> !s.isBlank()).toList();
        } else {
            scopes = Arrays.stream(String.valueOf(raw).split(","))
                    .map(String::trim)
                    .filter(s -> !s.isBlank())
                    .toList();
        }
        if (scopes.isEmpty()) {
            throw new FieldContractException("scopes", "至少需要一个权限域");
        }
        for (String scope : scopes) {
            if (!ALLOWED_SCOPES.contains(scope)) {
                throw new FieldContractException("scopes", "权限域无效: " + scope);
            }
        }
        return scopes;
    }

    private static List<String> parseScopeList(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(",")).map(String::trim).filter(s -> !s.isBlank()).toList();
    }

    private static String extractBearer(String authorizationHeader) {
        if (authorizationHeader == null || authorizationHeader.isBlank()) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED, "缺少 Authorization 头");
        }
        String prefix = "Bearer ";
        if (!authorizationHeader.regionMatches(true, 0, prefix, 0, prefix.length())) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED, "Authorization 必须使用 Bearer");
        }
        String token = authorizationHeader.substring(prefix.length()).trim();
        if (token.isBlank()) {
            throw new ContractException(ErrorCode.AUTH_REQUIRED, "Token 不能为空");
        }
        return token;
    }

    private static String trimRequired(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new FieldContractException(field, "不能为空");
        }
        return raw.trim();
    }
}
