// The words for what happened to an invitation's email, one source for every
// place that says it: both invite dialogs, the invitations card, the first-run
// invite round and the share dialogs' invite row. Pure, with no UI, so a lazy
// share dialog takes only these words.

import type { InvitationAnswer } from "@/services/invitationService"

type InviteWords = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

const say = (t: InviteWords | undefined, key: string, english: string, value0?: string) =>
  t ? t(key, { defaultValue: english, ...(value0 === undefined ? {} : { value0 }) }) : english

/**
 * "Couldn't email it", and why when the server said: email_error is a phrase
 * that follows those words. A server from before it existed sends none. Pure.
 */
export function couldntEmail(answer: InvitationAnswer, t?: InviteWords): string {
  const reason = (answer.email_error || "").trim().replace(/\.+$/, "")
  return reason
    ? say(t, "couldnTEmailItReason", `Couldn't email it: ${reason}`, reason)
    : say(t, "couldnTEmailIt", "Couldn't email it")
}

/** What to say about an invitation the server made. Pure. */
export function describeInvitation(answer: InvitationAnswer, email: string, t?: InviteWords): { sent: boolean; title: string; message: string } {
  if (answer.email_sent) {
    return {
      sent: true,
      title: say(t, "emailSent", "Email sent"),
      message: say(t, "emailSentTo", `Email sent to ${email}. The link below is the same one, in case it doesn't arrive.`, email),
    }
  }
  const why = couldntEmail(answer, t)
  return {
    sent: false,
    title: say(t, "invitationCreated", "Invitation created"),
    message: say(t, "invitationCreatedCopy", `${why}. Copy the link instead.`, why),
  }
}
