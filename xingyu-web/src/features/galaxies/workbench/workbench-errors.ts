import { ApiError } from "@/api/client";

/*
 * 工作台动作失败的文案口径。
 *
 * 后端 ProblemDetails.detail 已经写了给人看的原因（「仅星主可执行此操作」
 * 「邀请链接不存在」），前端不该再翻译一遍，更不该像修复前那样把所有失败
 * 都写成「请确认你是星系成员」。只有网络异常这类没有 detail 的情况才用兜底。
 */
export function describeActionError(err: unknown, fallback = "操作失败，请稍后重试。"): string {
  if (err instanceof ApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  return fallback;
}
