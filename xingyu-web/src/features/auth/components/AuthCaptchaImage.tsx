/*
 * AuthCaptchaImage — the picture that sits beside its own input.
 *
 * Why this is shared (2026-10-13, 批次 08)
 * ----------------------------------------
 * Login and register each drew this by hand, and both copies had drifted from
 * the control they sit next to: `h-10 rounded` against an `Input` that is
 * `h-9 rounded-md`. The picture therefore hung 2px above and below the field it
 * belongs to, with a different corner radius — read as a mistake, not a choice,
 * because a control row has one height.
 *
 * `shrink-0` is load-bearing: the `Input` beside it is `w-full`, so on a narrow
 * screen the flex row will happily squash the captcha instead of the field. A
 * captcha that has been squeezed is a captcha nobody can read.
 *
 * The border stays `border-border`: `--border` and `--input` resolve to the same
 * value in `tokens.css` (40 14% 87%), so the distinction would be semantic only,
 * and this is an image frame, not a control.
 *
 * Clicking the picture must request a new challenge. The control is a
 * `type="button"` so it cannot submit the surrounding login/register form.
 */
export function AuthCaptchaImage({ src, onRefresh }: { src: string; onRefresh: () => void }) {
  return (
    <button
      type="button"
      onClick={onRefresh}
      aria-label="换一张验证码"
      title="点击换一张"
      className="h-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-border bg-surface-sunken p-0"
    >
      <img src={src} alt="" className="pointer-events-none block h-10 w-auto max-w-[8.5rem]" />
    </button>
  );
}
