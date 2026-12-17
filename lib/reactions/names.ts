/** The reactions' names (lib/reactions/set), in a leaf of their own: only a tray or a rise says them, so what a page
 * loads to read a reaction (lib/calls/signals) carries none. */
import type { Reaction } from "@/lib/reactions/set"

/** Each reaction's name: its button's, and what a screen reader hears when someone sends it. */
export const REACTION_NAMES: Record<Reaction, string> = {
  "👍": "Thumbs up",
  "❤️": "Heart",
  "😂": "Laughing",
  "🎉": "Celebrate",
  "👏": "Clapping",
  "😮": "Surprised",
}

const REACTION_KEYS: Record<Reaction, string> = {
  "👍": "reactionThumbsUp",
  "❤️": "reactionHeart",
  "😂": "reactionLaughing",
  "🎉": "reactionCelebrate",
  "👏": "reactionClapping",
  "😮": "reactionSurprised",
}

/** A reaction's name in the reader's language, with the English constant as fallback. */
export function reactionName(
  reaction: Reaction,
  t?: (key: string, options?: { defaultValue?: string }) => string,
): string {
  const english = REACTION_NAMES[reaction]
  return typeof t === "function" ? t(REACTION_KEYS[reaction], { defaultValue: english }) : english
}
