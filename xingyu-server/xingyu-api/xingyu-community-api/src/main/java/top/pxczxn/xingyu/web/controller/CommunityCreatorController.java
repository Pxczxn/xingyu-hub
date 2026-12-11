package top.pxczxn.xingyu.web.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import top.pxczxn.xingyu.community.context.CommunityAuthContext;
import top.pxczxn.xingyu.community.dto.CreatorSummaryView;
import top.pxczxn.xingyu.community.dto.CreatorTopicFacetView;
import top.pxczxn.xingyu.community.dto.PageResultView;
import top.pxczxn.xingyu.community.service.CreatorDirectoryService;

import java.util.List;

@RestController
@RequestMapping("/creators")
@RequiredArgsConstructor
public class CommunityCreatorController {

    private final CreatorDirectoryService creatorDirectoryService;

    @GetMapping
    public PageResultView<CreatorSummaryView> list(
            @RequestParam(value = "topic", required = false) String topic,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "limit", defaultValue = "12") int limit,
            @RequestParam(value = "cursor", required = false) String cursor) {
        return creatorDirectoryService.searchCreators(
                topic, query, sort, limit, cursor, CommunityAuthContext.currentUser().orElse(null));
    }

    @GetMapping("/topics")
    public List<CreatorTopicFacetView> topics() {
        return creatorDirectoryService.listTopicFacets();
    }
}
