"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import type { useConfirm } from "@/hooks/useConfirm"
import { InviteLinkRow, InvitePanel } from "./invite"
import { callToast } from "./callSurface"

/**
 * Invite (CALL-BUG-17): the guest link again, a new one, or the old one turned
 * off, which also takes out everyone still on it. A personal room's is its
 * address, which has no end and is changed in the room's settings, never
 * here. On a phone it is the link glyph alone, beside the call's other pills.
 */
export function InviteControl({
  link,
  room,
  onNewLink,
  confirm,
}: {
  link: string
  room?: boolean
  onNewLink: (revokePrevious: boolean) => Promise<void>
  confirm: ReturnType<typeof useConfirm>
}) {
    const { t: i18nT } = useTranslation();
  
  const [busy, setBusy] = useState(false)
  const fresh = async () => {
    setBusy(true)
    try {
      await onNewLink(false)
    } catch (e) {
      callToast({ title: i18nT("couldnTMakeANew"), description: (e as Error).message, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }
  const turnOffOld = () =>
    confirm({
      title: i18nT("turnOffTheOldLink"),
      description: i18nT("itStopsWorkingAndAnyone"),
      confirmText: i18nT("turnOffTheOldLink2"),
      destructive: true,
      onConfirm: () => onNewLink(true),
    })
  return (
    <InvitePanel
      label={i18nT("inviteAGuest")}
      title={i18nT("inviteAGuest")}
      description={room ? i18nT("anyoneWithYourRoomS") : i18nT("anyoneWithTheLinkCan2")}
      body={
        link ? (
          <InviteLinkRow link={link} label={room ? i18nT("yourRoomSAddress") : i18nT("guestLink")} />
        ) : (
          <p className="mt-2.5 text-ink-2">{i18nT("theLinkWasShownIn")}</p>
        )
      }
      actions={
        room ? (
          <Button size="sm" variant="ghost" asChild>
            <Link href="/app/meet/room" target="_blank" rel="noopener noreferrer">
              {i18nT("roomSettings")}</Link>
          </Button>
        ) : (
          <>
            <Button size="sm" variant={link ? "ghost" : "default"} onClick={() => void fresh()} busy={busy}>
              {i18nT("getANewLink")}</Button>
            <Button size="sm" variant="ghost" className="text-danger-ink" onClick={turnOffOld}>
              {i18nT("turnOffTheOldLink2")}</Button>
          </>
        )
      }
    />
  )
}
