"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Booking pages, owner side (content.md K06): Calendly's links, self-hosted.
// A page of its own at /app/calendar/booking, reached from the calendars
// popover. The pages sit as rows in one card; editing one is a form beside a
// live preview of what the person booking will see, a chunk of its own
// (bookingEditor.tsx) fetched as the pointer or the focus reaches the list.

import * as React from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowLeft, Check, ChevronLeft, Copy, ExternalLink, Link2, Plus, Trash2 } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"
import { RESOURCE_ROW, ResourceListEmpty, ResourceListSkeleton } from "@/components/dialog/resourceListParts"
import { lazyView } from "@/lib/lazy/lazyView"
import { useFetch } from "@/hooks/useFetch"
import { useMyId } from "@/hooks/useMyId"
import { usePost } from "@/hooks/usePost"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { CalendarGet, CalendarPost } from "@/services/endpoints/calendar"
import { bookingPageUrl, type BookingQuestion } from "@/services/bookingService"
import type { WorkingHours } from "@/lib/calendar/availability"
import type { BookingHost, TeamMode } from "@/lib/booking/team"
import { BookingHosting } from "@/components/calendar/bookingHosting"
import { ErrorState } from "@/components/ui/error-state"

export interface BookingPage {
  id?: string
  slug: string
  title: string
  description: string
  duration_minutes: number
  hours: WorkingHours
  buffer_minutes: number
  min_notice_minutes: number
  max_days_ahead: number
  active: boolean
  /** Its bookings still to come (the server's count; absent from an older one). */
  upcoming_bookings?: number
  /** What its booking form asks, in order (gcal-7 H3; absent from an older server). */
  questions?: BookingQuestion[]
  /** Yours alone, or hosted with members (gcal-7 H4; absent from an older server: solo). */
  team_mode?: TeamMode
  /** Who hosts it with you, the owner never among them. */
  hosts?: BookingHost[]
}

/**
 * What deleting a page is said to do (CAL-BUG-3): its link stops working, and
 * how many upcoming bookings it has. It used to promise "Bookings already made
 * stay on your calendar" while deleting them, and every guest's link with them.
 */
export function deletePageWords(upcoming: number | undefined): string {
  if (upcoming === undefined) return "Its link stops working. Bookings already made stay on your calendar."
  if (upcoming === 0) return "Its link stops working. It has no upcoming bookings."
  // Only what holds everywhere: some servers keep a page with bookings to come
  // (they answer 409, "Switch it off instead"), so what happens to them is
  // the answer's to say, in the dialog or the toast after.
  return `Its link stops working. It has ${upcoming} upcoming ${upcoming === 1 ? "booking" : "bookings"}.`
}

const Editor = lazyView(() => import("@/components/calendar/bookingEditor"))
/** Starts loading the editor, so it's in by the press. */
const warmEditor = () => void Editor.prefetch()

/** What is open: the list (null), a page, or a new one. */
type Editing = BookingPage | "new" | null

export function BookingSettings() {
    const { t: i18nT } = useTranslation();
  
  const { data, isLoading, isError, mutate } = useFetch<{ data: BookingPage[] }>(CalendarGet.GetBookingPages)
  const [editing, setEditing] = React.useState<Editing>(null)
  // Kept out of their own page's hosts; the shell has fetched it.
  const me = useMyId()
  const pages = data?.data ?? []

  return (
    <div className="h-full overflow-y-auto bg-sheet" data-booking-settings="">
      <div className="mx-auto w-full max-w-[960px] px-4 pb-16 pt-6 sm:px-8">
        {/* One left edge for the title, its line, the card and New booking page
            (PTC-52): on a computer the back arrow sits in the gutter. */}
        <div className="flex items-center gap-2 pb-1 sm:-ml-9" data-booking-header="">
          {editing ? (
            <Button variant="ghost" size="icon-sm" aria-label={i18nT("backToBookingPages")} onClick={() => setEditing(null)}>
              <ChevronLeft />
            </Button>
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label={i18nT("backToTheCalendar")} asChild>
              <Link href="/app/calendar">
                <ArrowLeft />
              </Link>
            </Button>
          )}
          <h1 className="font-display text-title-2 font-semibold text-ink">{editing ? (editing === "new" ? i18nT("newBookingPage") : editing.title || i18nT("bookingPage")) : i18nT("bookingPages")}</h1>
        </div>
        <p className="pb-6 pl-9 text-ui text-ink-2 sm:pl-0">
          {editing ? i18nT("peopleOutsideYourWorkspacePick") : i18nT("shareALinkAndLet")}
        </p>
        {editing ? (
          <Editor.View
            fallback={<Skeleton aria-busy="true" aria-label={i18nT("openingTheEditor")} className="h-[540px] rounded-[16px]" />}
            render={(m) => (
              <m.BookingEditor
                page={editing === "new" ? null : editing}
                ownerId={me}
                onCancel={() => setEditing(null)}
                onSaved={async () => {
                  await mutate()
                  setEditing(null)
                }}
              />
            )}
          />
        ) : (
          <>
            <BookingHosting />
            <PageList pages={pages} loading={isLoading} failed={!!isError && !data} onEdit={setEditing} onChanged={() => void mutate()} />
          </>
        )}
      </div>
    </div>
  )
}

