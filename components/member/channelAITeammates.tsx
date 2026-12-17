"use client"
import { useTranslation } from "@/lib/utils/i18n";

// In-channel "AI teammates" management. Lists the workspace's mention-trigger
// AI agents and lets a channel admin/member toggle whether each one responds to
// @mentions in THIS channel (the Slack/Claude-Tag "add the AI to a channel"
// model). Toggling edits the agent's channel scope on the backend, so it stays
// in sync with the Agent Builder's channel picker.

import * as React from "react"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { Switch } from "@/components/ui/switch"
import { PrincipalTag } from "@/components/ui/principalTag"
import { Loader2 } from "@/lib/icons"
import { AgentAvatar } from "@/components/ui/graphics/PrincipalAvatar"
import { DetailsSection } from "@/components/channel/details/detailsParts"
import { toast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import {
  getChannelAITeammates,
  setChannelAITeammate,
  type ChannelAgentOption,
} from "@/services/agentService"

interface ChannelAITeammatesProps {
  channelId: string
}

export default function ChannelAITeammates({ channelId }: ChannelAITeammatesProps) {
    const { t: i18nT } = useTranslation();
  
  const [options, setOptions] = React.useState<ChannelAgentOption[]>([])
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState<Record<string, boolean>>({})
  const confirm = useConfirm()

  React.useEffect(() => {
    if (!channelId) return
    let cancelled = false
    setLoading(true)
    getChannelAITeammates(channelId)
      .then((opts) => {
        if (!cancelled) setOptions(opts)
      })
      .catch(() => {
        /* keep empty on error */
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [channelId])

  const save = async (opt: ChannelAgentOption, next: boolean) => {
    if (busy[opt.id]) return
    setBusy((b) => ({ ...b, [opt.id]: true }))
    // Optimistic.
    setOptions((prev) => prev.map((o) => (o.id === opt.id ? { ...o, in_channel: next, global: false } : o)))
    try {
      await setChannelAITeammate(channelId, opt.id, next)
      toast({
        title: next ? i18nT("added3", { value0: (opt.name) }) : i18nT("removed2", { value0: (opt.name) }),
        description: next
          ? opt.global
            ? i18nT("itNowRepliesToMentions")
            : i18nT("itNowRepliesToMentions2")
          : i18nT("itNoLongerRepliesIn"),
      })
    } catch (e) {
      // Revert on failure: the whole row as it was, its reach everywhere too.
      setOptions((prev) => prev.map((o) => (o.id === opt.id ? opt : o)))
      toast({
        title: next ? i18nT("couldnTAddToThis", { value0: (opt.name) }) : i18nT("couldnTTakeOutOf", { value0: (opt.name) }),
        description: apiErrorMessage(e, i18nT("tryAgainInAMoment")),
        variant: "destructive",
      })
    } finally {
      setBusy((b) => ({ ...b, [opt.id]: false }))
    }
  }

  // An agent that replies everywhere already answers here, and adding it to a
  // channel narrows it to the channels it's added to (agentService). So its
  // switch asks first, for everyone in every other channel; Cancel leaves it
  // replying everywhere (UX review A12).
  const handleToggle = (opt: ChannelAgentOption, next: boolean) => {
    if (!(opt.global && next)) return void save(opt, next)
    confirm({
      title: i18nT("replyOnlyInThisChannel"),
      description: i18nT("repliesToMentionsInEvery", { value0: (opt.name) }),
      confirmText: i18nT("thisChannelOnly"),
      cancelText: i18nT("keepItEverywhere"),
      onConfirm: () => save(opt, next),
    })
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-1 py-2 text-meta text-ink-3">
        <Loader2 className="size-3.5 animate-spin" /> {i18nT("loadingAITeammates")}
      </div>
    )
  }

  if (options.length === 0) return null

  // A section of the channel's Details (design v3 chat, C51): "AI teammates"
  // as a sentence-case title over a card of 56px rows, each the agent's
  // square, its name and tag, what it does here, and its switch.
  return (
    <DetailsSection title={i18nT("aiTeammatesCount", { value0: options.length })}>
      {options.map((opt) => (
        <div key={opt.id} data-ai-teammate="" className="flex min-h-14 items-center gap-3 px-3 py-2.5">
          <span className="size-8 shrink-0"><AgentAvatar /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-ui font-medium text-ink">{opt.name}</span>
              <PrincipalTag kind="ai" />
            </div>
            <p className="truncate text-meta text-ink-3">
              {opt.in_channel
                ? i18nT("repliesToMentionsHere")
                : opt.global
                  ? i18nT("currentlyRepliesEverywhereItS")
                  : i18nT("notInThisChannel")}
            </p>
          </div>
          <Switch
            checked={opt.in_channel}
            disabled={!!busy[opt.id]}
            onCheckedChange={(v) => handleToggle(opt, v)}
            aria-label={opt.in_channel ? i18nT("removeFromChannel2", { value0: (opt.name) }) : i18nT("addToChannel", { value0: (opt.name) })}
          />
        </div>
      ))}
    </DetailsSection>
  )
}
