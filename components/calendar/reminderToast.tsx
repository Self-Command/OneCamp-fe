"use client"
import { useTranslation } from "@/lib/utils/i18n";

// A reminder in the open app (calendar A5): the live notice the server
// raises for a reminder becomes a toast, "Design review in 10 minutes", with
// when and where it is, one action (Join when the event has a call, NR-9,
// else Open), and a quiet Snooze that opens the snoozes that still fit
// (NR-4). Its code loads only when a
// reminder comes. The desktop app raises its own native notice instead
// (lib/desktopNotices), and a push that reaches the open app in the
// foreground leaves reminders to this (FCMHandler).

import * as React from "react"
import Link from "next/link"
import { toast } from "@/hooks/use-toast"
import { ToastAction } from "@/components/ui/toast"
import { Bell } from "@/lib/icons"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { GetEndpointUrl } from "@/services/endPoints"
import { eventCallOf } from "@/lib/calendar/joinLink"
import { snoozeReminderRequest } from "@/lib/calendar/eventsApi"
import { clockTime } from "@/lib/utils/date/clock"
import { apiErrorMessage } from "@/lib/utils/apiError"
import type { CalendarEventInterface } from "@/types/calendar"

/** A live notice as the server sends it (models/mqtt MqttDesktopNotice). */
export interface ReminderNotice {
  notice_id?: string
  sent_at?: string
  data?: Record<string, string>
}

/** A reminder older than this is a replay on reconnecting, not news. */
const MAX_AGE_MS = 2 * 60_000
/** Shown long enough to act on, as Google's pop-up waits. */
const SHOWN_MS = 30_000
const MINUTE = 60_000

const seen = new Set<string>()

/** Whether a live notice or a push is a calendar reminder. Pure. */
export function isReminder(data: Record<string, string> | undefined | null): boolean {
  return data?.type === "calendar" && (data.tag ?? "").startsWith("reminder:")
}

/** A way to bring a reminder back, as the API names it. */
export interface SnoozeChoice {
  until: "5m" | "start" | "1m"
  /** What the toast shows: "5 min". */
  label: string
  /** And what it is called: "Snooze for 5 minutes". */
  name: string
  /** When it would come back. */
  at: number
}

/**
 * The snoozes a reminder offers at now (NR-4): in five minutes, a minute
 * before, when it starts; each only while it is still ahead and before the
 * event ends (the API's own rule), and a minute before only when that is
 * more than a minute away. Soonest first. Pure.
 */
export function snoozeChoices(data: Record<string, string>, now: number): SnoozeChoice[] {
  const start = Date.parse(data.start ?? "")
  const end = Date.parse(data.end ?? "")
  const fits = (at: number) => at > now && (Number.isNaN(end) || at < end)
  const out: SnoozeChoice[] = []
  const five = now + 5 * MINUTE
  if (fits(five)) out.push({ until: "5m", label: "5 min", name: "Snooze for 5 minutes", at: five })
  if (!Number.isNaN(start)) {
    if (start - MINUTE - now > MINUTE && fits(start - MINUTE)) out.push({ until: "1m", label: "1 min before", name: "Snooze until a minute before", at: start - MINUTE })
    if (start - now > MINUTE && fits(start)) out.push({ until: "start", label: "At the start", name: "Snooze until it starts", at: start })
  }
  return out.sort((a, b) => a.at - b.at)
}

/**
 * The reminder's line (when it is, and where), then one quiet "Snooze" that
 * opens its choices in place: a toast carries one action (Join or Open), so
 * the snoozes wait behind a word (DESIGN-BUILD-2's review of A5).
 */
function ReminderBody({ when, where, choices, onSnooze }: { when?: string; where?: string; choices: SnoozeChoice[]; onSnooze: (c: SnoozeChoice) => void }) {
    const { t: i18nT } = useTranslation();
  
  const [open, setOpen] = React.useState(false)
  const line = [when, where].filter(Boolean).join(" · ")
  return (
    <>
      {line ? <span className="block">{line}</span> : null}
      {choices.length ? (
        open ? (
          <span role="group" aria-label={i18nT("snoozeUntil")} className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5" data-reminder-snooze="">
            {choices.map((c) => (
              <button
                key={c.until}
                type="button"
                aria-label={i18nT(
                    c.until === "5m" ? "snoozeFor5Min" : c.until === "1m" ? "snoozeUntilMinuteBefore" : "snoozeUntilStart",
                  { defaultValue: c.name },
                )}
                onClick={() => onSnooze(c)}
                className="rounded-sm font-medium text-ink-2 underline-offset-2 outline-none hover:text-ink hover:underline focus-visible:ring-2 focus-visible:ring-brand"
              >
                {i18nT(
                  c.until === "5m" ? "t5Min" : c.until === "1m" ? "t1MinBefore" : "atTheStart",
                  { defaultValue: c.label },
                )}
              </button>
            ))}
          </span>
        ) : (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            className="mt-1 rounded-sm text-ink-3 outline-none hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-brand"
            data-reminder-snooze-open=""
          >
            {i18nT("snooze")}</button>
        )
      ) : null}
    </>
  )
}

