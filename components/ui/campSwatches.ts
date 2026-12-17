import type { CampHue } from "@/lib/campHue"

/**
 * The six camp hues as named swatches, in the order every colour picker
 * draws them (STEP5_PLAN §3 C): an event's or a calendar's colour, a
 * folder's, a selection's. A colour is one of these or none; there is no
 * free colour (DESIGN_V3 §3.5, docs D-31).
 */
export const CAMP_SWATCHES: ReadonlyArray<{ hue: CampHue; name: string }> = [
  { hue: "moss", name: "Moss" },
  { hue: "sun", name: "Sun" },
  { hue: "lake", name: "Lake" },
  { hue: "sky", name: "Sky" },
  { hue: "dusk", name: "Dusk" },
  { hue: "berry", name: "Berry" },
]

type SwatchWord = (key: string, options?: { defaultValue?: string }) => string

const SWATCH_KEYS: Record<CampHue, string> = {
  moss: "colourMoss",
  sun: "colourSun",
  lake: "colourLake",
  sky: "colourSky",
  dusk: "colourDusk",
  berry: "colourBerry",
}

/** A hue's name, or "No colour". */
export const swatchName = (hue: CampHue | null | undefined, t?: SwatchWord) => {
  const swatch = CAMP_SWATCHES.find((s) => s.hue === hue)
  if (!swatch) return t ? t("noColour", { defaultValue: "No colour" }) : "No colour"
  return t ? t(SWATCH_KEYS[swatch.hue], { defaultValue: swatch.name }) : swatch.name
}

export const localizedCampSwatches = (t?: SwatchWord): ReadonlyArray<{ hue: CampHue; name: string }> =>
  t ? CAMP_SWATCHES.map((s) => ({ ...s, name: t(SWATCH_KEYS[s.hue], { defaultValue: s.name }) })) : CAMP_SWATCHES

export const localizedHueChoices = (t?: SwatchWord): ReadonlyArray<{ hue: CampHue | null; name: string }> =>
  [{ hue: null, name: swatchName(null, t) }, ...localizedCampSwatches(t)]

/** A colour that may be cleared: none, then the six (docs F1: a folder's, a selection's). */
export const HUE_CHOICES: ReadonlyArray<{ hue: CampHue | null; name: string }> = [{ hue: null, name: "No colour" }, ...CAMP_SWATCHES]
