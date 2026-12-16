import { formatSendAt } from "@/lib/messages/schedulePresets"

type Words = (key: string, options?: { defaultValue?: string; value0?: string }) => string

/**
 * The line under your name in the More sheet's You row (design v3, S12 on a
 * phone): what state you are in, most specific first. Focus outranks a pause,
 * a pause outranks your status text, and with none of them you are "Active".
 * Pure, for its test.
 */
export function youStatusLine({
  focusUntil,
  pausedUntil,
  emoji,
  text,
  t,
}: {
  focusUntil: Date | null
  pausedUntil: Date | null
  emoji?: string | null
  text?: string | null
  t?: Words
}): string {
  const sendAt = (d: Date) => formatSendAt(d)
  if (focusUntil) {
    return typeof t === "function"
      ? t("youStatusInFocusUntil", { defaultValue: `In focus until ${sendAt(focusUntil)}`, value0: sendAt(focusUntil) })
      : `In focus until ${sendAt(focusUntil)}`
  }
  if (pausedUntil) {
    return typeof t === "function"
      ? t("notificationsPausedUntil", { defaultValue: `Notifications paused until ${sendAt(pausedUntil)}`, value0: sendAt(pausedUntil) })
      : `Notifications paused until ${sendAt(pausedUntil)}`
  }
  const status = [emoji, text?.trim()].filter(Boolean).join(" ")
  if (status) return status
  return typeof t === "function" ? t("uiActive", { defaultValue: "Active" }) : "Active"
}
