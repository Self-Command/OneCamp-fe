import { format } from "date-fns"

type Word = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number; value2?: string | number }) => string
const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const WEEKDAY_SHORT_KEYS = ["dateWeekdaySunShort", "dateWeekdayMonShort", "dateWeekdayTueShort", "dateWeekdayWedShort", "dateWeekdayThuShort", "dateWeekdayFriShort", "dateWeekdaySatShort"]
const MONTH_SHORT_KEYS = ["dateMonthJan", "dateMonthFeb", "dateMonthMar", "dateMonthApr", "dateMonthMay", "dateMonthJun", "dateMonthJul", "dateMonthAug", "dateMonthSep", "dateMonthOct", "dateMonthNov", "dateMonthDec"]
const say = (
  translate: Word | undefined,
  key: string,
  english: string,
  values?: { value0?: string | number; value1?: string | number; value2?: string | number },
) => (translate ? translate(key, { defaultValue: english, ...values }) : english)

/**
 * The heading over a day's messages (design v3 chat, C15): "Today",
 * "Yesterday", the weekday within this week ("Thursday"), "Thu 2 Oct" earlier
 * this year, and "2 Oct 2025" before that.
 */
export function getGroupDateHeading(date: string, now: Date = new Date(), translate?: Word) {
    const day = new Date(date)
    if (isNaN(day.getTime())) return ""
    const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const days = Math.round((startOf(now) - startOf(day)) / 86400000)
    if (days === 0) return say(translate, "today", "Today")
    if (days === 1) return say(translate, "yesterday", "Yesterday")
    if (days > 1 && days < 7) {
        return say(translate, WEEKDAY_KEYS[day.getDay()], format(day, "EEEE"))
    }
    if (day.getFullYear() === now.getFullYear()) {
        const weekday = say(translate, WEEKDAY_SHORT_KEYS[day.getDay()], format(day, "EEE"))
        const month = say(translate, MONTH_SHORT_KEYS[day.getMonth()], format(day, "MMM"))
        return say(translate, "dateHeadingSameYear", format(day, "EEE d MMM"), {
            value0: weekday,
            value1: day.getDate(),
            value2: month,
        })
    }
    const month = say(translate, MONTH_SHORT_KEYS[day.getMonth()], format(day, "MMM"))
    return say(translate, "dateHeadingOtherYear", format(day, "d MMM yyyy"), {
        value0: day.getDate(),
        value1: month,
        value2: day.getFullYear(),
    })
}
