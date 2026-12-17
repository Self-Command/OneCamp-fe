/**
 * Automatic check-ins (business/CheckIn on the server): a question a channel
 * asks its people on chosen days at a time, answered in its thread. Pure
 * helpers, for their test.
 */

import { format } from "date-fns"
import { clockTime } from "@/lib/utils/date/clock"
import { shortDate } from "@/lib/utils/date/dateWords"

type CheckInWord = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number; value2?: string | number; value3?: string | number },
) => string

export interface CheckIn {
  id: string
  question: string
  /** 1 is Monday, 7 Sunday. */
  days: number[]
  /** "17:00", in tz. */
  time: string
  tz: string
  paused: boolean
  next_run_at?: string
  last_asked_at?: string
  last_post_uuid?: string
}

export interface CheckInInput {
  question: string
  days: number[]
  time: string
  tz: string
}

export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAY_PLURALS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"]
const DAY_KEYS = ["weekdayMon", "weekdayTue", "weekdayWed", "weekdayThu", "weekdayFri", "weekdaySat", "weekdaySun"]
const DAY_PLURAL_KEYS = [
  "scheduleMondays",
  "scheduleTuesdays",
  "scheduleWednesdays",
  "scheduleThursdays",
  "scheduleFridays",
  "scheduleSaturdays",
  "scheduleSundays",
]

/** Questions teams ask, to start from. */
export const SUGGESTED_QUESTIONS: { question: string; questionKey: string; days: number[]; time: string }[] = [
  { question: "What did you work on today?", questionKey: "whatDidYouWorkOn", days: [1, 2, 3, 4, 5], time: "17:00" },
  { question: "What will you work on this week?", questionKey: "suggestedCheckInWeek", days: [1], time: "09:30" },
  { question: "Is anything blocking you?", questionKey: "suggestedCheckInBlocking", days: [1, 2, 3, 4, 5], time: "10:00" },
  { question: "What did you learn this week?", questionKey: "suggestedCheckInLearned", days: [5], time: "16:00" },
]

/** When a check-in asks, as people say it, on the reader's clock: "Weekdays at 5:00 PM", "Mondays at 9:30 AM", "Mon, Wed and Fri at 5:00 PM". Pure. */
export function describeSchedule(days: number[], time: string, t?: CheckInWord): string {
  const d = [...new Set(days)].filter((x) => x >= 1 && x <= 7).sort((a, b) => a - b)
  let when: string
  if (d.length === 7) when = t ? t("scheduleEveryDay", { defaultValue: "Every day" }) : "Every day"
  else if (d.length === 5 && d.every((x, i) => x === i + 1)) when = t ? t("scheduleWeekdays", { defaultValue: "Weekdays" }) : "Weekdays"
  else if (d.length === 2 && d[0] === 6 && d[1] === 7) when = t ? t("scheduleWeekends", { defaultValue: "Weekends" }) : "Weekends"
  else if (d.length === 1) when = t ? t(DAY_PLURAL_KEYS[d[0] - 1], { defaultValue: DAY_PLURALS[d[0] - 1] }) : DAY_PLURALS[d[0] - 1]
  else {
    const names = d.map((x) => (t ? t(DAY_KEYS[x - 1], { defaultValue: DAY_LABELS[x - 1] }) : DAY_LABELS[x - 1]))
    when = t
      ? t("scheduleListJoin", {
          defaultValue: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`,
          value0: names.slice(0, -1).join(t("scheduleListSeparator", { defaultValue: ", " })),
          value1: names[names.length - 1],
        })
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
  }
  const clock = clockTime(time) || time
  return t ? t("scheduleAtTime", { defaultValue: `${when} at ${clock}`, value0: when, value1: clock }) : `${when} at ${clock}`
}

/** The next time a check-in asks, in the reader's own calendar and the app's one format: "Thu 8 Oct, 5:00 PM". Pure. */
export function nextLabel(iso: string | undefined, t?: CheckInWord): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return undefined
  const clock = clockTime(d)
  if (!t) return `${format(d, "EEE d MMM")}, ${clock}`
  const weekday = t(DAY_KEYS[(d.getDay() + 6) % 7], { defaultValue: format(d, "EEE") })
  const date = shortDate(d, new Date(), t)
  return t("checkInNextAt", { defaultValue: `${weekday} ${date}, ${clock}`, value0: weekday, value1: date, value2: clock })
}
