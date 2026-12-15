"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Invite, in a conversation's call (calls HU13): a link that opens this call
// alone, while it lasts. Someone outside the workspace asks to come in;
// someone in it comes in as themselves, and never sees the conversation.
// Made on asking, as each is a way in; loaded only once the call is on and
// its reader may let people in (CallView).

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { guestMeetingLink } from "@/services/guestService"
import { inviteToCall } from "@/services/callInviteService"
import type { CallRef } from "@/services/callService"
import { InviteLinkRow, InvitePanel } from "./invite"

export function ConversationInvite({ callRef }: { callRef: CallRef }) {
    const { t: i18nT } = useTranslation();
  
  const [link, setLink] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const make = async () => {
    setBusy(true)
    setError("")
    try {
      setLink(guestMeetingLink((await inviteToCall(callRef)).guest_token))
    } catch (e) {
      setError(apiErrorMessage(e, i18nT("couldnTMakeAnInvite")))
    } finally {
      setBusy(false)
    }
  }
  return (
    <InvitePanel
      label={i18nT("invitePeople")}
      title={i18nT("inviteToThisCall")}
      description={i18nT("anyoneWithTheLinkCan")}
      body={
        <>
          {link ? <InviteLinkRow link={link} label={i18nT("inviteLink")} /> : null}
          {error ? (
            <p role="alert" className="mt-2 text-meta text-danger-ink text-pretty">
              {error}
            </p>
          ) : null}
        </>
      }
      actions={
        link ? undefined : (
          <Button size="sm" onClick={() => void make()} busy={busy}>
            {i18nT("makeAnInviteLink")}</Button>
        )
      }
    />
  )
}
