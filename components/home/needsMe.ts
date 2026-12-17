import { displayNameOf } from "@/lib/personName"
/**
 * "What needs me now" as data (hub.md H8, H9): one row model for every kind,
 * grouped in a fixed order and capped, so the section and its tests agree.
 *
 *   agent     an agent asks to do something for you (an approval);
 *   approval  a request waiting for your yes (business/Approvals), answered
 *             in its item's card;
 *   reply     a mention or a DM waiting on you;
 *   due       a task overdue or due today;
 *   email     a Gmail thread the AI marks as needing a reply.
 *
 * Pure: the section (NeedsMeSection) draws it, the hook (useHomeNeeds) and the
 * AI's attention list fill it.
 */
import type { StatusKind } from "@/components/ui/graphics/glyphs"
import type { UnifiedActivityItem } from "@/types/activity"
import type { TaskInfoInterface } from "@/types/task"
import type { UserDMInterface, UserProfileDataInterface } from "@/types/user"
import type { WaitingApproval } from "@/lib/rules/approvals"
import { collapseEchoes } from "@/lib/activity/feedPages"
import { messageNoticeHref } from "@/lib/activity/messageNotice"
import { dueLabel } from "@/lib/utils/dueLabel"
import { shortDate } from "@/lib/utils/date/dateWords"

type NeedsWord = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string

const say = (t: NeedsWord | undefined, key: string, english: string, values?: { value0?: string | number; value1?: string | number }) =>
  t ? t(key, { defaultValue: english, ...values }) : english

export type NeedsKind = "agent" | "approval" | "reply" | "due" | "email"

export const NEEDS_ORDER: NeedsKind[] = ["agent", "approval", "reply", "due", "email"]
export const NEEDS_LABEL: Record<NeedsKind, string> = {
  agent: "Agent requests",
  approval: "Approvals",
  reply: "Replies",
  due: "Due",
  email: "Email",
}
const NEEDS_LABEL_KEYS: Record<NeedsKind, string> = {
  agent: "needsAgentRequests",
  approval: "approvals",
  reply: "needsReplies",
  due: "needsDue",
  email: "email",
}
/** Rows shown before "N more". */
export const NEEDS_CAP = 6

export interface NeedsItem {
  id: string
  kind: NeedsKind
  title: string
  href?: string
  /**
   * The person behind it: a mention's author, a DM partner, an email sender.
   * bot: an agent or a bot (is_bot), drawn as its square, never a person's disc.
   */
  person?: { id: string; name: string; bot?: boolean }
  /** A mention's words, one line, with the reader's own mention as "@You". */
  quote?: string
  /** For a task: its status glyph, due phrase and whether it is late. */
  status?: StatusKind
  due?: string
  overdue?: boolean
  /** The AI's commitment overdue, not a task: its memory item is refId. */
  commitment?: boolean
  project?: { id: string; name: string }
  /** What it belongs to, for an agent request ("in Q4 launch"). */
  context?: string
  /** The thing to act on: a task's uuid and project, a post to reply under, a pending action, a memory item. */
  taskUuid?: string
  projectUuid?: string
  /** A task's status as it was (its custom id or built-in key), for Done's Undo. */
  statusValue?: string
  postUuid?: string
  refId?: string
  /** The time at the row's right edge. */
  when?: string
}

export interface NeedsGroup {
  kind: NeedsKind
  label: string
  items: NeedsItem[]
}

/** Groups in the fixed order, capped at `cap` rows in all; `more` is what the cap left out. */
export function groupNeeds(items: NeedsItem[], cap = NEEDS_CAP, t?: NeedsWord): { groups: NeedsGroup[]; more: number; total: number } {
  let room = cap
  const groups: NeedsGroup[] = []
  for (const kind of NEEDS_ORDER) {
    const all = items.filter((i) => i.kind === kind)
    if (all.length === 0 || room <= 0) continue
    const shown = all.slice(0, room)
    room -= shown.length
    groups.push({ kind, label: say(t, NEEDS_LABEL_KEYS[kind], NEEDS_LABEL[kind]), items: shown })
  }
  const shownCount = groups.reduce((n, g) => n + g.items.length, 0)
  return { groups, more: items.length - shownCount, total: items.length }
}

