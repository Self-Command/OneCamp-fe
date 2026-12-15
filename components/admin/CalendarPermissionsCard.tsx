"use client"
import { useTranslation } from "@/lib/utils/i18n";

// The workspace's calendar privacy (calendar A6, owner decision O7): members
// see when other members are busy, and never what, on a calendar not shared
// with them. On by default; an admin may turn it off, and then such a
// calendar shows nothing. A calendar shared with someone shows what it is
// shared to show either way. And whether members may show a calendar in
// another app (basecamp-05): a secret link is a bearer link, so an admin may
// turn every one off at once; it answers like an unknown link from then on.
// Each switch row saves on change and says "Saved" beside its label; a
// refusal puts it back and says why. The server records each change.

import { SettingsCard, SettingsCardError, SettingsRowsSkeleton, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { useFetch } from "@/hooks/useFetch"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { CALENDAR_FREEBUSY, type PolicyInfo } from "@/services/workAccessService"
import { ADMIN_POLICIES_KEY } from "@/components/admin/adminPolicies"
import { usePolicySwitch } from "@/components/admin/usePolicySwitch"

// basecamp-05: members may show a calendar in another app through a secret link; off, every link stops at
// once. Kept here, not beside CALENDAR_FREEBUSY: that file is on first screens, and only this card names it.
const CALENDAR_FEEDS = "calendar.feeds.allowed"

export default function CalendarPermissionsCard() {
    const { t: i18nT } = useTranslation();
  
  const policies = useFetch<{ data: PolicyInfo[] }>(ADMIN_POLICIES_KEY, undefined, undefined, OWN_ERRORS)
  const busyInfo = policies.data?.data?.find((p) => p.key === CALENDAR_FREEBUSY)
  const feedsInfo = policies.data?.data?.find((p) => p.key === CALENDAR_FEEDS)
  const busy = usePolicySwitch(CALENDAR_FREEBUSY, "Members see when others are busy", busyInfo)
  const feeds = usePolicySwitch(CALENDAR_FEEDS, "Members can show a calendar in another app", feedsInfo)

  let body: React.ReactNode
  if (!policies.data && !policies.isError) {
    body = (
      <SettingsCard aria-label={i18nT("loadingTheCalendarPermissions")}>
        <SettingsRowsSkeleton rows={1} />
      </SettingsCard>
    )
  } else if (!busyInfo && !feedsInfo) {
    body = (
      <SettingsCard>
        <SettingsCardError what="the calendar permissions" onRetry={() => void policies.mutate()} />
      </SettingsCard>
    )
  } else {
    body = (
      <SettingsCard>
        {busyInfo ? (
          <SwitchRow
            label={i18nT("membersSeeWhenOthersAre")}
            description={i18nT("onlyWhenNeverWhatA")}
            {...busy}
          />
        ) : null}
        {feedsInfo ? (
          <SwitchRow
            label={i18nT("membersCanShowACalendar")}
            description={i18nT("offStopsEveryLinkAt")}
            {...feeds}
          />
        ) : null}
      </SettingsCard>
    )
  }

  return (
    <SettingsSection title={i18nT("calendars")} description={i18nT("whatMembersSeeOfEach")}>
      {body}
    </SettingsSection>
  )
}
