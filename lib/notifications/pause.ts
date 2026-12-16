/**
 * Pausing notifications, Slack's way: for a while, or until a moment. The
 * server holds the pause (push and email both wait on it); this device keeps a
 * copy so a foreground push that was already in flight stays quiet too.
 * Pure apart from the localStorage pair, so the choices are tested against
 * fixed clocks.
 */
import { formatSendAt, schedulePresets, type SchedulePreset } from "@/lib/messages/schedulePresets"

type Words = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number },
) => string

const say = (
  t: Words | undefined,
  key: string,
  english: string,
  values?: { value0?: string | number; value1?: string | number },
) => (typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english)

/** The server's limit: a forgotten pause should end on its own. */
export const MAX_PAUSE_MS = 7 * 24 * 60 * 60 * 1000

export function pausePresets(now: Date, t?: Words): SchedulePreset[] {
  const after = (minutes: number, label: string, key: string) => ({
    label: say(t, key, label),
    at: new Date(now.getTime() + minutes * 60_000),
    forDuration: true,
  })
  return [
    after(30, "For 30 minutes", "pauseFor30Minutes"),
    after(60, "For 1 hour", "pauseFor1Hour"),
    after(120, "For 2 hours", "pauseFor2Hours"),
    ...schedulePresets(now, t)
      .filter((p) => p.at.getTime() - now.getTime() <= MAX_PAUSE_MS)
      .map((p) => ({
        ...p,
        label: say(t, "pauseUntilPreset", `Until ${p.label.replace(/^(Later|Tomorrow)/, (w) => w.toLowerCase())}`, {
          value0: p.label.replace(/^(Later|Tomorrow)/, (w) => w.toLowerCase()),
        }),
      })),
  ]
}

/** Whether a preset says only how long ("For 1 hour"), so its end is said beside it. */
export const saysHowLong = (preset: SchedulePreset) => preset.forDuration === true || /^For /.test(preset.label)

/**
 * When a "For ..." pause ends, said beside it ("until 8:10 PM"); an "Until ..."
 * preset names its own: nothing. clock writes a time in the reader's clock. Pure.
 */
export function pauseEndsLine(preset: SchedulePreset, clock: (d: Date) => string, t?: Words): string {
  return saysHowLong(preset) ? say(t, "pauseEndsUntil", `until ${clock(preset.at)}`, { value0: clock(preset.at) }) : ""
}

/** The end of a pause still in force, or null. */
export function activePause(until: string | null | undefined, now: number = Date.now()): Date | null {
  if (!until) return null
  const d = new Date(until)
  return Number.isNaN(d.getTime()) || d.getTime() <= now ? null : d
}

const KEY = "oc_dnd_until"

/** This device's copy of the pause; null resumes. */
export function rememberPause(until: Date | string | null) {
  try {
    const d = until ? new Date(until) : null
    if (d && !Number.isNaN(d.getTime())) localStorage.setItem(KEY, String(d.getTime()))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage blocked: the server still holds the pause */
  }
}

/** Whether this device should stay quiet right now. */
export function isPausedHere(now: number = Date.now()): boolean {
  try {
    const until = Number(localStorage.getItem(KEY))
    return Number.isFinite(until) && until > now
  } catch {
    return false
  }
}

/** The menu wording for the current state. */
export function pauseMenuLabel(pausedUntil: Date | null, focusUntil: Date | null = null, t?: Words): string {
  if (focusUntil && (!pausedUntil || focusUntil >= pausedUntil)) {
    return say(t, "pauseFocusUntil", `Focus time until ${formatSendAt(focusUntil)}`, { value0: formatSendAt(focusUntil) })
  }
  return pausedUntil
    ? say(t, "resumeNotifications", "Resume notifications")
    : say(t, "pauseNotifications2", "Pause notifications…")
}

/** How long a pause has left, without its "Paused" label: "1 h 20 m" or "30 m". */
export function pauseDuration(until: Date, now: Date = new Date(), t?: Words): string {
  const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h && m) return say(t, "pauseDurationHoursMinutes", `${h} h ${m} m`, { value0: h, value1: m })
  if (h) return say(t, "pauseDurationHours", `${h} h`, { value0: h })
  return say(t, "pauseDurationMinutes", `${m} m`, { value0: m })
}

/** "Paused · 1 h 20 m", for the sun pill beside the status line while a pause runs. */
export function pauseLeftLabel(until: Date, now: Date = new Date(), t?: Words): string {
  return say(t, "pausedWithDuration", `Paused · ${pauseDuration(until, now)}`, { value0: pauseDuration(until, now, t) })
}

/** "Paused · 1 h 20 m left", for the sidebar foot. */
export function pauseLeftRemaining(until: Date, now: Date = new Date(), t?: Words): string {
  return say(t, "pausedRemaining", `Paused · ${pauseDuration(until, now)} left`, {
    value0: pauseDuration(until, now, t),
  })
}
