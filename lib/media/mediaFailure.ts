// Why a microphone, camera or screen capture didn't start, in words a person
// can act on: one mapper for the browser's refusals (calls audit). The call's
// dock, its green room and its connect path read it; LiveKit's own refusal
// (a token without the source) stays in components/livekit/callErrors.
// Pure.

export type MediaDevice = "microphone" | "camera" | "screen"

export interface MediaFailure {
  title: string
  description: string
}

type Word = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string
const say = (translate: Word | undefined, key: string, english: string, value0?: string | number) =>
  translate ? translate(key, { defaultValue: english, value0 }) : english

const NAMES: Record<MediaDevice, string> = { microphone: "microphone", camera: "camera", screen: "screen" }
const NAMES_KEY: Record<MediaDevice, string> = { microphone: "callMic", camera: "cameraLabel", screen: "mediaDeviceScreen" }

/** The reason Share screen is unavailable, said on the control and in its toast. */
export const SCREEN_UNAVAILABLE = "Screen sharing isn't available in this browser"

function errorName(error: unknown): string {
  return error && typeof error === "object" && "name" in error ? String((error as { name?: unknown }).name ?? "") : ""
}

function errorMessage(error: unknown): string {
  return error && typeof error === "object" && "message" in error ? String((error as { message?: unknown }).message ?? "") : ""
}

/** Why a microphone or camera didn't start: refused, not there, in use by something else, or another reason. */
type MediaFailureKind = "denied" | "missing" | "busy" | "other"

/** What kind of refusal a microphone's or camera's error is, by the browser's name for it. Pure. */
export function mediaFailureKind(error: unknown): MediaFailureKind {
  switch (errorName(error)) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "denied"
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "missing"
    case "NotReadableError":
    case "TrackStartError":
      return "busy"
  }
  return "other"
}

interface MediaFailureOptions {
  /** A menu beside the button picks the device (a call's dock), so the words point to it. True by default. */
  deviceMenu?: boolean
  /** The official translator, when the caller has one. */
  t?: Word
}

/**
 * What to tell someone whose microphone, camera or screen didn't start, or
 * null when there is nothing to say: closing the browser's screen picker is a
 * choice, not a failure. Pure.
 */
export function mediaFailure(device: MediaDevice, error: unknown, { deviceMenu = true, t: translate }: MediaFailureOptions = {}): MediaFailure | null {
  const name = errorName(error)
  const message = errorMessage(error)
  const thing = NAMES[device]
  const shownThing = say(translate, NAMES_KEY[device], thing)

  if (device === "screen") {
    if (name === "DeviceUnsupportedError" || name === "NotSupportedError" || name === "NotFoundError") {
      return {
        title: say(translate, "mediaScreenUnavailable", SCREEN_UNAVAILABLE),
        description: say(translate, "mediaShareFromComputer", "Share from a computer instead."),
      }
    }
    // The Linux desktop app, with no screencast portal (an X11 session): measured by the desktop fixer.
    if (name === "OverconstrainedError") {
      return {
        title: say(translate, "mediaScreenUnavailableComputer", "Screen sharing isn't available on this computer"),
        description: say(translate, "mediaShareFromBrowser", "Share from a browser instead."),
      }
    }
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      // Chrome says "by system" when the computer, not the person, said no.
      if (/system/i.test(message)) {
        return {
          title: say(translate, "mediaComputerBlockedScreen", "Your computer blocked screen sharing"),
          description: say(translate, "mediaAllowScreenRecording", "Allow screen recording for your browser in your computer's privacy settings, then try again."),
        }
      }
      return null
    }
    if (name === "AbortError") return null
    return {
      title: say(translate, "mediaCouldntShareScreen", "Couldn't share your screen"),
      description: say(translate, "mediaTryAgainOrPickWindow", "Try again, or pick a different window."),
    }
  }

  switch (mediaFailureKind(error)) {
    case "denied":
      return {
        title: say(translate, "mediaBrowserBlockedDevice", `Your browser blocked the ${thing}`, shownThing),
        description: say(translate, "mediaAllowDeviceForSite", `Allow the ${thing} for this site from the icon at the left of the address bar, then try again.`, shownThing),
      }
    case "missing":
      return {
        title: say(translate, "mediaNoDeviceFound", `No ${thing} was found`, shownThing),
        description: deviceMenu
          ? say(translate, "mediaConnectOrChoose", `Connect a ${thing}, or choose another in the menu beside the button.`, shownThing)
          : say(translate, "mediaConnectThenRetry", `Connect a ${thing}, then try again.`, shownThing),
      }
    case "busy":
      return {
        title: say(translate, "mediaDeviceInUse", `Your ${thing} is in use`, shownThing),
        description: say(translate, "mediaDeviceInUseDetail", "Another app may be using it. Close that app, then try again."),
      }
  }
  return {
    title: say(translate, "mediaCouldntTurnOnDevice", `Couldn't turn on your ${thing}`, shownThing),
    description: deviceMenu
      ? say(translate, "mediaTryAgainOrChooseDevice", "Try again, or choose another device.")
      : say(translate, "tryAgainInAMoment", "Try again in a moment."),
  }
}
