"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * Whether others see when you're busy (gcal-14): each person's own choice,
 * kept in the Policy Registry at person scope (GET/PUT /calendar/freebusy).
 * A workspace that shows nobody's busy times wins: the switch is off and
 * can't be changed, and one line says why. It acts on the caller's own
 * choice alone; the server decides what anyone sees.
 */

import { useState } from "react"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { useFetch } from "@/hooks/useFetch"
import { isAppOffline } from "@/lib/connectivity"
import { SettingsCardError, SettingsList, SettingsRowsSkeleton, SettingsSection, SwitchRow } from "@/components/ui/settingsSection"
import { switchOffer, useSaveStatus } from "@/components/ui/saveStatus"

interface FreeBusy {
  hidden: boolean
  workspace: boolean
}

const URL = "/calendar/freebusy"

export function FreeBusySection() {
    const { t: i18nT } = useTranslation();
  
  const res = useFetch<{ data?: FreeBusy }>(URL, undefined, undefined, OWN_ERRORS)
  const save = useSaveStatus()
  // The switch moves at once and goes back if the save doesn't hold.
  const [moved, setMoved] = useState<boolean | null>(null)
  const got = res.data?.data
  const workspace = got?.workspace !== false
  const shown = moved ?? (!!got && !got.hidden)
  const switchWords = { on: i18nT("uiOn"), off: i18nT("uiOff") }
  // A held change is offered back (Undo), through this same save.
  const change = async (on: boolean): Promise<boolean> => {
    setMoved(on)
    const held = await save.run(async () => {
      if (isAppOffline()) throw new Error(i18nT("offlineCanTSaveNow"))
      const r = await axiosInstance.put(URL, { hidden: !on }, OWN_ERRORS)
      await res.mutate(r.data, { revalidate: false })
    }, switchOffer(i18nT("showWhenYouReBusy"), on, change, switchWords))
    // Held: the server's answer is in; not held: back as it was, and read again.
    if (!held) {
      setMoved(null)
      void res.mutate()
    }
    return held
  }
  return (
    <SettingsSection id="profile-freebusy" title={i18nT("busyTimes")} description={i18nT("whetherTeammatesSeeWhenYou")}>
      {got ? (
        <SettingsList>
          <SwitchRow
            label={i18nT("showWhenYouReBusy")}
            description={workspace ? i18nT("offKeepsYourBusyTimes") : i18nT("yourWorkspaceKeepsEveryoneS")}
            checked={workspace && shown}
            disabled={!workspace || save.status.state === "saving"}
            onChange={(on) => void change(on)}
            status={save.status}
          />
        </SettingsList>
      ) : res.isError ? (
        <SettingsCardError title={i18nT("couldnTLoadBusyTimesChoice")} onRetry={() => void res.mutate()} />
      ) : (
        <SettingsRowsSkeleton rows={1} />
      )}
    </SettingsSection>
  )
}
