import type { CSSProperties } from "react";
import { ReaderTools } from "@/components/layout/ReaderFrame";
import {
  READER_FONT_SIZES,
  READER_LINE_HEIGHT_STEPS,
  useReaderPreferences,
} from "@/lib/reader-preferences";

/*
 * 阅读偏好区块（2026-11-28）。
 *
 * 从 /settings/reading 独立页抽成可复用 section。理由：字号 / 行距只有一个
 * 设置项，不值得单独占一个导航项。它是设备级 localStorage 偏好（后端没有
 * reader-preference 接口），和「资料」一样属于「我的偏好」，因此并入资料页
 * 底部；旧地址 /settings/reading 重定向到资料页。
 *
 * 与旧页面的差别：原来的「当前值 / 保存在哪」在 ArchetypeFrame 的右轨里，
 * 而这个区块会被嵌进资料页（资料页的右轨已是主页预览，不能复用），所以这两
 * 条信息下沉到卡片内部 —— 当前值直接显示，设备级范围写进说明文案。
 *
 * 2026-11-28 排版修正：不再用 PageSection 的「h2 + lede + 独立卡片」，那套
 * 层级与资料卡（一张卡 + 卡内小标题）不在一个体系里，嵌在本页显得割裂。
 * 现在与资料字段同款：同一张卡、同一个 p-5 内边距、卡内小标题 + 说明 +
 * 控件，和上方字段读起来是一组。
 *
 * 2026-11-28 实时预览：只显示「当前 16px」的数字不够直观，点按钮时看不出
 * 正文会变成什么样。卡片里加一段真实正文样张，用文章页同一对 CSS 变量
 * （--reading-body-size / --reader-line-height）驱动，点一下立即看到效果；
 * 这里不另造字号体系，预览和文章页必然一致。
 *
 * 依旧没有保存按钮：每次点击立刻写入设备存储，按钮只会是仪式。
 */
export function ReadingPreferencesSection() {
  const { fontSize, lineHeight, setFontSize, setLineHeight } = useReaderPreferences();
  const lineHeightLabel =
    READER_LINE_HEIGHT_STEPS.find((step) => step.value === lineHeight)?.label ?? "标准";
  const previewStyle = {
    "--reading-body-size": `${fontSize}px`,
    "--reader-line-height": String(lineHeight),
    lineHeight: "var(--reader-line-height)",
  } as CSSProperties;

  return (
    <section
      aria-labelledby="settings-reading-heading"
      className="rounded-card border border-border/70 bg-card p-5"
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="settings-reading-heading" className="text-card font-semibold text-primary">
          阅读偏好
        </h2>
        <p className="text-meta leading-6 text-muted-foreground">
          决定文章正文的字号与行距。改完立刻生效，回到文章页也是这个设置。
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-4 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-meta font-semibold text-foreground">正文排版</p>
          <p className="mt-1 text-meta leading-6 text-muted-foreground">
            字号三档、行距三档，只改密度不改版式。当前{" "}
            <span className="font-medium tabular-nums text-primary">
              {fontSize}px · {lineHeightLabel}
            </span>
            。只在这台设备的这个浏览器里生效，不同步到账户。
          </p>
        </div>

        <ReaderTools
          arrangement="grouped"
          className="shrink-0"
          fontSize={fontSize}
          fontSizeSteps={READER_FONT_SIZES}
          onFontSize={setFontSize}
          lineHeight={lineHeight}
          lineHeightSteps={READER_LINE_HEIGHT_STEPS}
          onLineHeight={setLineHeight}
        />
      </div>

      <div className="mt-4 border-t border-border/60 pt-4">
        <p className="text-meta font-semibold text-foreground">正文预览</p>
        <div
          data-testid="reader-preview"
          className="article-body mt-2 rounded-control border border-border/60 bg-background/50 px-4 py-3"
          style={previewStyle}
        >
          <p>
            星语把创作者的思考放在第一位。调整字号和行距时，这段文字会跟着变化，让你在真正阅读之前，就能找到最舒服的密度；回到文章页，正文也会以同样的设置呈现。
          </p>
        </div>
      </div>
    </section>
  );
}