/** Plain words of a message, with the reader's own mention said as "@You". */
export function quoteOf(html: string, selfId?: string): string {
  let s = html
  if (selfId) {
    s = s.replace(new RegExp(`<span[^>]*data-id="${selfId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*"[^>]*>[^<]*</span>`, "g"), "@You")
  }
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
}

const WEEK = 7 * 24 * 3600 * 1000

/** Mentions still waiting: not demoted as seen, from the last week, one per thing said. */
export function mentionsToNeeds(items: UnifiedActivityItem[], selfId: string | undefined, now: Date, t?: NeedsWord): NeedsItem[] {
  const waiting = collapseEchoes(
    items.filter(
      (a) => (isMessageMention(a) || (a.activity_type === "MENTION" && a.mention)) && a.priority !== "low" && now.getTime() - Date.parse(a.time) < WEEK,
    ),
  )
  const out: NeedsItem[] = []
  const seen = new Set<string>()
  // One row per message, keyed by its id, whichever way its mention came.
  const add = (row: NeedsItem) => {
    if (seen.has(row.id)) return
    seen.add(row.id)
    out.push(row)
  }
  for (const a of waiting) {
    // A mention an edit added (notif head A): the notice names the message,
    // its place by title while its reader can open it, and no words.
    const n = a.notice
    if (n) {
      if (!n.actor) continue
      const message = n.data?.post_id ?? n.data?.message_id
      const open = n.resource_kind === "channel" && n.can_open
      add({
        id: `mention:${message ?? n.id}`,
        kind: "reply",
        ...mentionedYou(n.actor, open ? n.title : undefined, true, t),
        quote: "",
        href: messageNoticeHref(n, selfId) ?? undefined,
        postUuid: open ? n.data?.post_id : undefined,
        when: a.time,
      })
      continue
    }
    const m = a.mention!
    const post = m.mention_post
    const chat = m.mention_chat
    const by = post?.post_by ?? chat?.chat_from
    if (!by) continue
    add({
      id: `mention:${post?.post_uuid ?? chat?.chat_uuid ?? a.time}`,
      kind: "reply",
      ...mentionedYou(by, post?.post_channel?.ch_name, !!chat, t),
      quote: quoteOf(post?.post_text ?? chat?.chat_body_text ?? "", selfId),
      href: post?.post_channel?.ch_uuid ? `/app/channel/${post.post_channel.ch_uuid}/${post.post_uuid}` : undefined,
      postUuid: post?.post_uuid,
      when: a.time,
    })
  }
  return out
}

/** A message.mentioned notice of a message's own words, not of a reply's (a reply's mention isn't listed here either). */
function isMessageMention(a: UnifiedActivityItem): boolean {
  return a.activity_type === "NOTICE" && a.notice?.kind === "message.mentioned" && !a.notice.data?.comment_uuid
}

/** A mention's row title and its person: "Jonas mentioned you in #engineering", or "in a message". */
function mentionedYou(by: UserProfileDataInterface, channel: string | undefined, inMessage: boolean, t?: NeedsWord): Pick<NeedsItem, "title" | "person"> {
  const name = displayNameOf(by) || say(t, "someone", "Someone")
  const first = name.split(/\s+/)[0]
  const english = `${first} mentioned you${channel ? ` in #${channel}` : inMessage ? " in a message" : ""}`
  const title = channel
    ? say(t, "needsMentionedInChannel", english, { value0: first, value1: channel })
    : inMessage
      ? say(t, "needsMentionedInMessage", english, { value0: first })
      : say(t, "needsMentioned", english, { value0: first })
  return { title, person: { id: by.user_uuid, name, bot: !!by.is_bot } }
}

