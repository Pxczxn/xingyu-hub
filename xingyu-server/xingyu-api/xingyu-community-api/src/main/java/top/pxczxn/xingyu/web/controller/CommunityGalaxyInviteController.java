package top.pxczxn.xingyu.web.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import top.pxczxn.xingyu.community.dto.GalaxyLinkInvitePreviewView;
import top.pxczxn.xingyu.community.dto.GalaxyView;
import top.pxczxn.xingyu.community.service.GalaxyService;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;

@RestController
@RequestMapping("/galaxy-invites")
@RequiredArgsConstructor
public class CommunityGalaxyInviteController {

    private final GalaxyService galaxyService;

    /** 公开预览站外邀请链接（游客可用）。 */
    @GetMapping("/link/{token}")
    public GalaxyLinkInvitePreviewView previewLink(@PathVariable String token) {
        return galaxyService.previewLinkInvite(CommunityAuthContext.currentUser().orElse(null), token);
    }

    /** 登录后兑换站外邀请链接并加入星系。 */
    @PostMapping("/link/{token}/accept")
    public GalaxyView acceptLink(@PathVariable String token) {
        return galaxyService.acceptLinkInvite(CommunityAuthContext.requireUser(), token);
    }
}
