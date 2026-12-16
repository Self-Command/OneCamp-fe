/**
 * Inbox notices in words (docs programme A6): the API's NOTICE items, a kind
 * at a time. Pure, so each kind is tested without rendering.
 *
 * A notice names its doc only when its reader can open it now; otherwise the
 * place is "a page you can't open", and the row opens nothing.
 */
import type { NoticeItem, UnifiedActivityItem } from "@/types/activity"
import type { UserProfileDataInterface } from "@/types/user"
import type { KindBadgeKind } from "@/components/ui/kindBadge"
import { format } from "date-fns"
import { dayAndTime } from "@/lib/utils/date/clock"
import { calendarRoute } from "@/lib/calendar/route"
import { tablePath } from "@/lib/tables/route"
import { count } from "@/lib/utils/count"
import { messageNoticeHref } from "@/lib/activity/messageNotice"

type Words = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number; value2?: string | number },
) => string

/** The place a notice names when its reader can't open the page now. */
export const UNOPENED_PLACE = "a page you can't open"

/** How a notice reads: who, what they did, where, and a line under it. */
interface NoticeWords {
  actor: UserProfileDataInterface | undefined
  /** The verb is the whole sentence's subject (a rule's): its row draws no name and no face. */
  ownSubject?: true
  verb: string
  place: string
  preview: string
}

const LEVEL_LINE: Record<string, string> = {
  edit: "You can edit it.",
  full: "You can edit it.",
  comment: "You can read it and comment on it.",
  view: "You can read it.",
}

const LEVEL_LINE_KEYS: Record<string, string> = {
  edit: "noticeLevelYouCanEdit",
  full: "noticeLevelYouCanEdit",
  comment: "noticeLevelYouCanComment",
  view: "noticeLevelYouCanView",
}

const LEVEL_WORD_KEYS: Record<string, string> = {
  edit: "noticeLevelCanEdit",
  full: "noticeLevelCanEdit",
  comment: "noticeLevelCanComment",
  view: "noticeLevelCanView",
}

const levelLine = (level: string | undefined, t?: Words) => {
  const english = LEVEL_LINE[level ?? ""] ?? LEVEL_LINE.view
  return typeof t === "function" ? t(LEVEL_LINE_KEYS[level ?? ""] ?? "noticeLevelYouCanView", { defaultValue: english }) : english
}

/** A level in two words, for a doc in a list of shares: "Can edit", "Can comment", "Can view". Pure. */
export function levelWord(level: string | undefined, t?: Words): string {
  const key = level === "edit" || level === "full" ? "edit" : level === "comment" ? "comment" : "view"
  const english = key === "edit" ? "Can edit" : key === "comment" ? "Can comment" : "Can view"
  return typeof t === "function" ? t(LEVEL_WORD_KEYS[key], { defaultValue: english }) : english
}

/** What someone asks to do at a level: "asked to edit", "asked to comment on". */
const ASK_VERB: Record<string, string> = {
  view: "view",
  comment: "comment on",
  edit: "edit",
}

const DECIDED: Record<string, string> = {
  "doc.proposal.accepted": "accepted",
  "doc.proposal.declined": "declined",
  "doc.proposal.withdrawn": "withdrew",
}

const say = (
  t: Words | undefined,
  key: string,
  english: string,
  values?: { value0?: string | number; value1?: string | number; value2?: string | number },
) => (typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english)

const askVerb = (level: string | undefined, t?: Words) => {
  const key = level === "comment" ? "comment" : level === "edit" ? "edit" : "view"
  const english = ASK_VERB[key] ?? ASK_VERB.view
  const textKey = key === "comment" ? "noticeAskComment" : key === "edit" ? "noticeAskEdit" : "noticeAskView"
  return say(t, textKey, english)
}

/** The person a notice is about, as its data names them: someone a mention didn't reach, someone taken off work. */
function personNamed(n: NoticeItem): UserProfileDataInterface | undefined {
  return n.data?.person ? ({ user_uuid: n.data.person, user_name: n.data.person_name ?? "" } as UserProfileDataInterface) : undefined
}

/** The comment a notice is about, or in: its id, when it names one. */
function commentOf(n: NoticeItem): string | undefined {
  return n.data?.comment_uuid || n.data?.comment_id || undefined
}

