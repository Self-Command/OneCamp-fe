"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { NotificationPreferencesCard } from "@/components/notifications/NotificationPreferencesCard"
import { AgentNotePreferenceCard } from "@/components/notifications/AgentNotePreferenceCard"
import { ReadReceiptsCard } from "@/components/notifications/ReadReceiptsCard"
import { DocViewsCard } from "@/components/notifications/DocViewsCard"
import dynamic from "next/dynamic"
import { SETTINGS_STACK, SettingsRowsSkeleton, SettingsSection } from "@/components/ui/settingsSection"
import { SectionHeader } from "../SectionHeader"

/**
 * Notifications (design v3, admin S2): one save model on the whole page,
 * instant, each row with its saved tick. The sections carry the ids Search
 * settings lands on: notifications-email, -digest, -quiet, -test, -keywords,
 * -daily-note, -read-receipts and -doc-views.
 */
// Keywords and VIPs load after the page (their chips and people picker are
// 50 KB of source): the section, its id for Search settings, and a skeleton
// hold the place.
function KeywordsAndVipsLoading() {
  const { t: i18nT } = useTranslation();
  return (
    <SettingsSection id="notifications-keywords" title={i18nT("keywordsAndVIPs")}>
      <SettingsRowsSkeleton rows={2} control="field" />
    </SettingsSection>
  );
}
const KeywordsAndVipsCard = dynamic(() => import("@/components/notifications/KeywordsAndVipsCard").then((m) => m.KeywordsAndVipsCard), {
  loading: KeywordsAndVipsLoading,
})

// Send me a test (A4 H3) rides the same chunk, with the panel it opens: its section's place, id and title hold it.
function NotifyTestLoading() {
  const { t: i18nT } = useTranslation();
  return (
    <SettingsSection id="notifications-test" title={i18nT("test")} description={i18nT("checkThatNotificationsReachYou")}>
      <SettingsRowsSkeleton rows={1} control="button" />
    </SettingsSection>
  );
}
const NotifyTestSection = dynamic(() => import("@/components/notifications/KeywordsAndVipsCard").then((m) => m.NotifyTestSection), {
  loading: NotifyTestLoading,
})

export default function NotificationSettingsPage() {
  return (
    <div className={SETTINGS_STACK}>
      <SectionHeader href="/app/settings/notifications" />
      <NotificationPreferencesCard />
      <NotifyTestSection />
      <KeywordsAndVipsCard />
      <AgentNotePreferenceCard />
      <ReadReceiptsCard />
      <DocViewsCard />
    </div>
  )
}