function PageList({ pages, loading, failed, onEdit, onChanged }: { pages: BookingPage[]; loading: boolean; failed: boolean; onEdit: (p: BookingPage | "new") => void; onChanged: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const { makeRequest, isSubmitting } = usePost()
  const { toast } = useToast()
  const confirm = useConfirm()
  const [copied, setCopied] = React.useState<string | null>(null)

  const copy = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(bookingPageUrl(slug))
      setCopied(slug)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      toast({ title: i18nT("couldnTCopy"), description: bookingPageUrl(slug), tone: "error" })
    }
  }
  const remove = (p: BookingPage) =>
    confirm({
      title: i18nT("deleteTheBookingPage", { value0: (p.title) }),
      description: deletePageWords(p.upcoming_bookings),
      confirmText: i18nT("deleteBookingPage"),
      destructive: true,
      // A refusal (a server that keeps pages with bookings to come) is said in
      // the dialog, in the server's words, and the page stays.
      onConfirm: async () => {
        const res = await makeRequest<{ id: string }, { upcoming_bookings?: number }>({ apiEndpoint: CalendarPost.DeleteBookingPage, payload: { id: p.id! }, quiet: true })
        const left = typeof res?.upcoming_bookings === "number" ? res.upcoming_bookings : p.upcoming_bookings
        toast({
          title: i18nT("deleted3", { value0: (p.title) }),
          description: left ? i18nT("upcomingOnYourCalendar", { value0: (left), value1: ((left === 1 ? i18nT("upcomingOnYourCalendarBookingStays") : i18nT("upcomingOnYourCalendarBookingsStay"))) }) : i18nT("itsLinkNoLongerWorks"),
        })
        onChanged()
      },
    })

  return (
    <div className="grid gap-4" onPointerEnter={warmEditor} onFocus={warmEditor}>
      {/* One card; the pages are rows inside it, not cards of their own. */}
      <section className="rounded-[16px] bg-sheet p-2 shadow-e1 ring-1 ring-line" data-booking-list="">
        {loading ? (
          <ResourceListSkeleton label={i18nT("loadingBookingPages")} rows={2} />
        ) : failed ? (
          // A failed read is said as one, with Try again: "No booking pages yet" told a host with five live pages they had none.
          <ErrorState compact subject="your booking pages" subjectKey="errorLoadYourBookingPages" onRetry={onChanged} />
        ) : pages.length === 0 ? (
          <div className="py-6">
            <ResourceListEmpty icon={Link2} title={i18nT("noBookingPagesYet")} description={i18nT("makeOneForIntroCalls")} />
          </div>
        ) : (
          <ul className="grid">
            {pages.map((p) => (
              <li key={p.id} className={RESOURCE_ROW} data-touch-group="">
                <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", p.active ? "bg-brand-muted text-brand-text" : "bg-sunken text-ink-3")}>
                  <Link2 className="size-4" />
                </span>
                <button type="button" onClick={() => onEdit(p)} className="min-w-0 flex-1 rounded-sm text-left">
                  <span className="block truncate text-ui font-medium text-ink">
                    {p.title}
                    {!p.active && <span className="ml-2 text-meta font-normal text-ink-3">{i18nT("paused")}</span>}
                  </span>
                  <span className="block truncate text-meta text-ink-3">
                    {p.duration_minutes} {i18nT("minBook")}{p.slug}
                    {p.upcoming_bookings ? i18nT("upcoming2", { value0: (p.upcoming_bookings) }) : ""}
                  </span>
                </button>
                <Button variant="ghost" size="icon-sm" aria-label={i18nT("copyTheLinkTo", { value0: (p.title) })} onClick={() => copy(p.slug)}>
                  {copied === p.slug ? <Check /> : <Copy />}
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={i18nT("open2", { value0: (p.title) })} asChild>
                  <a href={bookingPageUrl(p.slug)} target="_blank" rel="noreferrer">
                    <ExternalLink />
                  </a>
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={i18nT("delete2", { value0: (p.title) })} disabled={isSubmitting} onClick={() => remove(p)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Button onClick={() => onEdit("new")} className="justify-self-start">
        <Plus /> {i18nT("newBookingPage")}</Button>
    </div>
  )
}
