/**
 * What the plan's seat meter says: "14 of 25", or at 90 % or more how many
 * places are left. Pure. Kept apart from the people settings (PeopleFrame), so
 * the invite form in the shell can say it without bringing the settings in.
 */
type Words = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number },
) => string

const say = (
  t: Words | undefined,
  key: string,
  english: string,
  values: { value0?: string | number; value1?: string | number } = {},
) =>
  typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english

export function seatWords(used: number, limit: number, t?: Words): { words: string; near: boolean; ratio: number } {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const left = Math.max(0, limit - used)
  const near = ratio >= 0.9
  const words = near
    ? left === 0
      ? say(t, "noPlacesLeft", "No places left")
      : left === 1
        ? say(t, "seatOneLeft", "1 place left")
        : say(t, "seatPlacesLeft", `${left} places left`, { value0: left })
    : say(t, "seatUsage", `${used} of ${limit}`, { value0: used, value1: limit })
  return { words, near, ratio }
}

/** Whether the limit note is due: the plan 80% full or more, or people about to be added who won't fit. Pure. */
export function seatNoteDue(used: number, limit: number, sending = 0): boolean {
  return limit > 0 && (used / limit >= 0.8 || sending > Math.max(0, limit - used))
}

/**
 * "3 places left on the free plan. 2 of these won't fit.", when the people
 * about to be added don't fit the places left; "" while they do, or when
 * there is no limit (seatsLeft unknown). Pure.
 */
export function seatOverflowLine(sending: number, seatsLeft: number | undefined, t?: Words): string {
  if (seatsLeft == null || sending <= seatsLeft) return ""
  const overflow = sending - seatsLeft
  if (seatsLeft === 0) {
    return say(t, "seatOverflowNone", `No places left on the free plan. ${overflow} of these won't fit.`, { value0: overflow })
  }
  if (seatsLeft === 1) {
    return say(t, "seatOverflowOne", `1 place left on the free plan. ${overflow} of these won't fit.`, { value0: overflow })
  }
  return say(
    t,
    "seatOverflowMany",
    `${seatsLeft} places left on the free plan. ${overflow} of these won't fit.`,
    { value0: seatsLeft, value1: overflow },
  )
}
