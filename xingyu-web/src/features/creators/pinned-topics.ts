/*
 * 固定的专题（「我的专题」）。
 *
 * 两个存储位，一个语义：
 *   - 登录后：`community_profile.settings_json.pinnedTopics`（走
 *     `PUT /me/client-settings`），跟着账号走，换设备同步。
 *   - 未登录：localStorage。没有账号可挂，但筛选条照样能用。
 *
 * 谁赢：登录后拉一次服务端。**服务端有这个 key 就以它为准**（哪怕是空数组 ——
 * 用户在别的设备上清空过，这里不能把旧值又推回去）；服务端没有这个 key（新账号）
 * 才把本机这份推上去。这样「游客时固定了几个 → 注册/登录」不会白丢。
 *
 * 上限 `MAX_PINNED_TOPICS` 与筛选条的可见上限一致：上排最多就放得下这么多，
 * 存更多只会变成一个看不见的集合。
 */
export const PINNED_TOPICS_KEY = "pinnedTopics";
export const PINNED_TOPICS_STORAGE_KEY = "xingyu.creators.pinnedTopics";
export const MAX_PINNED_TOPICS = 18;
const MAX_NAME_LENGTH = 64;

/**
 * 把服务端 / localStorage 读到的任意值收敛成 `string[]`。
 *
 * `null` 表示「这个 key 根本不存在」——和「存在但是空数组」是两回事，
 * 调用方靠它决定要不要把本机那份推上去。
 */
export function parsePinnedTopics(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const names: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const name = item.trim();
    if (!name || name.length > MAX_NAME_LENGTH) continue;
    if (!names.includes(name)) names.push(name);
    if (names.length >= MAX_PINNED_TOPICS) break;
  }
  return names;
}

export function readLocalPinnedTopics(): string[] {
  try {
    const raw = window.localStorage.getItem(PINNED_TOPICS_STORAGE_KEY);
    if (!raw) return [];
    return parsePinnedTopics(JSON.parse(raw)) ?? [];
  } catch {
    // 隐私模式 / 存储被禁用 / JSON 坏了：当作没有自定义，页面照常能用。
    return [];
  }
}

export function writeLocalPinnedTopics(names: string[]) {
  try {
    if (names.length === 0) window.localStorage.removeItem(PINNED_TOPICS_STORAGE_KEY);
    else window.localStorage.setItem(PINNED_TOPICS_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // 存不进去就只在本次会话生效，不打断筛选。
  }
}
