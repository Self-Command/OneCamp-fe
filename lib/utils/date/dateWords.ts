import { format } from "date-fns"

export type DateWord = (
  key: string,
  options?: {
    defaultValue?: string
    value0?: string | number
    value1?: string | number
    value2?: string | number
    value3?: string | number
  },
) => string

const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const MONTH_KEYS = [
  "dateMonthJan",
  "dateMonthFeb",
  "dateMonthMar",
  "dateMonthApr",
  "dateMonthMay",
  "dateMonthJun",
  "dateMonthJul",
  "dateMonthAug",
  "dateMonthSep",
  "dateMonthOct",
  "dateMonthNov",
  "dateMonthDec",
]
const MONTH_FULL_KEYS = [
  "dateMonthFullJan",
  "dateMonthFullFeb",
  "dateMonthFullMar",
  "dateMonthFullApr",
  "dateMonthFullMay",
  "dateMonthFullJun",
  "dateMonthFullJul",
  "dateMonthFullAug",
  "dateMonthFullSep",
  "dateMonthFullOct",
  "dateMonthFullNov",
  "dateMonthFullDec",
]

// The one way the app writes a date: "9 Oct", "9 Oct 2025" in another year,
// day before month as most of the world reads it, spelled out (messages said
// "Oct 9", screens "09/10/26": 10 September to half the world). Days only: a
// list of days takes its words from here, without the clock (10 KB) that
// shortDate.ts adds for a time (fluid-17).

/** A day as a list shows it: "7 Oct", "7 Oct 2025" in another year (lists printed "07 Oct 2026": a zero nobody reads, a year nearly always this one). */
export function shortDate(d: Date, now: Date = new Date(), t?: DateWord): string {
  if (!t) return format(d, d.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy")
  const day = d.getDate()
  const month = t(MONTH_KEYS[d.getMonth()], { defaultValue: format(d, "MMM") })
  if (d.getFullYear() === now.getFullYear()) {
    return t("dateShortNoYear", { defaultValue: format(d, "d MMM"), value0: day, value1: month })
  }
  return t("dateShortWithYear", {
    defaultValue: format(d, "d MMM yyyy"),
    value0: day,
    value1: month,
    value2: d.getFullYear(),
  })
}

/** A day in full, for a tooltip or a screen reader: "Friday 9 October 2026". */
export function fullDate(d: Date, t?: DateWord): string {
  if (!t) return format(d, "EEEE d MMMM yyyy")
  const weekday = t(WEEKDAY_KEYS[d.getDay()], { defaultValue: format(d, "EEEE") })
  const month = t(MONTH_FULL_KEYS[d.getMonth()], { defaultValue: format(d, "MMMM") })
  return t("dateFullLong", {
    defaultValue: format(d, "EEEE d MMMM yyyy"),
    value0: weekday,
    value1: d.getDate(),
    value2: month,
    value3: d.getFullYear(),
  })
}

/** A day without its year: "Tuesday 1 December", through the official translator. */
export function longDay(d: Date, t?: DateWord): string {
  if (!t) return format(d, "EEEE d MMMM")
  const weekday = t(WEEKDAY_KEYS[d.getDay()], { defaultValue: format(d, "EEEE") })
  const month = t(MONTH_FULL_KEYS[d.getMonth()], { defaultValue: format(d, "MMMM") })
  return t("dateDayLong", {
    defaultValue: format(d, "EEEE d MMMM"),
    value0: weekday,
    value1: d.getDate(),
    value2: month,
  })
}

/** How long ago, as a card's meta line reads it: "just now", "12m ago", "2h ago", "yesterday", then the short date. Pure given now. */
export function agoOrDate(d: Date, now: Date = new Date(), t?: DateWord): string {
  const s = Math.round((now.getTime() - d.getTime()) / 1000)
  if (s < 0) return shortDate(d, now, t)
  if (s < 60) return t ? t("justNow", { defaultValue: "just now" }) : "just now"
  if (s < 3600) {
    const minutes = Math.floor(s / 60)
    return t
      ? t("relativeCompactMinutesAgo", { defaultValue: `${minutes}m ago`, value0: minutes })
      : `${minutes}m ago`
  }
  if (s < 86400) {
    const hours = Math.floor(s / 3600)
    return t
      ? t("relativeCompactHoursAgo", { defaultValue: `${hours}h ago`, value0: hours })
      : `${hours}h ago`
  }
  if (s < 2 * 86400) return t ? t("yesterdayLower", { defaultValue: "yesterday" }) : "yesterday"
  return shortDate(d, now, t)
}

/** A card's "3 days ago", through the official translator. */
export function agoWords(d: Date, t: DateWord, now: Date = new Date()): string {
  const seconds = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000))
  if (seconds < 30) return t("timeAgoLessThanMinute", { defaultValue: "less than a minute ago" })
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) {
    return minutes === 1
      ? t("timeAgoOneMinute", { defaultValue: "1 minute ago" })
      : t("timeAgoMinutes", { defaultValue: `${minutes} minutes ago`, value0: minutes })
  }
  const hours = Math.round(minutes / 60)
  if (hours < 24) {
    return hours === 1
      ? t("timeAgoOneHour", { defaultValue: "1 hour ago" })
      : t("timeAgoHours", { defaultValue: `${hours} hours ago`, value0: hours })
  }
  const days = Math.round(hours / 24)
  if (days < 30) {
    return days === 1
      ? t("timeAgoOneDay", { defaultValue: "1 day ago" })
      : t("timeAgoDays", { defaultValue: `${days} days ago`, value0: days })
  }
  const months = Math.round(days / 30)
  if (months < 12) {
    return months === 1
      ? t("timeAgoOneMonth", { defaultValue: "1 month ago" })
      : t("timeAgoMonths", { defaultValue: `${months} months ago`, value0: months })
  }
  const years = Math.round(months / 12)
  return years === 1
    ? t("timeAgoOneYear", { defaultValue: "1 year ago" })
    : t("timeAgoYears", { defaultValue: `${years} years ago`, value0: years })
}
