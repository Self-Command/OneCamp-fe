import type { ChatSection, ChatSectionRule } from "@/types/chatSection"
import { storeKit, type SectionKit } from "./sectionKit"

/**
 * A person's changes to their own sidebar sections (slack-02 B1), loaded
 * only when one is made: each shows at once (the sections in the store) and
 * goes back, with a note, if the server refuses it. The server checks every
 * one (business/ChatSection): only the owner changes a section, and only a
 * conversation they are in can be filed.
 */

type Conv = { kind: "channel" | "dm"; id: string }
type AppDispatch = SectionKit
const SECTIONS = "/user/chatSections"
type Words = (key: string, options?: { defaultValue?: string }) => string

const say = (t: Words | undefined, key: string, english: string) =>
  typeof t === "function" ? t(key, { defaultValue: english }) : english

/** Where a conversation goes: a custom section's uuid, "starred", or "" (Channels or DMs). */
export type Target = string

function refused(kit: SectionKit, err: unknown, title: string, t?: Words) {
  const msg = (err as { response?: { data?: { msg?: string } } })?.response?.data?.msg
  kit.note(title, msg || say(t, "tryAgainMoment", "Try again in a moment."))
}

/** Runs change on the store at once, then asks the server; puts back what was there if it says no. */
async function optimistic(
  dispatch: AppDispatch,
  before: ChatSection[],
  after: ChatSection[],
  ask: () => Promise<unknown>,
  couldnt: string,
  t?: Words,
) {
  dispatch.set(after)
  try {
    await ask()
    return true
  } catch (err) {
    dispatch.set(before)
    refused(dispatch, err, couldnt, t)
    return false
  }
}

/** Makes a section (a name, or a rule), last; returns it. */
export async function createSection(
  dispatch: AppDispatch,
  sections: ChatSection[],
  body: { name?: string; rule?: ChatSectionRule },
  t?: Words,
): Promise<ChatSection | null> {
  try {
    const res = await dispatch.send("post", SECTIONS, body)
    const made = res.data?.data as ChatSection
    if (!sections.some((s) => s.chat_section_uuid === made.chat_section_uuid)) {
      dispatch.set([...sections, { ...made, chat_section_channels: [], chat_section_dms: [] }])
    }
    return made
  } catch (err) {
    refused(dispatch, err, say(t, "sectionCouldntCreate", "Couldn't make the section"), t)
    return null
  }
}


const edit = (sections: ChatSection[], uuid: string, change: Partial<ChatSection>) =>
  sections.map((s) => (s.chat_section_uuid === uuid ? { ...s, ...change } : s))

export function renameSection(dispatch: AppDispatch, sections: ChatSection[], uuid: string, name: string, t?: Words) {
  return optimistic(
    dispatch,
    sections,
    edit(sections, uuid, { chat_section_name: name.trim() }),
    () => dispatch.send("patch", `${SECTIONS}/${uuid}`, { name }),
    say(t, "sectionCouldntRename", "Couldn't rename the section"),
    t,
  )
}

export function foldSection(dispatch: AppDispatch, sections: ChatSection[], uuid: string, collapsed: boolean, t?: Words) {
  return optimistic(
    dispatch,
    sections,
    edit(sections, uuid, { chat_section_collapsed: collapsed }),
    () => dispatch.send("patch", `${SECTIONS}/${uuid}`, { collapsed }),
    say(t, "sectionCouldntFold", "Couldn't fold the section"),
    t,
  )
}

export function onlyShowHere(dispatch: AppDispatch, sections: ChatSection[], uuid: string, onlyHere: boolean, t?: Words) {
  return optimistic(
    dispatch,
    sections,
    edit(sections, uuid, { chat_section_only_here: onlyHere }),
    () => dispatch.send("patch", `${SECTIONS}/${uuid}`, { only_here: onlyHere }),
    say(t, "sectionCouldntChange", "Couldn't change the section"),
    t,
  )
}

