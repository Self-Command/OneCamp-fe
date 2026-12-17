import { isSameDay, addDays } from "date-fns"
import { shortDate } from "@/lib/utils/date/shortDate"
import { clockTime } from "@/lib/utils/date/clock"

type DueWord = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

// One phrase for when something is due, in the viewer's own time zone.
//
// The attention list used to show a "Due soon" chip beside "Due Sep 24, 5:00 PM",
// saying due twice, with the time formatted on the server in the server's zone.
// The backend now sends the moment itself; this says it once, where the reader is.

/** "Due today, 5:00 PM", "Due tomorrow, 9:00 AM", "Due 30 Sep" or "Was due 2 Sep",
 *  in the app's one date format (lib/utils/date/shortDate).
 *  Empty when the moment cannot be read, so the caller falls back. Pure. */
export function dueLabel(iso: string | undefined, now: Date, t?: DueWord): string {
  if (!iso) return ""
  const due = new Date(iso)
  if (Number.isNaN(due.getTime())) return ""
  if (due < now) {
    if (isSameDay(due, now)) {
      const time = clockTime(due)
      return t ? t("wasDueWithTime", { defaultValue: `Was due ${time}`, value0: time }) : `Was due ${time}`
    }
    const day = shortDate(due, now, t)
    return t ? t("wasDueOnDate", { defaultValue: `Was due ${day}`, value0: day }) : `Was due ${day}`
  }
  if (isSameDay(due, now)) {
    const time = clockTime(due)
    return t ? t("dueTodayWithTime", { defaultValue: `Due today, ${time}`, value0: time }) : `Due today, ${time}`
  }
  if (isSameDay(due, addDays(now, 1))) {
    const time = clockTime(due)
    return t ? t("dueTomorrowWithTime", { defaultValue: `Due tomorrow, ${time}`, value0: time }) : `Due tomorrow, ${time}`
  }
  const day = shortDate(due, now, t)
  return t ? t("dueDateWithDate", { defaultValue: `Due ${day}`, value0: day }) : `Due ${day}`
}
