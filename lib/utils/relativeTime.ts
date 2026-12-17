import { shortDate } from "@/lib/utils/date/dateWords"

type RelativeWord = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

/**
 * A compact "how long ago" for dense admin rows: "just now", "5m ago",
 * "3h ago", "2d ago", then a short date ("9 Oct"). Empty for an unreadable
 * time, so a row shows nothing rather than "NaN".
 */
export function relativeTime(iso: string, now: number = Date.now(), t?: RelativeWord): string {
  const at = new Date(iso).getTime()
  if (isNaN(at)) return ""
  const m = Math.round((now - at) / 60000)
  if (m < 1) return t ? t("justNow", { defaultValue: "just now" }) : "just now"
  if (m < 60) return t ? t("relativeCompactMinutesAgo", { defaultValue: `${m}m ago`, value0: m }) : `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return t ? t("relativeCompactHoursAgo", { defaultValue: `${h}h ago`, value0: h }) : `${h}h ago`
  const d = Math.round(h / 24)
  if (d < 7) return t ? t("relativeCompactDaysAgo", { defaultValue: `${d}d ago`, value0: d }) : `${d}d ago`
  return shortDate(new Date(iso), new Date(now), t)
}

/** Whole days between a time and now, never negative. */
export function daysSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000))
}

/** How long ago at the scale of days: "today", "yesterday", "3 days ago", "2 weeks ago", then a date. */
export function daysAgo(iso: string, now: number = Date.now(), t?: RelativeWord): string {
  const d = daysSince(iso, now)
  if (d === 0) return t ? t("myDayToday", { defaultValue: "today" }) : "today"
  if (d === 1) return t ? t("yesterdayLower", { defaultValue: "yesterday" }) : "yesterday"
  if (d < 14) return t ? t("relativeDaysAgo", { defaultValue: `${d} days ago`, value0: d }) : `${d} days ago`
  if (d < 60) {
    const weeks = Math.floor(d / 7)
    return t ? t("relativeWeeksAgo", { defaultValue: `${weeks} weeks ago`, value0: weeks }) : `${weeks} weeks ago`
  }
  return shortDate(new Date(iso), new Date(now), t)
}