/** Moves a section one place up (-1) or down (+1) among the person's sections. */
export function stepSection(dispatch: AppDispatch, sections: ChatSection[], uuid: string, by: -1 | 1, t?: Words) {
  const at = sections.findIndex((s) => s.chat_section_uuid === uuid)
  const to = at + by
  if (at < 0 || to < 0 || to >= sections.length) return Promise.resolve(false)
  const next = [...sections]
  const [moved] = next.splice(at, 1)
  next.splice(to, 0, moved)
  const after = to === 0 ? "" : next[to - 1].chat_section_uuid
  return optimistic(
    dispatch,
    sections,
    next,
    () => dispatch.send("patch", `${SECTIONS}/${uuid}`, { after }),
    say(t, "sectionCouldntMove", "Couldn't move the section"),
    t,
  )
}

export function deleteSection(dispatch: AppDispatch, sections: ChatSection[], uuid: string, t?: Words) {
  return optimistic(
    dispatch,
    sections,
    sections.filter((s) => s.chat_section_uuid !== uuid),
    () => dispatch.send("delete", `${SECTIONS}/${uuid}`),
    say(t, "sectionCouldntDelete", "Couldn't delete the section"),
    t,
  )
}

/** Turns a rule section (Unread, External, Agents) on or off. */
export async function toggleRule(
  dispatch: AppDispatch,
  sections: ChatSection[],
  rule: Exclude<ChatSectionRule, "" | "starred">,
  on: boolean,
  t?: Words,
) {
  const had = sections.find((s) => s.chat_section_rule === rule)
  if (on && !had) {
    await createSection(dispatch, sections, { rule }, t)
    // External's channels are marked on the sidebar's read: read it again.
    if (rule === "external") dispatch.reread()
  }
  if (!on && had) await deleteSection(dispatch, sections, had.chat_section_uuid, t)
}

/**
 * Files a conversation in one place: a custom section, Starred (a channel),
 * or back to Channels or Direct messages (""). It leaves any other section,
 * and a channel moved anywhere but Starred is unstarred, as the server does.
 */
export async function moveConversation(
  dispatch: AppDispatch,
  sections: ChatSection[],
  conv: Conv,
  to: Target,
  starred: boolean,
  t?: Words,
) {
  const out = sections.map((s) => ({
    ...s,
    chat_section_channels: (s.chat_section_channels ?? []).filter((c) => !(conv.kind === "channel" && c.ch_uuid === conv.id)),
    chat_section_dms: (s.chat_section_dms ?? []).filter((d) => !(conv.kind === "dm" && d.dm_grouping_id === conv.id)),
  }))
  const target = out.find((s) => s.chat_section_uuid === to && !s.chat_section_rule)
  if (target) {
    if (conv.kind === "channel") target.chat_section_channels = [...(target.chat_section_channels ?? []), { ch_uuid: conv.id }]
    else target.chat_section_dms = [...(target.chat_section_dms ?? []), { dm_grouping_id: conv.id }]
  }
  const star = conv.kind === "channel" ? to === "starred" : starred
  if (conv.kind === "channel" && star !== starred) dispatch.star(conv.id, star)
  const ok = await optimistic(
    dispatch,
    sections,
    out,
    () => dispatch.send("post", `${SECTIONS}/move`, { ...conv, to }),
    say(t, "sectionCouldntMoveConversation", "Couldn't move the conversation"),
    t,
  )
  if (!ok && conv.kind === "channel" && star !== starred) dispatch.star(conv.id, starred)
  return ok
}

/** A conversation dropped on a section's heading (the desktop sidebar's drag), with the store as it is now. */
export function dropConversation(to: Target, conv: Conv, t?: Words) {
  const kit = storeKit()
  return moveConversation(kit, kit.sections, conv, to, kit.starred.has(conv.id), t)
}

/** A section's heading folded or opened (the sidebar's toggle), with the store as it is now. */
export function foldFromSidebar(uuid: string, collapsed: boolean, t?: Words) {
  const kit = storeKit()
  return foldSection(kit, kit.sections, uuid, collapsed, t)
}
