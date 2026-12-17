import type { Share, ShareChoice } from "@/lib/conversation/conversationApi"

/** One row of "Share earlier messages?", in the sheet's words. */
export interface ShareOption {
  share: Share
  label: string
  /** What it shares, counted; "" while the counts load. */
  description: string
  /** Nothing to share for it. */
  empty: boolean
}

type ShareOptionsTranslator = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number },
) => string

const LABEL: Record<Share, { key: string; fallback: string }> = {
  none: { key: "shareNoStartFresh", fallback: "No, start fresh" },
  day: { key: "shareTheLastDay", fallback: "The last day" },
  week: { key: "shareLastSevenDays", fallback: "The last 7 days" },
  all: { key: "shareEverything", fallback: "Everything" },
}

const say = (
  t: ShareOptionsTranslator | undefined,
  key: string,
  fallback: string,
  options: { value0?: string | number; value1?: string | number } = {},
) => (t ? t(key, { defaultValue: fallback, ...options }) : fallback)

const count = (
  n: number,
  oneKey: string,
  oneFallback: string,
  manyKey: string,
  manyFallback: string,
  t?: ShareOptionsTranslator,
) =>
  say(
    t,
    n === 1 ? oneKey : manyKey,
    n === 1 ? oneFallback : manyFallback,
    { value0: n.toLocaleString("en-GB") },
  )

/** "12 messages and 3 replies", "1 message", "4 replies". Pure. */
function counted(messages: number, replies: number, t?: ShareOptionsTranslator): string {
  const parts = [
    messages > 0 ? count(messages, "shareOneMessage", "{{value0}} message", "shareManyMessages", "{{value0}} messages", t) : "",
    replies > 0 ? count(replies, "t1Reply", "1 reply", "replies", "{{value0}} replies", t) : "",
  ].filter(Boolean)
  if (parts.length === 2) {
    return say(t, "listAnd", "{{value0}} and {{value1}}", { value0: parts[0], value1: parts[1] })
  }
  return parts[0] ?? ""
}

/**
 * The choices of "Share earlier messages?" (chat A9, D-S1): starting fresh
 * first, as it is the default, then the last day, the last 7 days and
 * everything, each with what it would share. Everything over the cap says it
 * shares the newest that fit ("the last 5,000 of 6,240"). A choice with
 * nothing in it says so, and can't be picked. Pure.
 */
export function shareOptions(choices: ShareChoice[] | undefined, t?: ShareOptionsTranslator): ShareOption[] {
  const of = (share: Share) => choices?.find((c) => c.share === share)
  return (["none", "day", "week", "all"] as Share[]).map((share) => {
    const label = say(t, LABEL[share].key, LABEL[share].fallback)
    if (share === "none") {
      return {
        share,
        label,
        description: say(
          t,
          "shareNoneDetail",
          "They see what's said from now on. Earlier messages stay here.",
        ),
        empty: false,
      }
    }
    const c = of(share)
    if (!c) return { share, label, description: "", empty: false }
    const total = c.messages + c.replies
    if (total === 0) {
      return {
        share,
        label,
        description: share === "all"
          ? say(t, "shareNothingYet", "Nothing to share yet")
          : say(t, "shareNothingInTime", "Nothing in that time"),
        empty: true,
      }
    }
    const description = c.capped
      ? say(
          t,
          "shareCapped",
          "The last {{value0}} of {{value1}} messages and replies",
          { value0: c.shared.toLocaleString("en-GB"), value1: total.toLocaleString("en-GB") },
        )
      : counted(c.messages, c.replies, t)
    return { share, label, description, empty: false }
  })
}
