type Words = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string
const say = (t: Words | undefined, key: string, english: string, values: { value0?: string | number; value1?: string | number } = {}) =>
  typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english

/** "4 min", "1 h 5 min", "under a minute": how long an ended call ran, from its seconds. The call card, a board's calls and what calls kept say it so. Pure. */
export function callLength(seconds: number, t?: Words): string {
  const min = Math.round(seconds / 60)
  if (min < 1) return say(t, "callUnderMinute", "under a minute")
  if (min < 60) return say(t, "callDurationMinutes", `${min} min`, { value0: min })
  const hours = Math.floor(min / 60)
  const rest = min % 60
  return rest
    ? say(t, "callDurationHoursMinutes", `${hours} h ${rest} min`, { value0: hours, value1: rest })
    : say(t, "callDurationHours", `${hours} h`, { value0: hours })
}
