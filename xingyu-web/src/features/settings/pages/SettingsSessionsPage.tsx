import { ArchetypeFrame } from "@/components/layout";
import { SessionsSection } from "@/features/settings/components/SessionsSection";

/*
 * /settings/sessions — 兼容入口（2026-11-28）。
 *
 * 登录会话已并入「隐私」（见 SettingsPrivacyPage 的 SessionsSection），不再是
 * 独立导航项。本页保留为薄包装：routes.tsx 把 /settings/sessions 重定向到
 * /settings/privacy，但旧书签 / 直接 import（测试）仍能拿到完整会话区块，
 * 且所有 data-testid 与交互与原实现一致。
 */
export function SettingsSessionsPage() {
  return (
    <ArchetypeFrame skeleton="SK3" header="shell" density="compact">
      <SessionsSection />
    </ArchetypeFrame>
  );
}