/** A mention's verb, in a thing's own words or in a comment on it: every Inbox line of a mention says it so. Pure. */
export function mentionVerb(inComment?: boolean, t?: Words): string {
  const words = typeof t === "function" ? t : undefined
  return inComment
    ? words
      ? words("noticeMentionedInCommentOn", { defaultValue: "mentioned you in a comment on" })
      : "mentioned you in a comment on"
    : words
      ? words("noticeMentionedIn", { defaultValue: "mentioned you in" })
      : "mentioned you in"
}

/** A notice in words. */
export function noticeWords(n: NoticeItem, t?: Words): NoticeWords {
  const place = n.can_open ? n.title || say(t, "untitled", "Untitled") : say(t, "noticeUnopenedPlace", UNOPENED_PLACE)
  // An agent's work is the agent's sentence; the person who asked it shows in its badge.
  const actor = n.agent ?? n.actor
  switch (n.kind) {
    // A mention in a doc's or a task's words, or in a comment on one; in a
    // channel's or a conversation's message, where a reply is said as its
    // message is (notif head A).
    case "doc.mentioned":
    case "task.mentioned":
      return { actor, verb: mentionVerb(!!commentOf(n), t), place, preview: "" }
    case "message.mentioned":
      return { actor, verb: mentionVerb(false, t), place: messagePlace(n, t), preview: "" }
    // A comment on a table's row (business/TableComments): the place is the
    // row in its table, "Acme in Deals".
    case "table_row.mentioned":
      return { actor, verb: say(t, "noticeMentionedYouOn", "mentioned you on"), place, preview: "" }
    case "table_row.mention.unshared":
      return {
        actor: personNamed(n),
        verb: say(t, "noticeCannotOpen", "can't open"),
        place,
        preview: say(
          t,
          "noticeMentionedUnsharedTableLong",
          "You mentioned them, but the table isn't shared with them, so they weren't told.",
        ),
      }
    case "doc.comment.created":
    case "task.commented":
    // A new comment on a row its reader follows (business/TableComments).
    case "table_row.commented":
      return { actor, verb: say(t, "noticeCommentedOn", "commented on"), place, preview: "" }
    // A change to rows its reader follows (business/TableComments follows.go).
    case "table_row.changed":
      return { actor, ...rowChangeWords(n, t), preview: "" }
    case "task.urgent":
      return {
        actor,
        verb: say(t, "noticeSetUrgentOn", "set Urgent on"),
        place: n.can_open ? place : say(t, "noticeTaskCantOpen", "a task you can't open"),
        preview: "",
      }
    case "doc.shared":
      return {
        actor,
        verb: say(t, "noticeShared", "shared"),
        place,
        preview: say(t, "noticeDocSharedPreview", `With you. ${levelLine(n.data?.level)}`, {
          value0: levelLine(n.data?.level, t),
        }),
      }
    case "doc.proposal.created":
      return {
        actor,
        verb: say(t, "noticeProposedAChangeTo", "proposed a change to"),
        place,
        preview: say(t, "noticeProposalReviewPreview", "Review it to accept or decline it."),
      }
    case "thread.replied":
      return { actor, verb: say(t, "noticeRepliedInThreadOn", "replied in a thread on"), place, preview: "" }
    case "thread.resolved":
      return { actor, verb: say(t, "noticeResolvedThreadOn", "resolved a thread on"), place, preview: "" }
    case "thread.reopened":
      return { actor, verb: say(t, "noticeReopenedThreadOn", "reopened a thread on"), place, preview: "" }
    // Someone outside the workspace booked or cancelled on a booking page of
    // the reader's (CAL-BUG-5), or its owner asked them to host it (gcal-7 H4).
    case "booking.created":
    case "booking.cancelled":
    case "booking.host_invited": {
      const who = n.data?.guest_name || n.data?.owner_name
      return {
        actor: who ? ({ user_uuid: "", user_name: who } as UserProfileDataInterface) : undefined,
        verb:
          n.kind === "booking.created"
            ? say(t, "noticeBooked", "booked")
            : n.kind === "booking.cancelled"
              ? say(t, "noticeCancelled", "cancelled")
              : say(t, "noticeAskedYouToHost", "asked you to host"),
        place: n.data?.page_title || say(t, "noticeYourBookingPage", "your booking page"),
        preview: bookingWhen(n.data?.starts_at, n.data?.ends_at),
      }
    }
    // An event's guests hear of it (calendar A2): asked, asked again, a
    // change to it, and it cancelled. Its organiser hears of each answer.
    case "calendar.invited":
    case "calendar.updated":
    case "calendar.cancelled":
    case "calendar.rsvp":
      return calendarWords(n, actor, t)
    // A run's moment, to whoever asked the agent (business/AIAgent
    // notifyTriggerer): it answered, or it needs them. The place is where they
    // asked; its words come only while they can still open it.
    case "agent.replied":
    case "agent.blocked":
      return {
        actor,
        verb: n.kind === "agent.replied" ? say(t, "noticeRepliedToYouIn", "replied to you in") : say(t, "noticeNeedsYouIn", "needs you in"),
        place: messagePlace(n, t),
        preview: n.can_open ? n.data?.text ?? "" : "",
      }
    // A call that rang them and ended before they came (business/Huddle/missed.go).
    case "call.missed":
      return {
        actor,
        verb: say(t, "noticeRangYouIn", "rang you in"),
        place: messagePlace(n, t),
        preview: say(t, "noticeDidntJoinCall", "You didn't join the call."),
      }
    // A project's rule told its reader about a task (package 9). A rule has
    // no face: the sentence is the rule's, the task its place.
    case "work.rule":
      return { actor: undefined, ownSubject: true, verb: say(t, "noticeRuleAsksYouToLookAt", "A rule asks you to look at"), place, preview: "" }
    // Approvals (package 9 R2): asked to approve a move, and how one ended.
    case "work.approval.requested":
      return { actor, verb: say(t, "noticeAsksYouToApprove", "asks you to approve"), place, preview: "" }
    case "work.approval.decided": {
      const said: Record<string, [string, string]> = {
        approved: ["noticeApproved", "approved"],
        changes: ["noticeAskedForChangesTo", "asked for changes to"],
        rejected: ["noticeRejected", "rejected"],
      }
      const [key, english] = said[n.data?.state ?? ""] ?? ["noticeAnswered", "answered"]
      return { actor, verb: say(t, key, english), place, preview: "" }
    }
    // How triage decided a request, to whoever asked (business/Triage
    // tellRequester), in its push's words. One who can't open the task now
    // hears only that it was taken up or closed, and by whom: no name.
    case "work.triage.decided": {
      const d = n.data?.decision ?? ""
      if (!n.can_open) {
        return {
          actor,
          verb:
            d === "decline" || d === "duplicate"
              ? say(t, "noticeClosedYourRequest", "closed your request")
              : say(t, "noticeTookUpYourRequest", "took up your request"),
          place: "",
          preview: "",
        }
      }
      const said: Record<string, [string, string]> = {
        decline: ["noticeDeclinedYourRequest", "declined your request"],
        duplicate: ["noticeMarkedDuplicate", "marked your request a duplicate:"],
      }
      const [key, english] = said[d] ?? ["noticeAcceptedYourRequest", "accepted your request"]
      return { actor, verb: say(t, key, english), place, preview: "" }
    }
    case "work.rule.paused":
      return {
        actor: undefined,
        ownSubject: true,
        verb: say(t, "noticeRuleStoppedItself", "Your rule stopped itself:"),
        place,
        preview: say(t, "noticeRuleStoppedPreview", "It ran too often. Check it, then turn it back on."),
      }
    // Taken off an event's guest list (CAL-BUG-1). The event is never named:
    // its reader can't open it any more.
    case "event.uninvited": {
      const when = n.data?.start ? bookingWhen(n.data.start) : ""
      return {
        actor,
        verb: say(t, "noticeTookYouOff", "took you off"),
        place: when
          ? say(t, "noticeEventOnWhen", `an event on ${when}`, { value0: when })
          : say(t, "noticeAnEvent", "an event"),
        preview: say(t, "noticeNoLongerOnCalendar", "It's no longer on your calendar."),
      }
    }
    case "doc.access_requested":
      // To the people who can answer it: they can open the page, so it's named.
      return {
        actor,
        verb: say(t, "noticeAskedTo", `asked to ${askVerb(n.data?.level, t)}`, { value0: askVerb(n.data?.level, t) }),
        place,
        preview: say(t, "noticeApproveOrDeclineFromShare", "Approve or decline it from Share, on the page."),
      }
    case "doc.access_answered": {
      // To whoever asked. Who declined is never said, and a page they can't
      // open stays "a page you can't open" (place), as the server sends it.
      if (n.data?.status === "approved") {
        return {
          actor,
          verb: say(t, "noticeApprovedYourRequestFor", "approved your request for"),
          place,
          preview: n.can_open ? levelLine(n.data?.level, t) : "",
        }
      }
      return {
        actor: undefined,
        verb: say(
          t,
          "noticeDeclinedRequestTo",
          `declined your request to ${askVerb(n.data?.level, t)}`,
          { value0: askVerb(n.data?.level, t) },
        ),
        place,
        preview: say(t, "noticeCanAskAgain", "You can ask again, with a note that says why you need it."),
      }
    }
    case "member.left_work":
      // The server says the work in words ("3 docs and 2 links").
      return {
        actor: {
          user_uuid: n.resource_uuid,
          user_name: n.can_open && n.title ? n.title : say(t, "noticeSomeoneWhoLeft", "Someone who left"),
        } as UserProfileDataInterface,
        verb: say(t, "noticeLeftWith", "left with"),
        place: say(t, "noticeWorkUnderTheirName", `${n.data?.work || "work"} under their name`, {
          value0: n.data?.work || say(t, "noticeWork", "work"),
        }),
        preview: say(t, "noticeHandThemOn", "Hand them on, or turn their links off, in Settings under Docs."),
      }
    // The free plan's limit kept someone out. Only an admin is sent their
    // address (data.text); the line is the server's, with the plan's figure.
    case "member.seat_refused":
      return {
        actor: {
          user_uuid: n.resource_uuid,
          user_name: n.can_open && n.data?.text ? n.data.text : say(t, "noticeSomeone", "Someone"),
        } as UserProfileDataInterface,
        verb: say(t, "noticeCouldnTJoin", "couldn't join:"),
        place: say(t, "noticeFreePlanFull", "your free plan is full"),
        preview: n.can_open ? (n.data?.line ?? "") : "",
      }
    case "doc.mention.unshared":
      // Asked of whoever wrote the mention: the person they mentioned can't open the page.
      return {
        actor: personNamed(n),
        verb: say(t, "noticeCannotOpen", "can't open"),
        place,
        preview: say(
          t,
          "noticeMentionedUnsharedPageLong",
          "You mentioned them, but the page isn't shared with them, so they weren't told. Share it to let them see it.",
        ),
      }
    // To a project's admins, once per person: an upgrade took them off tasks
    // the assign rule wouldn't give them now. The tasks are counted, never
    // named; the line under it is for a reader who can open the project.
    case "project.assignees_repaired":
      return {
        actor: personNamed(n),
        verb: say(t, "noticeTakenOffTasks", `was taken off ${count(Number(n.data?.tasks) || 0, "task", "tasks")} in`, {
          value0: t
            ? t(Number(n.data?.tasks) === 1 ? "noticeTaskCountOne" : "noticeTaskCountMany", {
                defaultValue: count(Number(n.data?.tasks) || 0, "task", "tasks"),
                value0: Number(n.data?.tasks) || 0,
              })
            : count(Number(n.data?.tasks) || 0, "task", "tasks"),
        }),
        place: n.can_open ? n.title || say(t, "untitled", "Untitled") : say(t, "noticeProjectCantOpen", "a project you can't open"),
        preview: n.can_open
          ? say(
              t,
              "noticeGiveTasksBack",
              "To give them the tasks back, add them to the project or let them into the tasks, then assign them again.",
            )
          : "",
      }
  }
  const decided = DECIDED[n.kind]
  if (decided) {
    const agentProposal = n.data?.author_kind === "agent"
    const whose = agentProposal ? "the change proposed for you to" : "your proposed change to"
    const english = `${decided} ${whose}`
    const key =
      decided === "accepted"
        ? agentProposal
          ? "noticeProposalAcceptedForYou"
          : "noticeProposalAcceptedYours"
        : decided === "declined"
          ? agentProposal
            ? "noticeProposalDeclinedForYou"
            : "noticeProposalDeclinedYours"
          : agentProposal
            ? "noticeProposalWithdrewForYou"
            : "noticeProposalWithdrewYours"
    return { actor, verb: say(t, key, english), place, preview: "" }
  }
  return { actor, verb: say(t, "noticeChanged", "changed"), place, preview: "" }
}

