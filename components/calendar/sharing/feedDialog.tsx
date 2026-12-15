"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A calendar in another app (calendar B8): a secret link of the person's own
 * that Google Calendar, Apple Calendar or Outlook reads to keep the calendar
 * up to date, showing when they're busy or everything. A chunk of its own,
 * opened from a calendar's menu or a phone's calendar options, on the shared
 * link dialog (components/dialog/feedLinkDialog.tsx). Opened for your own, it
 * offers one link to everything you can see (basecamp-05) on the same dialog.
 */

import * as React from "react"
import { SegmentedControl } from "@/components/ui/segmentedControl"
import { FeedLinkDialog, useFeedLink, type FeedLink } from "@/components/dialog/feedLinkDialog"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { useCalendarList } from "@/lib/calendar/calendarList"

type Scope = "busy" | "full"
/** Which of your links: your calendar's, or the one to everything you can see. */
type Target = "own" | "workspace"

/** A person's link to a calendar, as GET/PUT …/feed answer. */
interface Feed extends FeedLink {
  scope?: Scope
  most: Scope
}

const feedUrl = (id: string) => `/calendar/calendars/${encodeURIComponent(id)}/feed`
/** The server's name for the link to everything a member sees. */
const WORKSPACE = "workspace"

export default function FeedDialog({
  calendar,
  onClose,
}: {
  /** The calendar to show elsewhere; your own when none is named. */
  calendar?: { id: string; name: string }
  onClose: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const own = useCalendarList().find((c) => c.kind === "personal")
  // Only a member has a calendar of their own; a guest's or a bot's session is refused the link to everything.
  const offersAll = !calendar && !!own
  const [target, setTarget] = React.useState<Target>("own")
  const all = offersAll && target === "workspace"
  const id = all ? WORKSPACE : calendar?.id || own?.id || ""
  const feed = useFeedLink<Feed>(id ? feedUrl(id) : "")
  const most: Scope = feed.link?.most ?? "full"
  const [scope, setScope] = React.useState<Scope | null>(null)
  // Out of the box a link shows the least, when it's busy: it gets forwarded, and
  // Outlook's publishing starts there too. Everything is a choice someone makes.
  const chosen: Scope = most === "busy" ? "busy" : (scope ?? feed.link?.scope ?? "busy")
  const name = calendar?.name?.trim()
  return (
    <FeedLinkDialog
      feed={feed}
      title={calendar ? i18nT("showInAnotherApp2", { value0: (name || i18nT("showInAnotherApp2ThisCalendar")) }) : all ? i18nT("showEverythingYouCanSee") : i18nT("showYourCalendarInAnother")}
      description={
        all
          ? i18nT("oneLinkToYourCalendar")
          : i18nT("googleCalendarAppleCalendarAnd")
      }
      linkName={all ? "The link to everything you can see" : "The calendar's link"}
      subject={all ? "the link to everything you can see" : "the calendar's link"}
      showing={feed.link?.scope === "busy" ? "when it's busy" : "everything"}
      make={async () => (await axiosInstance.put(feedUrl(id), { scope: chosen }, OWN_ERRORS)).data.data as Feed}
      stop={async () => {
        await axiosInstance.delete(feedUrl(id), OWN_ERRORS)
        return { live: false, most }
      }}
      onClose={onClose}
      data-feed-dialog=""
    >
      {offersAll ? (
        <div className="grid gap-1.5">
          <span className="text-ui-sm font-medium text-ink" id="feed-target-label">
            {i18nT("aLinkTo")}</span>
          <SegmentedControl<Target>
            className="justify-self-start"
            aria-labelledby="feed-target-label"
            value={target}
            onValueChange={setTarget}
            disabled={feed.running !== null}
            options={[
              { value: "own", label: i18nT("yourCalendar2") },
              { value: "workspace", label: i18nT("everythingYouCanSee") },
            ]}
          />
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <span className="text-ui-sm font-medium text-ink" id="feed-scope-label">
          {i18nT("theLinkShows")}</span>
        <SegmentedControl<Scope>
          className="justify-self-start"
          aria-labelledby="feed-scope-label"
          value={chosen}
          onValueChange={setScope}
          disabled={feed.running !== null}
          options={[
            { value: "busy", label: i18nT("whenItSBusy") },
            { value: "full", label: i18nT("everything"), disabled: most === "busy" },
          ]}
        />
        {most === "busy" ? <p className="text-meta text-ink-3">{i18nT("youSeeOnlyWhenThey")}</p> : null}
      </div>
    </FeedLinkDialog>
  )
}
