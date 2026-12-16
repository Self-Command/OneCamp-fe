"use client"
import { useTranslation } from "@/lib/utils/i18n";

// How a call ended, said the one way on every page (calls audit): left, with
// how long and the way back in; removed, with why and no Rejoin (CALL-BUG-11);
// never connected, with why and Try again (CALL-BUG-23). A guest's page draws
// it on its own public frame, in "meeting" words.

import { CallLeft, CallRemoved } from "./CallStage"
import type { CallLifecycle } from "./useCallLifecycle"
import { connectFailureText } from "./callErrors"
import { removedText } from "./callState"
import { GuestCentered } from "@/components/guest/guestUi"
import { Tile } from "@/components/ui/graphics/Tile"
import { Button } from "@/components/ui/button"
import { UserMinus, Video, WifiOff } from "@/lib/icons"

export function CallEndScreen({
  call,
  guest = false,
  noun = "call",
  onBack,
  backLabel,
  embedded,
}: {
  call: Pick<CallLifecycle, "phase" | "end" | "minutes" | "retry" | "reset">
  guest?: boolean
  /** "call" or "meeting", in the titles. */
  noun?: "call" | "meeting"
  onBack?: () => void
  backLabel?: string
  embedded?: boolean
}) {
    const { t: i18nT } = useTranslation();
  
  const { phase, end } = call
  if (phase === "failed") {
    const title = i18nT("callCouldntConnectTo", {
      defaultValue: `Couldn't connect to the ${noun}`,
      value0: i18nT(noun === "meeting" ? "callNounMeeting" : "callNounCall", { defaultValue: noun }),
    })
    const detail = connectFailureText(end?.failed ?? "network", i18nT)
    if (guest) {
      return (
        <GuestCentered>
          <Tile hue="sun" size="lg"><WifiOff /></Tile>
          <h1 className="text-base font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground" role="status">{detail}</p>
          <Button onClick={call.reset}>{i18nT("tryAgain")}</Button>
        </GuestCentered>
      )
    }
    return <CallRemoved kind="failed" title={title} detail={detail} primary={{ label: i18nT("tryAgain"), onClick: call.retry }} onBack={onBack} backLabel={backLabel} embedded={embedded} />
  }
  if (phase === "removed") {
    const { title, detail } = removedText(end?.removed ?? null, guest, i18nT)
    // Put out only because it couldn't be checked just then: the one removal
    // they can come straight back from.
    const again = end?.removed?.reason === "unconfirmed"
    if (guest) {
      return (
        <GuestCentered>
          <Tile hue="berry" size="lg"><UserMinus /></Tile>
          <h1 className="text-base font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground" role="status">{again ? detail : i18nT("youCanCloseThisTab", { value0: (detail) })}</p>
          {again ? <Button onClick={call.reset}>{i18nT("joinAgain")}</Button> : null}
        </GuestCentered>
      )
    }
    return (
      <CallRemoved
        title={title}
        detail={detail}
        primary={again ? { label: i18nT("joinAgain"), onClick: call.reset } : undefined}
        onBack={onBack}
        backLabel={backLabel}
        embedded={embedded}
      />
    )
  }
  if (phase === "left") {
    // Any disconnect after connecting lands here, a dropped connection
    // included, and the way back in is one press.
    if (guest) {
      return (
        <GuestCentered>
          <Tile hue="sky" size="lg"><Video /></Tile>
          <h1 className="text-base font-semibold text-foreground">{i18nT(noun === "meeting" ? "youLeftTheMeeting" : "youLeftTheCall")}</h1>
          <p className="text-sm text-muted-foreground">{i18nT("ifYouDroppedOutBy")}</p>
          <Button onClick={call.reset}>{i18nT("joinAgain")}</Button>
        </GuestCentered>
      )
    }
    return <CallLeft minutes={call.minutes} onRejoin={call.reset} onBack={onBack} backLabel={backLabel} embedded={embedded} />
  }
  return null
}