/** What a change set did to a row, as the server says it (business/TableComments follows.go changeVerb); any other change "changed" it. */
const ROW_CHANGE_VERB: Record<string, string> = {
  create: "added",
  delete: "deleted",
  restore: "brought back",
  put_back: "brought back",
  move: "moved",
}

/** How many of a change set's rows its reader follows: 0 when its followers' rows differ, and the notice names none. */
function followedRows(n: NoticeItem): number {
  return Number(n.data?.rows) || 0
}

/**
 * A change to rows its reader follows, in words. One row is named where it
 * is ("Acme in Deals"), however many of its cells changed. Several are counted
 * in their table ("3 rows you follow in Deals"), and followers of different
 * rows hear of "rows you follow". A deleted row opens to nobody, so it is said
 * without its name, and never as a page they can't open: only those who could
 * open it before the trash are told (business/DataTable RowReadersOfManyAsWere).
 * The server titles a row notice "<row> in <table>" (business/TableComments
 * notify.go place): the table is what follows its last "in".
 */
function rowChangeWords(n: NoticeItem, t?: Words): { verb: string; place: string } {
  const change = ROW_CHANGE_VERB[n.data?.change ?? ""] ?? "changed"
  const rows = followedRows(n)
  const which = rows === 1 ? "a row you follow" : rows > 1 ? `${count(rows, "row", "rows")} you follow` : "rows you follow"
  if (!t) {
    if (n.data?.change === "delete") return { verb: change, place: which }
    if (!n.can_open) return { verb: change, place: UNOPENED_PLACE }
    const title = n.title || "Untitled"
    return rows === 1 ? { verb: change, place: title } : { verb: `${change} ${which} in`, place: title.split(" in ").pop() || title }
  }
  const verbKeys: Record<string, string> = {
    added: "noticeRowAdded",
    deleted: "noticeRowDeleted",
    "brought back": "noticeRowBroughtBack",
    moved: "noticeRowMoved",
    changed: "noticeRowChanged",
  }
  const verb = say(t, verbKeys[change] ?? "noticeRowChanged", change)
  const rowsText = (target?: Words) =>
    rows === 1
      ? say(target, "noticeRowYouFollow", "a row you follow")
      : rows > 1
        ? say(target, rows === 1 ? "noticeRowFollowOne" : "noticeRowsFollowMany", `${count(rows, "row", "rows")} you follow`, { value0: rows })
        : say(target, "noticeRowsYouFollowNone", "rows you follow")
  if (n.data?.change === "delete") return { verb, place: rowsText(t) }
  if (!n.can_open) return { verb, place: say(t, "noticeUnopenedPlace", UNOPENED_PLACE) }
  const title = n.title || say(t, "untitled", "Untitled")
  if (rows === 1) return { verb, place: title }
  const table = title.split(" in ").pop() || title
  return {
    verb,
    place:
      rows > 1
        ? t("noticeRowsChangedInTable", {
            defaultValue: `${count(rows, "row", "rows")} you follow in ${table}`,
            value0: rows,
            value1: table,
          })
        : t("noticeRowsChangedInTableNone", {
            defaultValue: `rows you follow in ${table}`,
            value0: table,
          }),
  }
}

