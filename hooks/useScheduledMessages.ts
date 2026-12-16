"use client"

import * as React from "react"
import { useFetch } from "@/hooks/useFetch"
import { usePost } from "@/hooks/usePost"
import { useToast } from "@/hooks/use-toast"
import { appMutate as mutate } from "@/lib/swrMutate"
import { formatSendAt } from "@/lib/messages/schedulePresets"
import { GetEndpointUrl } from "@/services/endPoints"
import { ChatPost } from "@/services/endpoints/chat"
import type { ScheduleKind } from "@/context/ScheduleSendContext"
import { useTranslation } from "@/lib/utils/i18n"

export interface ScheduledMessage {
  id: string
  kind: ScheduleKind
  target: string
  send_at: string
  status: "pending" | "running" | "failed"
  preview: string
  last_error?: string
}

// One list for the whole app (a person has at most 50 queued), cached once and
// filtered per conversation here, so opening a conversation costs no request.
export const scheduledListUrl = GetEndpointUrl.GetScheduledMessages

const refreshAll = () => mutate((key) => typeof key === "string" && key.startsWith(GetEndpointUrl.GetScheduledMessages))

/** One conversation's scheduled messages, and what can be done with them. */
export function useScheduledMessages(target?: string) {
  const { t: i18nT } = useTranslation()
  const list = useFetch<{ data: ScheduledMessage[] }>(scheduledListUrl)
  const items = React.useMemo(
    () => (Array.isArray(list.data?.data) ? list.data.data : []).filter((m) => !target || m.target === target),
    [list.data, target],
  )
  const post = usePost()
  const { toast } = useToast()

  // One toast for what was done, in its own words: the request says only what went wrong (a "Done" under it was a second toast).
  const act = React.useCallback(
    async (endpoint: string, payload: Record<string, unknown>, done: string) => {
      const res = await post.makeRequest<Record<string, unknown>, unknown>({ apiEndpoint: endpoint, payload, showErrorToast: true }).catch(() => undefined)
      refreshAll()
      if (res !== undefined) toast({ title: done })
      return res !== undefined
    },
    [post, toast],
  )

  return {
    items,
    isLoading: list.isLoading,
    cancel: (id: string) => act(ChatPost.CancelScheduledMessage, { id }, i18nT("scheduledMessageDeleted")),
    sendNow: (id: string) => act(ChatPost.SendScheduledMessageNow, { id }, i18nT("sent")),
    reschedule: (id: string, at: Date) =>
      act(ChatPost.UpdateScheduledMessage, { id, send_at: at.toISOString() }, i18nT("rescheduledForAt", { value0: formatSendAt(at) })),
  }
}

/** Posts a composer's message for later; the toast says when it will go. */
export function useScheduleMessage() {
  const { t: i18nT } = useTranslation()
  const post = usePost()
  const { toast } = useToast()
  return React.useCallback(
    async (kind: ScheduleKind, body: Record<string, unknown>, at: Date) => {
      const res = await post
        .makeRequest<{ kind: ScheduleKind; body: Record<string, unknown>; send_at: string }, unknown>({
          apiEndpoint: ChatPost.ScheduleMessage,
          payload: { kind, body, send_at: at.toISOString() },
          showErrorToast: true,
        })
        .catch(() => undefined)
      if (res === undefined) return false
      refreshAll()
      toast({ title: i18nT("scheduledForAt", { value0: formatSendAt(at) }), description: i18nT("findItAboveTheMessageBox") })
      return true
    },
    [post, toast, i18nT],
  )
}