/** DMs with unread messages: someone is waiting on an answer. */
export function dmsToNeeds(chats: UserDMInterface[], selfId: string | undefined, t?: NeedsWord): NeedsItem[] {
  const out: NeedsItem[] = []
  for (const c of chats) {
    if (!c.dm_unread) continue
    const others = (c.dm_participants || []).filter((p) => p.user_uuid !== selfId)
    const who = others[0]
    if (!who) continue
    const name = displayNameOf(who) || say(t, "someone", "Someone")
    const n = c.dm_unread
    const first = name.split(/\s+/)[0]
    const englishTitle = others.length > 1 ? `${first} and ${others.length - 1} more wrote to you` : `${name} wrote to you`
    const title = others.length > 1
      ? say(t, "needsSeveralWroteYou", englishTitle, { value0: first, value1: others.length - 1 })
      : say(t, "needsWroteYou", englishTitle, { value0: name })
    const quote = n === 1
      ? say(t, "needsUnreadOne", "1 unread message", { value0: 1 })
      : say(t, "needsUnreadMany", `${n} unread messages`, { value0: n })
    out.push({
      id: `dm:${c.dm_grouping_id}`,
      kind: "reply",
      title,
      person: { id: who.user_uuid, name, bot: !!who.is_bot },
      quote,
      href: others.length > 1 ? `/app/chat/group/${c.dm_grouping_id}` : `/app/chat/${who.user_uuid}`,
    })
  }
  return out
}

/**
 * Requests waiting for the reader's yes, newest first as the server sends
 * them: the item, what is asked (or where a held move goes), who asked and
 * by when. The row links to the item, whose card takes the answer.
 */
export function approvalsToNeeds(rows: WaitingApproval[], now: Date, t?: NeedsWord): (NeedsItem & { href: string })[] {
  return rows.map((r) => {
    const due = dueLabel(r.due_at, now, t)
    return {
      id: `approval:${r.approval_id}`,
      kind: "approval" as const,
      title: r.title,
      quote: r.ask || (r.to_name ? say(t, "needsMoveTo", `Move to ${r.to_name}`, { value0: r.to_name }) : undefined),
      person: r.asker ? { id: r.asker.user_uuid, name: displayNameOf(r.asker) || say(t, "someone", "Someone"), bot: !!r.asker.is_bot } : undefined,
      due: due || undefined,
      overdue: !!due && Date.parse(r.due_at!) < now.getTime(),
      when: r.due_at,
      project: r.project_id && r.project_name ? { id: r.project_id, name: r.project_name } : undefined,
      href: r.path,
      taskUuid: r.kind === "task" ? r.id : undefined,
      projectUuid: r.project_id,
    }
  })
}

const OPEN = (s: string) => !/^(done|cancel)/i.test(s || "")

/** Tasks overdue or due by the end of today, oldest first. */
export function tasksToNeeds(tasks: TaskInfoInterface[], now: Date, t?: NeedsWord): NeedsItem[] {
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return tasks
    .filter((t) => t.task_due_date && OPEN(t.task_status) && !t.task_deleted_at?.startsWith("2"))
    .map((t) => ({ t, at: Date.parse(t.task_due_date) }))
    .filter(({ at }) => Number.isFinite(at) && at < endOfDay)
    .sort((a, b) => a.at - b.at)
    .map(({ t, at }) => {
      const overdue = at < startOfDay
      return {
        id: `task:${t.task_uuid}`,
        kind: "due" as const,
        title: t.task_name,
        status: statusOf(t.task_status),
        due: overdue
          ? say(t, "needsOverdueOn", `Overdue · ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, { value0: shortDate(new Date(at), now, t) })
          : say(t, "dueTodayLabel", "Due today"),
        overdue,
        project: t.task_project?.project_uuid ? { id: t.task_project.project_uuid, name: t.task_project.project_name } : undefined,
        href: `/app/task/${t.task_uuid}`,
        taskUuid: t.task_uuid,
        projectUuid: t.task_project?.project_uuid,
        statusValue: t.task_custom_status || t.task_status,
      }
    })
}

export function statusOf(s: string): StatusKind {
  const v = (s || "").toLowerCase().replace(/[\s_-]/g, "")
  if (v.startsWith("inprogress") || v === "progress") return "progress"
  if (v.startsWith("review") || v.startsWith("inreview")) return "review"
  if (v.startsWith("done")) return "done"
  if (v.startsWith("cancel")) return "cancelled"
  if (v.startsWith("backlog")) return "backlog"
  return "todo"
}

/** Two lists of rows as one, the first's rows winning where both name one thing. */
export function mergeNeeds(first: NeedsItem[], second: NeedsItem[]): NeedsItem[] {
  const seen = new Set(first.map((i) => i.id))
  const titles = new Set(first.filter((i) => i.kind === "due").map((i) => i.title.toLowerCase()))
  return [...first, ...second.filter((i) => !seen.has(i.id) && !(i.kind === "due" && titles.has(i.title.toLowerCase())))]
}