/** Where a message was, or an agent was asked: its channel, or the conversation, while its reader can open it. */
function messagePlace(n: NoticeItem, t?: Words): string {
  if (!n.can_open) return say(t, "noticeConversationCantOpen", "a conversation you can't open")
  if (n.resource_kind === "channel") return n.title ? `#${n.title}` : say(t, "noticeAChannel", "a channel")
  return say(t, "noticeYourConversation", "your conversation")
}

/** The badge a notice carries before an agent's or an app's takes over. */
export function noticeBadge(n: NoticeItem | undefined): KindBadgeKind {
  switch (n?.kind) {
    case "doc.mentioned":
    case "doc.mention.unshared":
    case "task.mentioned":
    case "message.mentioned":
    case "table_row.mentioned":
    case "table_row.mention.unshared":
    case "agent.blocked":
      return "mention"
    case "doc.shared":
    case "booking.created":
    case "booking.host_invited":
    case "calendar.invited":
    case "doc.access_requested":
    case "doc.access_answered":
    case "member.seat_refused":
      return "invite"
    case "call.missed":
      return "call"
    case "doc.proposal.accepted":
    case "doc.proposal.declined":
    case "doc.proposal.withdrawn":
    case "thread.replied":
    case "thread.resolved":
    case "thread.reopened":
    case "calendar.rsvp":
    case "agent.replied":
      return "reply"
    // A rule's own notices: no one wrote them, so they lead with the rule's mark.
    case "work.rule":
    case "work.rule.paused":
      return "rule"
    case "task.urgent":
      return "due"
  }
  return "comment"
}

