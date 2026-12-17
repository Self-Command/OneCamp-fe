"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A person's switch for read receipts in DMs and group chats. Off, others
 * don't see when they've read a message, and they don't see others' either.
 * Greyed out when the workspace has turned read receipts off.
 */

import * as React from "react"
import { SettingsList, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { usePreferenceSwitch } from "./usePreferenceSwitch"

export function ReadReceiptsCard() {
    const { t: i18nT } = useTranslation();
  
  const { data, value, status, change } = usePreferenceSwitch("read_receipts", i18nT("readReceipts"))
  // Nothing while the shared answer loads or failed: the email card above
  // reads the same request and says which.
  if (!data || value === undefined) return null
  const allowed = data.read_receipts_allowed !== false

  return (
    <SettingsSection
      id="notifications-read-receipts"
      title={i18nT("readReceipts")}
      description={i18nT("inDMsAndGroupChats2")}
    >
      <SettingsList>
        <SwitchRow
          id="read-receipts"
          label={i18nT("sendAndSeeReadReceipts")}
          description={allowed ? i18nT("othersSeeSeenOnceYou") : i18nT("yourWorkspaceHasTurnedRead")}
          checked={allowed && !!value}
          locked={allowed ? undefined : i18nT("yourWorkspaceHasTurnedRead")}
          status={status}
          onChange={(v) => void change(v)}
        />
      </SettingsList>
    </SettingsSection>
  )
}
