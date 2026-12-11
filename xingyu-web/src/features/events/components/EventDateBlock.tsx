import { cn } from "@/lib/cn";

/*
 * The date block for an event — shared by the plaza card and the detail header.
 *
 * Why it exists as a component rather than two copies of the same markup: the
 * date is the P0 information on every event surface ("can I still make it?"),
 * and the two surfaces had already drifted apart once — the plaza card carried a
 * 12px chip while the detail header buried the date in a muted 12px line under
 * the title. Extracting it means the two cannot diverge again.
 *
 * Computed in Asia/Shanghai, matching every other formatter in the events
 * feature. Deriving the parts in the browser's own zone would print a day that
 * disagrees with the exact timestamp rendered beside it.
 */
const EVENT_TZ = "Asia/Shanghai";

function eventDateParts(value: string | null | undefined): {
  month: string;
  day: string;
  weekday: string;
} | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("zh-CN", { ...options, timeZone: EVENT_TZ }).format(date);
  return {
    month: part({ month: "long" }),
    day: part({ day: "numeric" }),
    weekday: part({ weekday: "short" }),
  };
}

export function EventDateBlock({
  startsAt,
  size = "compact",
  muted = false,
  className,
}: {
  startsAt: string | null | undefined;
  /** `large` for a page header, `compact` for a card in a grid. */
  size?: "compact" | "large";
  /**
   * Drops the gold. For a date that is already behind the reader — the plaza's
   * ended grid passes `muted={ended}`, so a finished event stops advertising
   * itself. The day number keeps `text-primary`: the date is still the P0 fact on
   * the card, and the only thing that has to stop competing is the accent.
   */
  muted?: boolean;
  className?: string;
}) {
  const parts = eventDateParts(startsAt);
  const large = size === "large";
  const dayNumber = parts ? parts.day.replace(/日$/, "") : "—";
  const hasDaySuffix = Boolean(parts && parts.day.endsWith("日"));

  return (
    <span
      className={cn(
        "inline-flex shrink-0 flex-col overflow-hidden rounded-lg border bg-card text-center shadow-[0_1px_2px_rgba(17,24,39,0.04)]",
        muted ? "border-border" : "border-accent-line/60",
        large ? "w-[74px]" : "w-14",
        className,
      )}
    >
      <span
        className={cn(
          "w-full border-b px-1 py-1 text-[11px] font-semibold tracking-wider",
          muted
            ? "border-border/60 bg-surface-sunken/70 text-muted-foreground"
            : "border-accent-line/40 bg-accent-soft/80 text-accent-strong",
        )}
      >
        {parts ? parts.month : "待定"}
      </span>
      <span
        className={cn(
          "flex flex-col items-center justify-center",
          large ? "gap-0.5 py-2" : "gap-0 py-1.5",
        )}
      >
        <span className="inline-flex items-baseline justify-center">
          <span
            className={cn(
              "font-bold tabular-nums leading-none text-primary",
              large ? "text-[26px]" : "text-[length:var(--type-h3)]",
            )}
          >
            {dayNumber}
          </span>
          {hasDaySuffix ? (
            <span className="ml-0.5 text-[11px] font-normal text-muted-foreground">日</span>
          ) : null}
        </span>
        {parts ? (
          <span className="text-[11px] leading-tight text-muted-foreground">{parts.weekday}</span>
        ) : null}
      </span>
    </span>
  );
}