/**
 * Where a notice opens: its doc, for a reader who can open it; a booking's
 * meeting, or the calendar once it's cancelled. One about a thread opens that
 * thread, one about a comment the thread it is in (B7: the doc's comments
 * page, which on a wider screen is the doc with its panel).
 */
export function noticeHref(n: NoticeItem | undefined, viewer?: string): string | null {
  // An agent's moment opens where it was asked, at the message it answers; a mention, at its message.
  if (n?.resource_kind === "channel" || n?.resource_kind === "conversation") return messageNoticeHref(n, viewer)
  if (n?.resource_kind === "departed_member") return n.can_open ? "/app/admin?tab=docs#docs-departed" : null
  if (n?.resource_kind === "seat_refused") return n.can_open ? "/app/admin?tab=plan" : null
  if (n?.resource_kind === "booking_page") return "/app/calendar/booking"
  if (n?.resource_kind === "event") {
    if (n.kind === "booking.created") return calendarRoute({ event: n.resource_uuid })
    // An event its guest or organiser can still open opens: the instance a
    // notice is about, else the event. A cancelled one shows its day.
    if (n.kind.startsWith("calendar.") && n.kind !== "calendar.cancelled") {
      return n.can_open ? calendarRoute({ event: n.data?.instance || n.resource_uuid }) : null
    }
    if (n.kind === "calendar.cancelled") return calendarRoute(dayOf(n) ? { date: dayOf(n)! } : {})
    // A cancelled booking's meeting is gone; an event you were taken off isn't yours to open.
    return n.kind === "booking.cancelled" ? calendarRoute() : null
  }
  // A rule's notice opens its task; a stopped rule, its project's Rules.
  if (n?.resource_kind === "task") return n.can_open && n.resource_uuid ? `/app/task/${n.resource_uuid}` : null
  // One about a project's people opens the project.
  if (n?.resource_kind === "project") return n.can_open && n.resource_uuid ? `/app/project/${n.resource_uuid}` : null
  if (n?.resource_kind === "rule") {
    const project = n.data?.project_id
    return n.can_open && project ? `/app/project/${project}?tool=rules` : n.can_open ? "/app/settings/workflows" : null
  }
  // A table's row opens in its table, at the thread when there is one.
  if (n?.resource_kind === "table_row") {
    const table = n.data?.table_id
    if (!n.can_open || !table || !n.resource_uuid) return null
    // A change to several rows they follow, or to rows that differ between its followers, opens their table.
    if (n.kind === "table_row.changed" && followedRows(n) !== 1) return tablePath(table)
    return tablePath(table, { row: n.resource_uuid, thread: n.data?.thread_id || undefined })
  }
  if (!n?.can_open || n.resource_kind !== "doc" || !n.resource_uuid) return null
  const doc = `/app/doc/${n.resource_uuid}`
  if (n.kind.startsWith("thread.")) {
    return n.data?.thread_id ? `${doc}/comment/${encodeURIComponent(n.data.thread_id)}` : `${doc}/comment`
  }
  // A comment, or a mention in one, opens that comment.
  const comment = commentOf(n)
  if (n.kind === "doc.comment.created" || (n.kind === "doc.mentioned" && comment)) {
    return comment ? `${doc}/comment?comment=${encodeURIComponent(comment)}` : `${doc}/comment`
  }
  return doc
}

