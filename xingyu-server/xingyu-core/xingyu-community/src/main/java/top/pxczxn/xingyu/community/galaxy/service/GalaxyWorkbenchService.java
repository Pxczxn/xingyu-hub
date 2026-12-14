package top.pxczxn.xingyu.community.galaxy.service;

import lombok.Builder;
import lombok.RequiredArgsConstructor;
import lombok.Value;
import org.springframework.stereotype.Service;
import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;
import top.pxczxn.xingyu.community.entity.CommunityUser;
import top.pxczxn.xingyu.community.entity.Galaxy;
import top.pxczxn.xingyu.community.entity.GalaxyMember;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyAnnouncement;
import top.pxczxn.xingyu.community.galaxy.entity.GalaxyTodoItem;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyAnnouncementMapper;
import top.pxczxn.xingyu.community.galaxy.mapper.GalaxyTodoItemMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyContentSubmissionMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyJoinRequestMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMapper;
import top.pxczxn.xingyu.community.mapper.GalaxyMemberMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class GalaxyWorkbenchService {

    private final GalaxyMapper galaxyMapper;
    private final GalaxyMemberMapper memberMapper;
    private final GalaxyContentMapper contentMapper;
    private final GalaxyJoinRequestMapper joinRequestMapper;
    private final GalaxyContentSubmissionMapper submissionMapper;
    private final GalaxyTodoItemMapper todoItemMapper;
    private final GalaxyAnnouncementMapper announcementMapper;

    public List<WorkbenchSummary> listMyWorkbenches(CommunityUser user) {
        List<GalaxyMember> memberships = memberMapper.listByUserId(user.getId());
        if (memberships.isEmpty()) {
            return List.of();
        }
        List<String> galaxyIds = memberships.stream().map(GalaxyMember::getGalaxyId).distinct().toList();
        Map<String, Galaxy> byId = galaxyMapper.selectBatchIds(galaxyIds).stream()
                .filter(g -> g != null)
                .collect(Collectors.toMap(Galaxy::getId, g -> g, (a, b) -> a));

        List<WorkbenchSummary> result = new ArrayList<>();
        for (GalaxyMember m : memberships) {
            Galaxy g = byId.get(m.getGalaxyId());
            if (g == null) continue;
            int openTodos = todoItemMapper.listOpenByGalaxyAndUser(g.getId(), user.getId(), 50).size();
            result.add(WorkbenchSummary.builder()
                    .galaxyId(g.getId())
                    .slug(g.getSlug())
                    .name(g.getName())
                    .coverUrl(g.getCoverUrl())
                    .official(Boolean.TRUE.equals(g.getOfficial()))
                    .status(g.getStatus() == null ? "ACTIVE" : g.getStatus())
                    .myRole(GalaxyRoleSupport.normalize(m.getRole()))
                    .openTodoCount(openTodos)
                    .build());
        }
        return result;
    }

    public WorkbenchOverview getOverview(CommunityUser user, String slug) {
        Galaxy galaxy = galaxyMapper.findBySlug(slug);
        if (galaxy == null) {
            throw new ContractException(ErrorCode.NOT_FOUND, "星系不存在");
        }
        GalaxyMember member = memberMapper.findByGalaxyAndUser(galaxy.getId(), user.getId());
        if (member == null) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, "仅星系成员可进入工作台");
        }
        String role = GalaxyRoleSupport.normalize(member.getRole());
        List<String> capabilities = GalaxyRoleSupport.capabilitiesFor(role);
        long memberCount = memberMapper.countByGalaxyId(galaxy.getId());
        long contentCount = contentMapper.countByGalaxyId(galaxy.getId());
        int pendingJoinRequests = GalaxyRoleSupport.isAtLeast(role, GalaxyRoleSupport.ADMIN)
                ? joinRequestMapper.listPendingByGalaxy(galaxy.getId(), 100).size()
                : 0;
        int pendingSubmissions = GalaxyRoleSupport.isAtLeast(role, GalaxyRoleSupport.EDITOR)
                ? submissionMapper.listByGalaxyAndStatus(galaxy.getId(), "PENDING", 100).size()
                : 0;
        List<GalaxyTodoItem> todos = todoItemMapper.listOpenByGalaxyAndUser(galaxy.getId(), user.getId(), 30);
        List<GalaxyAnnouncement> announcements = announcementMapper.listPublishedByGalaxy(galaxy.getId(), 5);

        return WorkbenchOverview.builder()
                .galaxyId(galaxy.getId())
                .slug(galaxy.getSlug())
                .name(galaxy.getName())
                .description(galaxy.getDescription())
                .coverUrl(galaxy.getCoverUrl())
                .official(Boolean.TRUE.equals(galaxy.getOfficial()))
                .status(galaxy.getStatus() == null ? "ACTIVE" : galaxy.getStatus())
                .defaultLicense(galaxy.getDefaultLicense() == null ? "ALL_RIGHTS_RESERVED" : galaxy.getDefaultLicense())
                .myRole(role)
                .capabilities(capabilities)
                .memberCount(memberCount)
                .contentCount(contentCount)
                .pendingJoinRequests(pendingJoinRequests)
                .pendingSubmissions(pendingSubmissions)
                .todos(todos)
                .announcements(announcements)
                .build();
    }

    @Value
    @Builder
    public static class WorkbenchSummary {
        String galaxyId;
        String slug;
        String name;
        String coverUrl;
        boolean official;
        String status;
        String myRole;
        int openTodoCount;
    }

    @Value
    @Builder
    public static class WorkbenchOverview {
        String galaxyId;
        String slug;
        String name;
        String description;
        String coverUrl;
        boolean official;
        String status;
        String defaultLicense;
        String myRole;
        List<String> capabilities;
        long memberCount;
        long contentCount;
        int pendingJoinRequests;
        int pendingSubmissions;
        List<GalaxyTodoItem> todos;
        List<GalaxyAnnouncement> announcements;
    }
}
