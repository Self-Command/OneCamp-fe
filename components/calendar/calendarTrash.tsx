"use client"

import { useRouter } from "next/navigation"
import { lazyView } from "@/lib/lazy/lazyView"
import { usePost } from "@/hooks/usePost"
import { toast } from "@/hooks/use-toast"
import { ErrorState } from "@/components/ui/error-state"
import { LoadFailedRow } from "@/components/ui/load-failed-row"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { calendarRoute } from "@/lib/calendar/route"
import { restoreEventRequest, trashReadRequest, trashedWindow, type TrashedEvent } from "@/lib/calendar/trash"
import { useTranslation } from "@/lib/utils/i18n"

// The calendar's Trash, for the Calendars panel and the phone's calendar options. This side sends the reads and
// restores, so the sheet's chunk reaches no shared code (main's rule, 30 Oct).
const Part = lazyView(() => import("@/components/calendar/trash/calendarTrashDialog"))

export const warmCalendarTrash = () => Part.warm()

// lib/calendar/liveEvent's CALENDAR_LIVE_EVENT (calendarTrash.test.tsx holds the two equal).
const CALENDAR_LIVE = "onecamp:calendar-live"

export interface RestoreDeps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- usePost's makeRequest, typed per request
  send: (req: any) => Promise<unknown>
  show: (day: Date) => void
  labels?: {
    untitled: string
    restored: (name: string) => string
    showAction: string
    showHint: (name: string) => string
    failure: string
  }
}

const DEFAULT_LABELS: NonNullable<RestoreDeps["labels"]> = {
  untitled: "Untitled event",
  restored: (name) => `Restored “${name}”`,
  showAction: "Show",
  showHint: (name) => `Show ${name} on the calendar`,
  failure: "Couldn't restore it. Try again.",
}

/**
 * Puts one back, on an open grid at once (its live re-read), with a toast whose Show jumps to its day; else why not.
 * A date that is no day (trashedWindow) has no window and nothing to show: every open list reads again, no Show.
 */
export async function restoreFromTrash({ send, show, labels = DEFAULT_LABELS }: RestoreDeps, e: TrashedEvent): Promise<string | null> {
  try {
    await send(restoreEventRequest(e.id))
  } catch (err) {
    return apiErrorMessage(err, labels.failure)
  }
  const { from, to } = trashedWindow(e)
  // trashedWindow's `to` is a day whenever its `from` is.
  const day = isNaN(from.getTime()) ? null : from
  window.dispatchEvent(new CustomEvent(CALENDAR_LIVE, { detail: day ? { event_id: e.id, from: day.toISOString(), to: to.toISOString() } : { event_id: e.id } }))
  const name = e.title.trim() || labels.untitled
  const action = day
    ? await import("@/components/calendar/undoToast").then((m) => m.toastAction(labels.showAction, labels.showHint(name), () => show(day)), () => undefined)
    : undefined
  toast({ tone: "success", title: labels.restored(name), action })
  return null
}

/** A failed read of the trash, said through the shared error states: the dialog's chunk reaches no path in, so it is handed them. */
function OlderTrashFailure({ shown, retry }: { shown: boolean; retry: () => void }) {
  const { t: i18nT } = useTranslation()
  return (
    <LoadFailedRow shown={shown} onRetry={retry}>
      {i18nT("trashOlderEventsFailed")}
    </LoadFailedRow>
  )
}

export const trashFailed = {
  first: (retry: () => void) => <ErrorState compact subject="your trash" subjectKey="errorLoadYourTrash" onRetry={retry} />,
  older: (shown: boolean, retry: () => void) => <OlderTrashFailure shown={shown} retry={retry} />,
}

export function CalendarTrash({ onClose }: { onClose: () => void }) {
  const { t: i18nT } = useTranslation()
  const post = usePost()
  const router = useRouter()
  return (
    <Part.View
      fallback={null}
      render={(m) => (
        <m.default
          read={(after) => post.makeRequest(trashReadRequest(after)) as Promise<TrashedEvent[] | undefined>}
          onRestore={(e) =>
            restoreFromTrash(
              {
                send: post.makeRequest,
                show: (day) => {
                  onClose()
                  router.push(calendarRoute({ date: day }))
                },
                labels: {
                  untitled: i18nT("untitledEvent"),
                  restored: (name) => i18nT("restored2", { value0: name }),
                  showAction: i18nT("show"),
                  showHint: (name) => i18nT("showEventCalendar", { value0: name }),
                  failure: i18nT("couldnTRestoreEvent"),
                },
              },
              e,
            )
          }
          onClose={onClose}
          failed={trashFailed}
        />
      )}
    />
  )
}
