"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A person's choice to be left out of docs' "Viewed by" and Insights. Off,
 * their views are recorded nowhere: not by name, not in a day's count.
 */

import * as React from "react"
import { SettingsList, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { usePreferenceSwitch } from "./usePreferenceSwitch"

export function DocViewsCard() {
    const { t: i18nT } = useTranslation();
  
  const { data, value, status, change } = usePreferenceSwitch("record_views", i18nT("recordMyViews"))
  if (!data || value === undefined) return null
  return (
    <SettingsSection
      id="notifications-doc-views"
      title={i18nT("docViews")}
      description={i18nT("whatADocSOwner")}
    >
      <SettingsList>
        <SwitchRow
          id="record-views"
          label={i18nT("recordMyViews")}
          description={i18nT("yourNameAppearsInA")}
          checked={!!value}
          status={status}
          onChange={(v) => void change(v)}
        />
      </SettingsList>
    </SettingsSection>
  )
}
