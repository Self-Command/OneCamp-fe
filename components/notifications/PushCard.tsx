"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { Bell } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { PushTurnOn } from "@/components/notifications/PushTurnOn"

/**
 * The Inbox's push card (components/notifications/PushInboxCard loads it while
 * this device has neither allowed nor blocked push, UX review 7 Dec, A14): the
 * browser is asked only from its Turn on. It sits in the feed's column
 * (components/activity/activityFeedFrame: 760px at most, 24px gutters from
 * md), not across the whole pane, and keeps the list's 16px gutter on a phone
 * (DESIGN-REVIEWER-1, 9 Dec).
 */
export function PushCard({ onNotNow }: { onNotNow: () => void }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <section aria-label={i18nT("getNotifiedOnThisDevice")} data-push-card="" className="mx-4 my-2 md:mx-6 md:max-w-[712px] flex items-center gap-3 rounded-[12px] bg-raised px-3.5 py-2.5 text-ui-sm text-ink shadow-e1 max-sm:flex-wrap">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-brand-muted text-brand" aria-hidden="true">
        <Bell className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{i18nT("getNotifiedOnThisDevice")}</p>
        <p className="text-meta text-ink-3">{i18nT("messagesMentionsAndRepliesReach")}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 max-sm:w-full max-sm:justify-end" data-touch-group="">
        <Button type="button" variant="ghost" size="sm" onClick={onNotNow}>
          {i18nT("notNow")}</Button>
        <PushTurnOn label={i18nT("turnOnNotificationsOnThis")} />
      </div>
    </section>
  )
}
