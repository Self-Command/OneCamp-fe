"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Settings > Permissions (basecamp-05): every calendar link a member has made,
// for a workspace admin, newest first. A link shows a calendar, or everything
// its person sees, in Google Calendar, Apple Calendar or Outlook; an admin may
// stop any of them, and its person is told who stopped it and when. Never its
// address: the server keeps only a hash, and this list carries none.

import * as React from "react"

import { SettingsCard, SettingsCardError, SettingsRowsSkeleton, SettingsSection } from "@/components/ui/settingsSection"
import { SingleAvatar } from "@/components/groupedAvatar/singleAvatar"
import { Button } from "@/components/ui/button"
import { useFetch } from "@/hooks/useFetch"
import { useConfirm } from "@/hooks/useConfirm"
import { useToast } from "@/hooks/use-toast"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { displayNameOf } from "@/lib/personName"
import type { UserProfileDataInterface } from "@/types/user"
import { apiErrorMessage, apiErrorStatus } from "@/lib/utils/apiError"
import { agoOrDate } from "@/lib/utils/date/dateWords"

// The sync ledger (gcal-8 H1w) loads through this module's lazy entry: a lazy group of its own put a copy of every module it reaches into twenty more chunks.
export { CalendarSyncCard } from "@/components/admin/CalendarSyncCard"

const FEEDS_URL = "/admin/calendar/feeds"

/** One member's link as the admin list answers it. */
interface FeedListing {
  id: string
  person: Pick<UserProfileDataInterface, "user_uuid" | "user_name" | "user_full_name" | "user_profile_object_key">
  target: "calendar" | "workspace"
  /** Its name only when the admin may see that calendar. */
  calendar?: { id: string; kind: string; name?: string }
  scope: "busy" | "full"
  created_at: string
  last_read_at?: string
}

/** A calendar the admin may not see, named by its kind. */
const KIND: Record<string, string> = {
  personal: "A personal calendar",
  project: "A project's calendar",
  channel: "A channel's calendar",
  team: "A team's calendar",
  external: "An imported calendar",
  subscribed: "A subscribed calendar",
}

function whichCalendar(f: FeedListing): string {
  if (f.target === "workspace") return "All calendars"
  return f.calendar?.name?.trim() || KIND[f.calendar?.kind ?? ""] || "A calendar"
}

function FeedRow({ feed, onGone }: { feed: FeedListing; onGone: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const confirm = useConfirm()
  const { toast } = useToast()
  const name = displayNameOf(feed.person) || "Someone"
  const now = new Date()
  const stop = () =>
    confirm({
      title: i18nT("stopSLink", { value0: (name) }),
      description: i18nT("calendarAppsReadingItStop", { value0: (name) }),
      confirmText: i18nT("stopLink"),
      destructive: true,
      onConfirm: async () => {
        try {
          await axiosInstance.delete(`${FEEDS_URL}/${encodeURIComponent(feed.id)}`, OWN_ERRORS)
          onGone()
          toast({ title: i18nT("sLinkIsStopped", { value0: (name) }) })
        } catch (e) {
          if (apiErrorStatus(e) === 404) {
            onGone()
            toast({ title: i18nT("thatLinkWasAlreadyStopped") })
          } else {
            toast({ title: i18nT("theLinkWasnTStopped"), description: apiErrorMessage(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
          }
        }
      },
    })
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3" data-calendar-feed={feed.id}>
      <span className="size-7 shrink-0">
        {/* The shared avatar reads only a person's names and picture, which the listing carries. */}
        <SingleAvatar userInfo={feed.person as UserProfileDataInterface} size={28} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-ui font-medium text-ink">{name}</p>
        <p className="text-meta text-ink-3">
          {whichCalendar(feed)} · {feed.scope === "busy" ? i18nT("whenItSBusy") : i18nT("everything")} {i18nT("made")}{" "}{agoOrDate(new Date(feed.created_at), now)} ·{" "}
          {feed.last_read_at ? i18nT("lastRead", { value0: (agoOrDate(new Date(feed.last_read_at), now)) }) : i18nT("neverRead")}
        </p>
      </div>
      {/* On a phone the action takes its own line under the name, so the name isn't squeezed. */}
      <div className="flex items-center max-sm:basis-full max-sm:pl-10">
        <Button variant="ghost" size="sm" className="text-danger-ink hover:text-danger-ink" aria-label={i18nT("stopSLink2", { value0: (name) })} onClick={stop}>
          {i18nT("stop")}</Button>
      </div>
    </li>
  )
}

export default function CalendarFeedsCard() {
    const { t: i18nT } = useTranslation();
  
  const feeds = useFetch<{ data?: { feeds?: FeedListing[]; more?: boolean } }>(FEEDS_URL, undefined, undefined, OWN_ERRORS)
  // Stopped here: gone from the list at once, without reading all of it again.
  const [gone, setGone] = React.useState<ReadonlySet<string>>(() => new Set())
  const list = (feeds.data?.data?.feeds ?? []).filter((f) => !gone.has(f.id))
  let body: React.ReactNode
  if (!feeds.data && !feeds.isError) {
    body = (
      <SettingsCard aria-label={i18nT("loadingTheCalendarLinks")}>
        <SettingsRowsSkeleton rows={2} control="button" />
      </SettingsCard>
    )
  } else if (!feeds.data) {
    body = (
      <SettingsCard>
        <SettingsCardError what="the calendar links" onRetry={() => void feeds.mutate()} />
      </SettingsCard>
    )
  } else if (!list.length) {
    body = (
      <SettingsCard>
        <p className="px-4 py-3 text-ui text-ink-2" data-calendar-feeds-empty="">
          {i18nT("noOneHasACalendar")}</p>
      </SettingsCard>
    )
  } else {
    body = (
      <SettingsCard>
        <ul className="divide-y divide-line">
          {list.map((f) => (
            <FeedRow key={f.id} feed={f} onGone={() => setGone((g) => new Set(g).add(f.id))} />
          ))}
        </ul>
        {feeds.data.data?.more ? <p className="border-t border-line px-4 py-2.5 text-meta text-ink-3">{i18nT("showingTheNewest500")}</p> : null}
      </SettingsCard>
    )
  }
  return (
    <SettingsSection
      id="permissions-calendar-links"
      title={i18nT("calendarLinks")}
      description={i18nT("linksMembersMadeToShow")}
    >
      {body}
    </SettingsSection>
  )
}
