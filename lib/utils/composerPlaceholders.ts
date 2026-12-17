/**
 * The placeholders of the composers every edition has: a direct message, a
 * group and a thread. The channel's, which can offer the channel's agent, is
 * channelComposerPlaceholder in composerPlaceholder.ts, which only the AI
 * edition carries; nothing here may import it.
 */

/**
 * A direct message's placeholder names who it goes to: "Message Maya Chen".
 * Until the name is known it says "Message…".
 */
type ComposerTranslator = (
  key: string,
  options?: { defaultValue?: string; value0?: string },
) => string

export function dmComposerPlaceholder(name: string | null | undefined, t?: ComposerTranslator): string {
  const n = name?.trim()
  if (!n) return t ? t("messageEllipsis", { defaultValue: "Message…" }) : "Message…"
  return t
    ? t("messageNamed", { defaultValue: `Message ${n}`, value0: n })
    : `Message ${n}`
}

/** A group's members are already in its header; the placeholder says where it goes. */
export const GROUP_COMPOSER_PLACEHOLDER = "Message the group"

/** The group composer placeholder, through the official translator when one is given. */
export function groupComposerPlaceholder(t?: ComposerTranslator): string {
  return t
    ? t("groupComposerPlaceholder", { defaultValue: GROUP_COMPOSER_PLACEHOLDER })
    : GROUP_COMPOSER_PLACEHOLDER
}

/** Every thread's reply box, on desktop and the phone. */
export const THREAD_COMPOSER_PLACEHOLDER = "Reply…"

/** The thread composer placeholder, through the official translator when one is given. */
export function threadComposerPlaceholder(t?: ComposerTranslator): string {
  return t
    ? t("threadComposerPlaceholder", { defaultValue: THREAD_COMPOSER_PLACEHOLDER })
    : THREAD_COMPOSER_PLACEHOLDER
}
