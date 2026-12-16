"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A person's switch for Who knows (DG9): whether others may see them
 * suggested as someone who knows about something, from the work they can
 * open. On by default (O-DG3); off, they're left out of every answer,
 * wherever it's asked, and can still ask. Both editions draw it.
 *
 * Instant, like every setting on the page: the row's saved tick says it
 * held; a failure puts the switch back and says the server's reason.
 */

import * as React from "react"
import { SettingsCard, SwitchRow } from "@/components/ui/settingsSection"
import { switchOffer, useSaveStatus } from "@/components/ui/saveStatus"
import { useFetch } from "@/hooks/useFetch"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { WHO_KNOWS_PATHS } from "@/lib/whoKnows/key"

type Mine = { data?: { listed?: boolean } }

export default function WhoKnowsSettingCard() {
    const { t: i18nT } = useTranslation();
  
  const mine = useFetch<Mine>(WHO_KNOWS_PATHS.me, undefined, { revalidateOnFocus: false }, OWN_ERRORS)
  const { status, run } = useSaveStatus()
  const listed = mine.data?.data?.listed
  // Nothing while it loads or if it failed: a switch that guesses would be wrong half the time.
  if (listed === undefined) return null

  // A failure puts back the other side, never a value read here: the toast's
  // Undo calls this from the render the change was made in.
  const switchWords = { on: i18nT("uiOn"), off: i18nT("uiOff") }
  const change = async (next: boolean): Promise<boolean> => {
    void mine.mutate({ data: { listed: next } }, { revalidate: false })
    const held = await run(
      () => axiosInstance.put(WHO_KNOWS_PATHS.me, { listed: next }, OWN_ERRORS),
      switchOffer(i18nT("showMeInWhoKnows"), next, change, switchWords),
    )
    if (!held) void mine.mutate({ data: { listed: !next } }, { revalidate: false })
    return held
  }

  return (
    <SettingsCard>
      <SwitchRow
        id="who-knows-listed"
        label={i18nT("showMeInWhoKnows")}
        description={
          listed
            ? i18nT("whenSomeoneAsksWhoKnows")
            : i18nT("youReLeftOutOf")
        }
        checked={listed}
        status={status}
        onChange={(v) => void change(v)}
      />
    </SettingsCard>
  )
}