/** The notice kinds that mention their reader. */
const MENTION_KINDS = new Set(["doc.mentioned", "table_row.mentioned", "task.mentioned", "message.mentioned"])

/** Whether an inbox item is a mention of its reader, of any kind. */
export function isMention(item: UnifiedActivityItem): boolean {
  return item.activity_type === "MENTION" || (item.activity_type === "NOTICE" && MENTION_KINDS.has(item.notice?.kind ?? ""))
}

/** What a guest's answer says of them, as a sentence: "is going to". */
const ANSWERED: Record<string, string> = {
  accepted: "is going to",
  tentative: "might go to",
  declined: "can't go to",
}

const ANSWERED_KEYS: Record<string, string> = {
  accepted: "noticeAnswerAccepted",
  tentative: "noticeAnswerTentative",
  declined: "noticeAnswerDeclined",
}

/** What changed, in a few words: "New time: Tue 21 Oct, 10:00 – 11:00". */
function changeLine(n: NoticeItem, t?: Words): string {
  const changed = (n.data?.changed ?? "").split(",").filter(Boolean)
  if (changed.includes("time")) {
    const when = eventWhen(n)
    return say(t, "noticeNewTime", `New time: ${when}`, { value0: when })
  }
  const words: Record<string, [string, string]> = {
    title: ["noticeChangedTitle", "It has a new name."],
    location: ["noticeChangedLocation", "It's somewhere new."],
    notes: ["noticeChangedNotes", "Its notes changed."],
    recurrence: ["noticeChangedRecurrence", "How it repeats changed."],
  }
  const first = changed.map((c) => words[c]).find(Boolean)
  return first ? say(t, first[0], first[1]) : eventWhen(n)
}

