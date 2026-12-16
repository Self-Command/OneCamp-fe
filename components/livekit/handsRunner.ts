// Your hand and feedback reaching the server, and a raised hand lowering
// itself once you've spoken for three seconds (calls CALLS-3a). Loaded the
// first time you use them or your hand is up (useHands), not with the call.

import { ParticipantEvent, type LocalParticipant } from "livekit-client"
import { speakingLowersHand, type CallFeedback } from "@/lib/calls/hands"
import { actInCall } from "@/services/callControlService"
import { publicCall } from "@/services/publicApi"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { showCallFailure } from "./VideoControls"
import { callToast } from "./callSurface"

type Word = (key: string, options?: { defaultValue?: string }) => string
const say = (translate: Word | undefined, key: string, english: string) =>
  translate ? translate(key, { defaultValue: english }) : english

type OwnAction = { action: "raise_hand" | "lower_hand" | "set_feedback"; feedback?: string }

/** Who you are to the server: your session's call, or the call token a guest joined with. */
export type Asker = { sessionId: string } | { callToken: string }

async function send(asker: Asker, a: OwnAction): Promise<void> {
  if ("sessionId" in asker) {
    await actInCall(asker.sessionId, a)
    return
  }
  const res = await publicCall<{ affected: number }>("/guest/calls/act", {
    method: "POST",
    headers: { Authorization: `Bearer ${asker.callToken}` },
    body: JSON.stringify(a),
  })
  if (!res.ok) throw new Error(res.msg)
}

function ask(asker: Asker, a: OwnAction, failure: string, translate?: Word) {
  send(asker, a).catch((e) =>
    showCallFailure({
      title: failure,
      description: apiErrorMessage(e, translate ? translate("tryAgainInAMoment", { defaultValue: "Try again in a moment." }) : "Try again in a moment.", translate),
    }),
  )
}

export function toggleHand(asker: Asker, raised: boolean, translate?: Word) {
  ask(
    asker,
    { action: raised ? "lower_hand" : "raise_hand" },
    raised
      ? say(translate, "callCantLowerHand", "Couldn't lower your hand")
      : say(translate, "callCantRaiseHand", "Couldn't raise your hand"),
    translate,
  )
}

export function setFeedback(asker: Asker, f: CallFeedback | null, translate?: Word) {
  ask(asker, { action: "set_feedback", feedback: f ?? "" }, say(translate, "callCantChangeThat", "Couldn't change that"), translate)
}

/** Lowers your raised hand once you've spoken for three seconds since raising it. Answers its stop. */
export function lowerWhenSpoken(asker: Asker, me: LocalParticipant, raisedAt: number, translate?: Word): () => void {
  let since: number | null = me.isSpeaking ? Date.now() : null
  let timer: ReturnType<typeof setTimeout> | undefined
  const check = () => {
    if (!speakingLowersHand(raisedAt, since, Date.now())) return
    ask(asker, { action: "lower_hand" }, say(translate, "callCantLowerHand", "Couldn't lower your hand"), translate)
    callToast({
      title: say(translate, "callHandLoweredTitle", "Hand lowered"),
      description: say(translate, "callHandLoweredDesc", "You spoke, so your hand came down."),
    })
  }
  const onSpeaking = (speaking: boolean) => {
    clearTimeout(timer)
    since = speaking ? Date.now() : null
    if (speaking) timer = setTimeout(check, 3000)
  }
  if (since !== null) timer = setTimeout(check, 3000)
  me.on(ParticipantEvent.IsSpeakingChanged, onSpeaking)
  return () => {
    clearTimeout(timer)
    me.off(ParticipantEvent.IsSpeakingChanged, onSpeaking)
  }
}
