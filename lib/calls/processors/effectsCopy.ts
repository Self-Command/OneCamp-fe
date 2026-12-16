// The words for the effects' choices (effects.ts), for the picker and its
// notices: loaded with the picker, none of a call's first load.

import type { BackdropId, Background, NoiseLevel, TouchUp } from "./effects"

type Word = (key: string, options?: { defaultValue?: string }) => string
const say = (translate: Word | undefined, key: string, english: string) =>
  translate ? translate(key, { defaultValue: english }) : english

export const BACKDROPS: readonly { id: BackdropId; name: string; nameKey: string }[] = [
  { id: "moss", name: "Meadow", nameKey: "effectBackdropMeadow" },
  { id: "sun", name: "Sunrise", nameKey: "effectBackdropSunrise" },
  { id: "lake", name: "Lagoon", nameKey: "effectBackdropLagoon" },
  { id: "sky", name: "Open sky", nameKey: "effectBackdropOpenSky" },
  { id: "dusk", name: "Dusk", nameKey: "effectBackdropDusk" },
  { id: "berry", name: "Berry", nameKey: "effectBackdropBerry" },
]

export const NOISE_LEVELS: readonly { level: NoiseLevel; name: string; nameKey: string; detail: string; detailKey: string }[] = [
  { level: "standard", name: "Standard", nameKey: "effectNoiseStandard", detail: "Your browser's own noise reduction", detailKey: "effectNoiseStandardDetail" },
  { level: "strong", name: "Strong", nameKey: "effectNoiseStrong", detail: "Removes typing, traffic and fans, on this device", detailKey: "effectNoiseStrongDetail" },
  { level: "off", name: "Off", nameKey: "effectNoiseOff", detail: "Your sound as it is, for music", detailKey: "effectNoiseOffDetail" },
]

export const TOUCH_UPS: readonly { level: TouchUp; name: string; nameKey: string }[] = [
  { level: "off", name: "Off", nameKey: "effectNoiseOff" },
  { level: "subtle", name: "Subtle", nameKey: "effectTouchSubtle" },
  { level: "smooth", name: "Smooth", nameKey: "effectTouchSmooth" },
]

/** The words for a background, for a menu or a notice. Pure. */
export function backgroundName(b: Background, translate?: Word): string {
  switch (b.kind) {
    case "none":
      return say(translate, "effectNoEffect", "No effect")
    case "blur":
      return b.strength === "light"
        ? say(translate, "effectLightBlur", "Light blur")
        : say(translate, "effectStrongBlur", "Strong blur")
    case "backdrop":
      {
        const backdrop = BACKDROPS.find((d) => d.id === b.id)
        return backdrop ? say(translate, backdrop.nameKey, backdrop.name) : say(translate, "effectBackdrop", "Backdrop")
      }
    case "picture":
      return say(translate, "effectYourPicture", "Your picture")
    case "scene":
      return say(translate, "effectYourScene", "Your scene")
  }
}

/** Studio sound's switch: its name and its line. */
export const STUDIO_SOUND = { name: "Studio sound", detail: "Fuller voice from Bluetooth headsets, on this device" } as const
export const STUDIO_SOUND_KEYS = { name: "effectStudioSoundName", detail: "effectStudioSoundDetail" } as const
/** Said under it while it is rebuilding this microphone's highs (the microphone is narrowband). */
export const STUDIO_ACTING = "Filling out your headset's voice now"
export const STUDIO_ACTING_KEY = "effectStudioActing"
