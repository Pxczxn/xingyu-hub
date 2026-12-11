package top.pxczxn.xingyu.community.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import top.pxczxn.xingyu.community.entity.CommunityProfile;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.mapper.CommunityProfileMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 跨设备同步的落盘语义：固定专题写在 community_profile.settings_json.pinnedTopics，
 * 端点 GET/PUT /me/client-settings。这里 pin 住四个契约，任何一条退化都会让
 * 「换手机不同步」或「同步时把 avatar 弄丢」重新出现：
 * <ol>
 *   <li>写入 pinnedTopics 后再读，原样返回（跨设备读到的就是另一台写的值）；</li>
 *   <li>merge 按 key 覆盖，不碰 settings_json 里其他 key（avatar / 阅读历史开关）；</li>
 *   <li>传 null 删 key —— 前端「恢复默认」走的就是这条，删完不能再读到旧值；</li>
 *   <li>坏 JSON / 空串当作空 map，不让一条脏数据让整个偏好接口 500。</li>
 * </ol>
 * 纯 mapper mock 的单测，不需要 live MySQL。
 */
class ClientSettingsServiceTest {

    private CommunityProfileMapper profileMapper;
    private ClientSettingsService service;
    private CommunityUser user;
    private CommunityProfile profile;

    @BeforeEach
    void setUp() {
        profileMapper = mock(CommunityProfileMapper.class);
        service = new ClientSettingsService(profileMapper, new ObjectMapper());
        user = new CommunityUser();
        user.setId("u-1");
        profile = new CommunityProfile();
        profile.setUserId("u-1");
        profile.setSettingsJson(null);
        when(profileMapper.findByUserId("u-1")).thenReturn(profile);
    }

    @Test
    @DisplayName("pinnedTopics 写入后可原样读回——换设备的读端拿到写端的值")
    void roundTripsPinnedTopics() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pinnedTopics", List.of("城市散步", "技术"));

        Map<String, Object> saved = service.updateSettings(user, body);

        assertThat(saved.get("pinnedTopics")).isEqualTo(List.of("城市散步", "技术"));
        assertThat(service.getSettings(user).get("pinnedTopics")).isEqualTo(List.of("城市散步", "技术"));
        verify(profileMapper).updateById(profile);
    }

    @Test
    @DisplayName("merge 只覆盖出现的 key，avatar 与其他偏好不受影响")
    void mergeKeepsOtherKeys() {
        profile.setSettingsJson("{\"avatar\":\"/api/v1/media/public/84\",\"readingHistoryEnabled\":false}");

        service.updateSettings(user, Map.of("pinnedTopics", List.of("厨房")));

        Map<String, Object> after = service.getSettings(user);
        assertThat(after.get("pinnedTopics")).isEqualTo(List.of("厨房"));
        assertThat(after.get("avatar")).isEqualTo("/api/v1/media/public/84");
        assertThat(after.get("readingHistoryEnabled")).isEqualTo(false);
    }

    @Test
    @DisplayName("null 删除 key——恢复默认后服务端不再返回旧的固定专题")
    void nullRemovesKey() {
        Map<String, Object> first = new LinkedHashMap<>();
        first.put("pinnedTopics", List.of("技术"));
        first.put("avatar", "/a.png");
        service.updateSettings(user, first);

        Map<String, Object> removal = new LinkedHashMap<>();
        removal.put("pinnedTopics", null);
        Map<String, Object> after = service.updateSettings(user, removal);

        assertThat(after).doesNotContainKey("pinnedTopics");
        assertThat(after.get("avatar")).isEqualTo("/a.png");
        assertThat(service.getSettings(user)).doesNotContainKey("pinnedTopics");
    }

    @Test
    @DisplayName("空数组是有效值，不被当成删除——另一台设备清空后仍同步")
    void emptyArrayIsAValue() {
        service.updateSettings(user, Map.of("pinnedTopics", List.of("旧值")));

        Map<String, Object> after = service.updateSettings(user, Map.of("pinnedTopics", List.of()));

        assertThat(after.get("pinnedTopics")).isEqualTo(List.of());
        assertThat(service.getSettings(user).get("pinnedTopics")).isEqualTo(List.of());
    }

    @Test
    @DisplayName("settings_json 为坏 JSON 时降级为空 map，不抛异常")
    void corruptJsonDegradesToEmpty() {
        profile.setSettingsJson("{not json");

        assertThat(service.getSettings(user)).isEmpty();
        Map<String, Object> after = service.updateSettings(user, Map.of("pinnedTopics", List.of("技术")));
        assertThat(after.get("pinnedTopics")).isEqualTo(List.of("技术"));
    }
}
