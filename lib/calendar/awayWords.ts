import { firstNameOf } from "@/lib/personName"
import { longDay, type DateWord } from "@/lib/utils/date/dateWords"

// Time off in words, from what the server gives members alone; a day it can't read is left unsaid.

/** "Tuesday 1 December" for a real day ("2026-12-01"), day before month as everywhere; "" for anything else, never "Invalid Date". */
export function dayInWords(date: string | null | undefined, t?: DateWord): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return ""
  const parsed = Date.parse(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().startsWith(date)
    ? longDay(new Date(`${date}T00:00:00`), t)
    : ""
}

/** "Maya is away until Tuesday 1 December.", "They're away …" before a name, "Maya is away." without a day. */
export function awayWords(name: string | null | undefined, back: string | null | undefined, t?: DateWord): string {
  const first = firstNameOf(name)
  const day = dayInWords(back, t)
  if (t) {
    if (first) {
      return day
        ? t("awayNamedUntil", { defaultValue: `${first} is away until ${day}.`, value0: first, value1: day })
        : t("awayNamed", { defaultValue: `${first} is away.`, value0: first })
    }
    return day
      ? t("awayTheyUntil", { defaultValue: `They're away until ${day}.`, value0: day })
      : t("awayThey", { defaultValue: "They're away." })
  }
  return `${first ? `${first} is` : "They're"} away${day ? ` until ${day}` : ""}.`
}

/** "Away until Tuesday 1 December", for a profile; "" without a day. */
export function awayUntilWords(back: string | null | undefined, t?: DateWord): string {
  const day = dayInWords(back, t)
  if (!day) return ""
  return t ? t("awayUntil", { defaultValue: `Away until ${day}`, value0: day }) : `Away until ${day}`
}
