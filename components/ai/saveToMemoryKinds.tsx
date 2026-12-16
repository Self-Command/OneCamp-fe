"use client"

/**
 * Save to memory's side menu in a message's More menu (design v3 chat, C20):
 * one pick makes the message a tracked Decision, Commitment or Open question
 * in the permission-scoped memory layer that powers AskAI, the digest and the
 * team report, linked to its message so it goes when the message does.
 *
 * A chunk of its own: its row draws with More (MessageDesktopHover), and this
 * is fetched as the pointer or the focus reaches that row.
 */

import { useState, type ComponentType } from "react"
import axios from "axios"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { MEMORY_KIND_ICON } from "@/lib/ui/memoryKindIcon"
import { removeHtmlTags } from "@/lib/utils/removeHtmlTags"
import { captureMemory, type MemoryKind } from "@/services/memoryService"
import { saysWriteFailure } from "@/lib/http/writeSaid"
import { useTranslation } from "@/lib/utils/i18n"

type CaptureKind = Exclude<MemoryKind, "glossary">

const KINDS: { kind: CaptureKind; label: string; hint: string; Icon: ComponentType<{ className?: string }> }[] = [
  { kind: "decision", label: "Decision", hint: "A choice the team made", Icon: MEMORY_KIND_ICON.decision },
  { kind: "commitment", label: "Commitment", hint: "Something someone will do", Icon: MEMORY_KIND_ICON.commitment },
  { kind: "question", label: "Open question", hint: "Something still unresolved", Icon: MEMORY_KIND_ICON.question },
]

const KIND_KEYS: Record<CaptureKind, { label: string; hint: string; captured: string }> = {
  decision: { label: "memoryKindDecision", hint: "memoryKindDecisionHint", captured: "memoryCapturedDecision" },
  commitment: { label: "memoryKindCommitment", hint: "memoryKindCommitmentHint", captured: "memoryCapturedCommitment" },
  question: { label: "memoryKindQuestion", hint: "memoryKindQuestionHint", captured: "memoryCapturedQuestion" },
}

const errMessage = (e: unknown, t: (key: string, options?: { defaultValue?: string }) => string): string => {
  if (axios.isAxiosError(e)) return e.response?.data?.msg || e.response?.data?.message || e.message
  if (e instanceof Error) return e.message
  return t("memorySaveFailed", { defaultValue: "Couldn't save to memory" })
}

export interface SaveToMemoryKindsProps {
  /** The message's body, HTML or plain; its words are what memory keeps. */
  messageText?: string
  /** The scope: a channel's, or a group chat's or DM's. */
  channelUUID?: string
  chatGrpID?: string
  /** Where it came from, so deleting the message takes it out of memory too. */
  sourceType: string
  sourceUUID: string
}

export default function SaveToMemoryKinds({ messageText, channelUUID, chatGrpID, sourceType, sourceUUID }: SaveToMemoryKindsProps) {
  const { t: i18nT } = useTranslation()
  const { toast } = useToast()
  const [saving, setSaving] = useState<CaptureKind | null>(null)

  const pick = async (kind: CaptureKind) => {
    setSaving(kind)
    try {
      await captureMemory({
        kind,
        content: removeHtmlTags(messageText).trim(),
        source_type: sourceType,
        source_uuid: sourceUUID,
        ...(channelUUID ? { channel_uuid: channelUUID } : {}),
        ...(chatGrpID ? { chat_grp_id: chatGrpID } : {}),
      })
      toast({
        title: i18nT("savedToMemory"),
        description: i18nT(KIND_KEYS[kind].captured, { defaultValue: `Captured as a ${kind}.` }),
      })
    } catch (e: unknown) {
      const msg = errMessage(e, i18nT)
      saysWriteFailure(e)
      toast({
        title: msg.includes("not enabled") ? i18nT("workspaceMemoryIsOff") : i18nT("couldnTSave"),
        description: msg.includes("not enabled") ? i18nT("anAdminCanEnableIt") : msg,
        variant: "destructive",
      })
    } finally {
      setSaving(null)
    }
  }

  return KINDS.map(({ kind, label, hint, Icon }) => (
    <DropdownMenuItem key={kind} disabled={!!saving} onSelect={() => void pick(kind)} className="h-auto items-start py-1.5">
      <Icon className="mt-0.5 text-ink-3" />
      <span className="min-w-0">
        <span className="block text-ui-sm">{i18nT(KIND_KEYS[kind].label, { defaultValue: label })}</span>
        <span className="block text-meta text-ink-3">{i18nT(KIND_KEYS[kind].hint, { defaultValue: hint })}</span>
      </span>
    </DropdownMenuItem>
  ))
}