/** A calendar notice in words: the event by its title when its reader can open it, else by its day. */
function calendarWords(n: NoticeItem, actor: UserProfileDataInterface | undefined, t?: Words): NoticeWords {
  const when = eventWhen(n)
  const place = n.can_open && n.title
    ? n.title
    : when
      ? say(t, "noticeEventOnWhen", `an event on ${when}`, { value0: when })
      : say(t, "noticeAnEvent", "an event")
  switch (n.kind) {
    case "calendar.invited":
      return n.data?.again === "true"
        ? { actor, verb: say(t, "noticeWaitingForYourAnswerTo", "is waiting for your answer to"), place, preview: when }
        : { actor, verb: say(t, "noticeInvitedYouTo", "invited you to"), place, preview: when }
    case "calendar.updated":
      return { actor, verb: say(t, "noticeChanged", "changed"), place, preview: changeLine(n, t) }
    case "calendar.cancelled":
      return {
        actor,
        verb: say(t, "noticeCancelled", "cancelled"),
        place,
        preview: say(t, "noticeNoLongerOnCalendar", "It's no longer on your calendar."),
      }
  }
  // An answer, to the organiser: from a member, or from a guest invited by
  // email; with another time it proposes (calendar head 4), that time on the
  // reader's own clock, then the note.
  const guest = !n.actor && n.data?.guest_name ? ({ user_uuid: "", user_name: n.data.guest_name } as UserProfileDataInterface) : undefined
  const note = n.data?.note ? `“${n.data.note}”` : ""
  const proposed = bookingWhen(n.data?.proposed_start, n.data?.proposed_end)
  if (proposed) {
    return {
      actor: actor ?? guest,
      verb: say(t, "noticeProposedNewTimeFor", "proposed a new time for"),
      place,
      preview: note ? `${proposed} · ${note}` : proposed,
    }
  }
  const response = n.data?.response ?? ""
  return {
    actor: actor ?? guest,
    verb: say(t, ANSWERED_KEYS[response] ?? "noticeAnswered", ANSWERED[response] ?? "answered"),
    place,
    preview: note || when,
  }
}

/** An event notice's time on the reader's own clock, or its dates for an all-day one. */
function eventWhen(n: NoticeItem): string {
  if (n.data?.all_day === "true" && n.data.date) {
    // Dates, in no zone: the end is the day after the last, counted in days.
    const day = (d: string, back = 0) => {
      const [y, m, dd] = d.split("-").map(Number)
      return new Date(y, (m || 1) - 1, (dd || 1) - back)
    }
    const first = day(n.data.date)
    const last = n.data.end_date ? day(n.data.end_date, 1) : first
    return last > first ? `${format(first, "EEE d MMM")} – ${format(last, "EEE d MMM")}` : format(first, "EEE d MMM")
  }
  return bookingWhen(n.data?.start, n.data?.end)
}

/** The day an event notice is about, for the calendar to open on. */
function dayOf(n: NoticeItem): Date | null {
  const raw = n.data?.date ? `${n.data.date}T12:00:00` : n.data?.start
  const d = raw ? new Date(raw) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}

/** "Tue 14 Oct, 10:00 – 10:30": a meeting's time on the reader's own clock; "" without one. */
function bookingWhen(starts?: string, ends?: string): string {
  const start = starts ? new Date(starts) : null
  if (!start || Number.isNaN(start.getTime())) return ""
  const end = ends ? new Date(ends) : null
  return dayAndTime(start, end ?? undefined)
}