/** Opens the event: its own page, which on a computer opens it beside the calendar. */
const openAction = (ref: string, i18nT?: (key: string, options?: { defaultValue?: string; value0?: string | number }) => string) => (
  <ToastAction asChild altText={i18nT ? i18nT("openEventAria", { defaultValue: "Open the event" }) : "Open the event"}>
    <Link href={`/app/calendar/event/${encodeURIComponent(ref)}`} data-reminder-open="">
      {i18nT ? i18nT("open", { defaultValue: "Open" }) : "Open"}
    </Link>
  </ToastAction>
)

/** Shows a reminder once, unless it is a replay. */
export async function showReminder(
  notice: ReminderNotice,
  now: number = Date.now(),
  i18nT?: (key: string, options?: { defaultValue?: string; value0?: string | number }) => string,
): Promise<void> {
  const id = notice.notice_id ?? ""
  const data = notice.data ?? {}
  if (!id || seen.has(id) || !isReminder(data)) return
  const sent = notice.sent_at ? Date.parse(notice.sent_at) : NaN
  if (!Number.isNaN(sent) && now - sent > MAX_AGE_MS) return
  seen.add(id)
  const ref = data.type_id ?? ""

  let shown: ReturnType<typeof toast> | null = null
  const snooze = async (c: SnoozeChoice) => {
    const req = snoozeReminderRequest(ref, c.until)
    try {
      const res = await axiosInstance.post(`${req.apiEndpoint}${req.appendToUrl}`, req.payload, OWN_ERRORS)
      shown?.dismiss()
      const at = res.data?.data?.at as string | undefined
      toast({
        title: at
          ? i18nT
            ? i18nT("snoozedUntil", { value0: clockTime(at), defaultValue: "Snoozed until {{value0}}" })
            : `Snoozed until ${clockTime(at)}`
          : i18nT
            ? i18nT("snoozedAction", { defaultValue: "Snoozed" })
            : "Snoozed",
      })
    } catch (err) {
      toast({
        title: apiErrorMessage(
          err,
          i18nT ? i18nT("couldnTSnoozeItTry", { defaultValue: "Couldn't snooze it. Try again." }) : "Couldn't snooze it. Try again.",
          i18nT,
        ),
        variant: "destructive",
      })
    }
  }
  const choices = ref ? snoozeChoices(data, now) : []
  const body = (where?: string) => <ReminderBody when={data.body} where={where} choices={choices} onSnooze={(c) => void snooze(c)} />
  const look = { title: data.title, duration: SHOWN_MS, tone: "info" as const, icon: <Bell className="size-3.5" /> }
  shown = toast({ ...look, description: body(), ...(ref ? { action: openAction(ref, i18nT) } : {}) })
  if (!ref) return
  // Join in Open's place when the event has a call (NR-9), and where it is beside when.
  try {
    const res = await axiosInstance.get(`${GetEndpointUrl.GetEvent}/${encodeURIComponent(ref)}`, OWN_ERRORS)
    const event = res.data?.data as CalendarEventInterface | undefined
    if (!event) return
    // Its guest call (calendar B11), else the link in its notes, else its own room (gcal-15).
    const call = eventCallOf(event, window.location.origin)
    const link = call?.join
    const where = event.event_location?.trim() || undefined
    if (!link && !where) return
    shown.update({
      ...look,
      id: shown.id,
      open: true,
      description: body(link && where === link ? undefined : where),
      action: link ? (
        <ToastAction asChild altText={i18nT ? i18nT("joinTheCall", { defaultValue: "Join the call" }) : "Join the call"}>
          <a href={link} {...(call?.own ? {} : { target: "_blank", rel: "noopener noreferrer" })} data-reminder-join="" className="pointer-coarse:h-11">
            {i18nT ? i18nT("join", { defaultValue: "Join" }) : "Join"}
          </a>
        </ToastAction>
      ) : (
        openAction(ref, i18nT)
      ),
    })
  } catch {
    // Open stays.
  }
}
