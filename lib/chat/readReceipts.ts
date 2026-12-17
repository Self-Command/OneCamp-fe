import { appMutate } from "@/lib/swrMutate"
// Read receipts in DMs and group chats: who has seen the conversation, up to
// when (GET /dm/seen/{user} and /groupChat/seen/{grp}). The server decides
// whether they show at all (the workspace, the person, the size) and says so
// in `on`; this file turns them into the line under your latest message.

import type { ChatTarget } from "@/lib/chat/conversation"
import { nameList } from "@/lib/utils/format/nameList"
import { GetEndpointUrl } from "@/services/endPoints"
import { format } from "date-fns"
import { clockTime } from "@/lib/utils/date/clock"

type SeenWord = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number },
) => string

const WEEKDAY_SHORT_KEYS = [
  "dateWeekdaySunShort",
  "dateWeekdayMonShort",
  "dateWeekdayTueShort",
  "dateWeekdayWedShort",
  "dateWeekdayThuShort",
  "dateWeekdayFriShort",
  "dateWeekdaySatShort",
]

export interface SeenBy {
  user_uuid: string
  /** The conversation is seen up to this moment. */
  seen_at: string
}

export interface Receipts {
  on: boolean
  seen: SeenBy[]
}

/** Where a conversation's receipts are read and marked (GET and POST share it). */
export function receiptsKey(t: ChatTarget): string {
  return t.kind === "dm" ? `${GetEndpointUrl.DmSeen}/${t.otherUUID}` : `${GetEndpointUrl.GroupChatSeen}/${t.grpId}`
}

/**
 * The key a live receipt updates. A DM's grouping id is two people's ids with
 * a space between; in a DM, whoever saw it is the other person.
 */
export function receiptsKeyForEvent(grpId: string, userUUID: string): string {
  return grpId.includes(" ") ? receiptsKey({ kind: "dm", otherUUID: userUUID }) : receiptsKey({ kind: "group", grpId })
}

/** Receipts with one person's mark moved up to at; a mark never moves back. */
export function withSeen(r: Receipts, userUUID: string, at: string): Receipts {
  const was = r.seen.find((s) => s.user_uuid === userUUID)
  if (was && Date.parse(was.seen_at) >= Date.parse(at)) return r
  return { ...r, seen: [...r.seen.filter((s) => s.user_uuid !== userUUID), { user_uuid: userUUID, seen_at: at }] }
}

// "Fri 3:10 PM", in the app's one format.
const time = (iso: string, t?: SeenWord) => {
  const d = new Date(iso)
  const fallback = format(d, "EEE")
  const weekday = t ? t(WEEKDAY_SHORT_KEYS[d.getDay()], { defaultValue: fallback }) : fallback
  return `${weekday} ${clockTime(d)}`
}

/**
 * The line under your latest message, or null when there's none to show:
 * receipts are off, the latest message isn't yours, or nobody has seen it.
 * In a DM it's "Seen"; in a group, who ("Seen by Maya and Jonas"), or
 * "Seen by everyone" once all the others have. The title says when.
 */
export function seenLine(
  r: Receipts | undefined,
  latest: { mine: boolean; createdAt: string } | undefined,
  opts: { dm: boolean; others: number; nameOf: (uuid: string) => string },
  t?: SeenWord,
): { text: string; title: string } | null {
  if (!r?.on || !latest?.mine) return null
  const sent = Date.parse(latest.createdAt)
  const who = r.seen
    .filter((s) => Date.parse(s.seen_at) > sent)
    .sort((a, b) => Date.parse(a.seen_at) - Date.parse(b.seen_at))
  if (who.length === 0) return null
  const title = who.map((s) => `${opts.nameOf(s.user_uuid)} · ${time(s.seen_at, t)}`).join("\n")
  if (opts.dm) {
    const at = time(who[0].seen_at, t)
    return {
      text: t ? t("seenLabel", { defaultValue: "Seen" }) : "Seen",
      title: t ? t("seenAtTime", { defaultValue: `Seen ${at}`, value0: at }) : `Seen ${at}`,
    }
  }
  if (opts.others > 1 && who.length >= opts.others) {
    return {
      text: t ? t("seenByEveryone", { defaultValue: "Seen by everyone" }) : "Seen by everyone",
      title,
    }
  }
  const names = nameList(who.map((s) => opts.nameOf(s.user_uuid)), 2, 0, t)
  return {
    text: t ? t("seenByNames", { defaultValue: `Seen by ${names}`, value0: names }) : `Seen by ${names}`,
    title,
  }
}

/**
 * Folds a live receipt (MESSAGE_CHAT_SEEN) into the open conversation's
 * receipts. Here, not with the hooks, as the realtime handler every page loads
 * calls it.
 */
export function applySeenEvent(key: string, userUUID: string, at: string) {
  void appMutate(
    key,
    (current: { data?: Receipts } | undefined) => (current?.data ? { ...current, data: withSeen(current.data, userUUID, at) } : current),
    { revalidate: false },
  )
}
