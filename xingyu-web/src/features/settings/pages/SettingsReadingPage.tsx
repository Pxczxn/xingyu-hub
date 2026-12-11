import { ArchetypeFrame } from "@/components/layout";
import { ReadingPreferencesSection } from "@/features/settings/components/ReadingPreferencesSection";

/*
 * /settings/reading — 兼容入口（2026-11-28）。
 *
 * 阅读偏好（字号/行距）只有一个设置项，不值得单独占一个导航项，已并入「资料」页
 * 底部（见 SettingsProfilePage 的 ReadingPreferencesSection）。本页保留为薄包装：
 * routes.tsx 把 /settings/reading 重定向到 /settings/profile，但旧书签 / 直接
 * import（测试）仍能拿到完整区块。当前值与设备级说明已下沉到区块内部，故本页
 * 不再单独渲染 rail —— 否则会出现两个「18px · 标准」。
 */
export function SettingsReadingPage() {
  return (
    <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
      <ReadingPreferencesSection />
    </ArchetypeFrame>
  );
}
