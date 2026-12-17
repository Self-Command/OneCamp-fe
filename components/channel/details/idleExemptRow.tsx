"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useState } from "react"
import axiosInstance, { OWN_ERRORS } from "@/lib/axiosInstance"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/hooks/use-toast"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { DetailsRow as Row } from "@/components/channel/details/detailsParts"
import { idleExemptPath } from "@/components/admin/idleChannels"

/**
 * The channel info's flag for this row, read and set here: the shared
 * ChannelInfo type (types/channel.ts) leaves it out, since every byte of
 * that file counts on every route's first load (app/firstLoad.test.ts).
 */
type KeptActive = { ch_idle_exempt?: boolean }

/** Whether the channel in info is kept out of the rule for quiet channels. */
export const isKeptActive = (info: object): boolean => (info as KeptActive).ch_idle_exempt === true

/** info as the server now has it, kept (exempt) or back under the rule. */
export const keptActive = <T extends object>(info: T, exempt: boolean): T => ({ ...info, ch_idle_exempt: exempt })

/**
 * "Keep active" (slack-02 B2): a workspace admin keeps the channel out of the
 * workspace's rule for quiet channels, which archives a channel nobody has
 * written in for its days (Admin > General > Quiet channels). Shown only to
 * workspace admins, whom the server alone lets change it. onSaved tells the
 * sheet the channel's new state, so its cached info says so.
 */
export function IdleExemptRow({ channelId, name, exempt, onSaved }: {
  channelId: string
  name: string
  exempt: boolean
  onSaved: (exempt: boolean) => void | Promise<unknown>
}) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)

  const save = async (next: boolean) => {
    setSaving(true)
    try {
      await axiosInstance.post(idleExemptPath(channelId), { exempt: next }, OWN_ERRORS)
      await onSaved(next)
      toast({
        title: next
          ? i18nT("channelKeptActive", { value0: name })
          : i18nT("channelFollowsWorkspaceRule", { value0: name }),
      })
    } catch (e) {
      toast({ title: i18nT("theSettingWasnTSaved"), description: apiErrorMessage(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Row
      label={i18nT("keepActive")}
      controlId="details-keep-active"
      description={exempt
        ? i18nT("neverArchivedForBeingQuiet2")
        : i18nT("archivedWhenNobodyWritesIn")}
    >
      <Switch id="details-keep-active" checked={exempt} disabled={saving} onCheckedChange={(v) => void save(v)} />
    </Row>
  )
}
