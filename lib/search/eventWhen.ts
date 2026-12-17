import { format } from "date-fns"
import { dayAndTime } from "@/lib/utils/date/clock"
import { dayDate } from "@/lib/utils/timeZone"
import { clockTime } from "@/lib/utils/date/clock"
import { longDay, type DateWord } from "@/lib/utils/date/dateWords"
import type { SearchEventHit } from "@/services/searchService"

/**
 * When an event search found happens, in the reader's own time and the one
 * way the app writes a meeting's day and time (dayAndTime): "Thu 29 Oct,
 * 10:00 AM – 11:00 AM". An all-day event is its days alone, "Fri 30 Oct" or
 * "Fri 30 Oct – Sun 1 Nov" (its end date is the day after its last). A
 * series says its first. "" when the hit says neither. Pure.
 */
export function eventWhen(e: SearchEventHit | undefined, words?: DateWord): string {
  if (!e) return ""
  if (e.event_start) {
    const start = new Date(e.event_start * 1000)
    const end = e.event_end ? new Date(e.event_end * 1000) : undefined
    if (!words) return dayAndTime(start, end)
    const day = longDay(start, words)
    const clock = clockTime(start)
    if (!end || Number.isNaN(end.getTime())) {
      return words("dayAndTimeOne", { defaultValue: `${day}, ${clock}`, value0: day, value1: clock })
    }
    if (start.toDateString() === end.toDateString()) {
      const endClock = clockTime(end)
      return words("dayAndTimeSameDay", {
        defaultValue: `${day}, ${clock} – ${endClock}`,
        value0: day,
        value1: clock,
        value2: endClock,
      })
    }
    const endDay = longDay(end, words)
    const endClock = clockTime(end)
    return words("dayAndTimeRangeDay", {
      defaultValue: `${day}, ${clock} – ${endDay}, ${endClock}`,
      value0: day,
      value1: clock,
      value2: endDay,
      value3: endClock,
    })
  }
  const first = dayDate(e.event_start_date)
  if (!first) return ""
  const after = dayDate(e.event_end_date)
  const last = after ? new Date(after.getFullYear(), after.getMonth(), after.getDate() - 1) : first
  const one = words ? longDay(first, words) : format(first, "EEE d MMM")
  if (last <= first) return one
  const two = words ? longDay(last, words) : format(last, "EEE d MMM")
  return `${one} – ${two}`
}
