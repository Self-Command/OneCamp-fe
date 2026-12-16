"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SPLIT_SHORTCUTS } from "@/lib/split"
import { GO_KEYS } from "@/lib/goKeys"
import { chordWords } from "@/lib/keys/chord"
import { loadKeys } from "@/hooks/useAppKeys"
import { listShortcuts } from "@/lib/listKeys"
import { calendarShortcutRows } from "@/lib/calendar/keys"
import { pageGroups, subscribePageGroups } from "@/lib/shortcuts/pageGroups"
import { app_calendar_path } from "@/types/paths"
import { usePathname } from "next/navigation"
import { useAIAvailable } from "@/hooks/useClientConfig"
import { Search } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"

/** Opens the list from anywhere (the command palette): `openShortcuts()`. */
const EVENT = "onecamp:shortcuts"
export const openShortcuts = () => window.dispatchEvent(new Event(EVENT))

export interface ShortcutRow {
  keys: string
  does: string
  note?: string
}

export interface ShortcutGroup {
  title: string
  rows: ShortcutRow[]
}

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}

/** What the dialog lists beside the key table, handed to its groups (lib/keys/chatKeys may import none of it). */
const LISTS = { go: GO_KEYS, split: SPLIT_SHORTCUTS, calendar: calendarShortcutRows, words: chordWords }

const SHORTCUT_GROUP_KEYS: Record<string, string> = {
  Everywhere: "shortcutGroupEverywhere",
  "Go to": "shortcutGroupGoTo",
  Conversation: "shortcutGroupConversation",
  "Lists and boards": "shortcutGroupListsAndBoards",
  "Split view": "shortcutGroupSplitView",
  Composer: "shortcutGroupComposer",
  Calendar: "calendar",
}

const SHORTCUT_DOES_KEYS: Record<string, string> = {
  "Search or ask": "searchOrAsk",
  "Ask OneCamp AI": "askOneCampAI",
  "New message": "newMessage",
  "This list": "shortcutThisList",
  Search: "search",
  "Toggle the sidebar": "shortcutToggleSidebar",
  "Close or open the right panel": "shortcutToggleRightPanel",
  "Set your status": "setYourStatus",
  Preferences: "shortcutPreferences",
  "Next part of the page": "shortcutNextPagePart",
  "Previous part of the page": "shortcutPreviousPagePart",
  "Back in history": "shortcutBackInHistory",
  "Forward in history": "shortcutForwardInHistory",
  Home: "home",
  "Direct messages": "directMessages",
  Threads: "threads",
  Channels: "channels",
  Inbox: "inbox",
  "Unread only": "unreadOnly",
  "People and teams": "peopleAndTeams",
  Later: "later",
  "Previous conversation": "shortcutPreviousConversation",
  "Next conversation": "shortcutNextConversation",
  "Previous unread conversation": "shortcutPreviousUnreadConversation",
  "Next unread conversation": "shortcutNextUnreadConversation",
  "Conversation details": "shortcutConversationDetails",
  "Search in this conversation": "shortcutSearchInConversation",
  "Upload a file": "uploadAFile",
  "Start or join a huddle": "shortcutStartOrJoinHuddle",
  "Mark this conversation read": "shortcutMarkConversationRead",
  "Mark all read": "markAllRead",
  "React to the last message": "shortcutReactLastMessage",
  Mail: "mail",
  Docs: "docs",
  Projects: "projects",
  Calendar: "calendar",
  "Move down or up a list or a board's column": "listMove",
  "The next column on a board": "listNextColumn",
  "Open the task. J and K then move from task to task": "listOpenTask",
  "Select it. Shift + J / K, or Shift-click, selects a run; Ctrl/⌘-click picks": "listSelect",
  "Move it one place in a project's manual order": "listManualOrder",
  "Clear the selection, or close the peek": "listClearSelection",
  "Open it side by side": "splitOpenItSideBySide",
  "Open this page side by side": "openThisPageSideBy",
  "Go to the first, second, third or fourth view, left to right (while views are side by side)": "splitGoToFirstView",
  "Go to the previous or next view": "splitPreviousNextView",
  "Move this view left or right": "splitMoveView",
  "Even out the views' widths": "evenOutTheViewsWidths",
  "Focus: this view alone, and back": "splitFocusView",
  "Full screen, and back": "splitFullScreen",
  "Swap this side view with the main one": "splitSwapView",
  "Close this side view": "splitCloseSideView",
  "Next day, week or month": "calendarNextPeriod",
  "Previous day, week or month": "calendarPreviousPeriod",
  Today: "today",
  "Go to a date": "goToADate",
  "Day view": "calendarDayView",
  "Week view": "calendarWeekView",
  "Month view": "calendarMonthView",
  Agenda: "calendarAgendaView",
  "Custom view": "customView",
  "Year view": "calendarYearView",
  "New event": "newEvent2",
  "Open the selected event": "calendarOpenSelected",
  "Duplicate the selected event": "calendarDuplicateSelected",
  "Delete the selected event": "calendarDeleteSelected",
  "Undo the last move": "calendarUndoLastMove",
  Refresh: "refresh",
  "Search events": "searchEvents",
  "Save the event you're editing": "calendarSaveEditing",
  "Move the focused event 15 minutes": "calendarMove15Minutes",
  "Move the focused event a day": "calendarMoveDay",
  "Make the focused event shorter or longer": "calendarResizeEvent",
  Send: "send",
  "A new line": "shortcutNewLine",
  Bold: "shortcutBold",
  Italic: "shortcutItalic",
  "Link the selected text": "shortcutLinkSelectedText",
  "Apply Markdown formatting": "shortcutApplyMarkdown",
  "Code block": "codeBlock",
  "Mention someone": "mentionSomeone",
}

const SHORTCUT_NOTE_KEYS: Record<string, string> = {
  "OneCamp's own key: Slack's Ctrl/⌘ + J (the newest unread) is its desktop app's alone.": "shortcutAiNote",
  "In the Inbox, all of it; elsewhere every channel and direct message, as in Slack.": "shortcutReadAllNote",
  "As in Slack. Ctrl/⌘ + U underlines.": "shortcutLinkSelectedTextNote",
  "Formats the Markdown in the box, or in the text chosen.": "shortcutApplyMarkdownNote",
  "Slack's snippet key: OneCamp has no snippets, and a code block is the nearest.": "shortcutCodeBlockNote",
}

/** One piece of a written shortcut: a key, or a word between keys ("then", "or", "click"). */
export type Piece = { key: string } | { word: string }

/** A written shortcut as keys and words: "Ctrl + Alt + S" is three keys, a lower-case word a word, a slash alone a key. */
export function pieces(keys: string, mac: boolean): Piece[] {
  const out: Piece[] = []
  let afterPlus = false
  for (const raw of keys.replace(/[()]/g, " ").split(/\s+/).filter(Boolean)) {
    if (raw === "+") {
      afterPlus = true
      continue
    }
    // A "/" after "+" is the slash key (Ctrl/⌘ + /), and so is a slash alone
    // (the calendar's search); between keys it says "or".
    if ((raw === "/" && !afterPlus && keys.trim() !== "/") || /^[a-z]+$/.test(raw)) out.push({ word: raw })
    else out.push({ key: raw === "Ctrl/⌘" ? (mac ? "⌘" : "Ctrl") : raw })
    afterPlus = false
  }
  return out
}

/**
 * The combinations with a modifier a row lists, as normalised names, to light
 * the row when pressed (a single key goes into the filter).
 */
export function combosOf(keys: string): string[][] {
  const combos: string[][] = []
  for (const alt of keys.replace(/[()]/g, " ").split(/\s+or\s+/)) {
    if (/\bthen\b|click/.test(alt)) continue
    const parts = alt.split(/\s+\+\s+/).map((p) => p.trim()).filter(Boolean)
    if (parts.length < 2) continue
    const last = parts.pop()!
    // "Ctrl + Alt + 1 / 2 / 3" is three combinations; "Ctrl/⌘ + /" is the slash key.
    for (const finalKey of last === "/" ? ["/"] : last.split(/\s*\/\s*/).filter(Boolean)) {
      combos.push([...parts, finalKey].map((p) => (p === "Ctrl/⌘" ? "mod" : p.toLowerCase())))
    }
  }
  return combos
}

/** What a key event presses, in combosOf's names. */
export function pressedOf(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">): string[] {
  const names: string[] = []
  if (e.ctrlKey) names.push("ctrl")
  if (e.metaKey) names.push("⌘")
  if (e.altKey) names.push("alt")
  if (e.shiftKey) names.push("shift")
  names.push(e.key.toLowerCase())
  return names
}

const MODS = ["ctrl", "⌘", "alt", "shift"]

/** Whether a combination was pressed: every key in it, and no modifier outside it. "mod" is Ctrl or ⌘. */
export function pressedMatches(combo: string[], pressed: string[]): boolean {
  const usesMod = combo.includes("mod")
  for (const k of combo) {
    if (k === "mod") {
      if (!pressed.includes("ctrl") && !pressed.includes("⌘")) return false
    } else if (!pressed.includes(k)) return false
  }
  for (const p of pressed) {
    if (!MODS.includes(p) || combo.includes(p)) continue
    if (usesMod && (p === "ctrl" || p === "⌘")) continue
    return false
  }
  return true
}

function Keys({ keys, mac, hit }: { keys: string; mac: boolean; hit: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {pieces(keys, mac).map((p, i) =>
        "key" in p ? (
          <kbd key={i} className={cn("kbd", hit && "kbd-hit")}>
            {p.key}
          </kbd>
        ) : (
          <span key={i} className="text-3xs text-ink-3">
            {p.word}
          </span>
        ),
      )}
    </span>
  )
}

const noGroups: ReturnType<typeof pageGroups> = []

/**
 * The keys, behind ? and F1 (not typing), ⌘/ and the palette (shell §K, M7).
 * The filter narrows by what a key does or by its keys. A listed combination
 * pressed while open lights its row, without doing it.
 */
export function ShortcutsDialog() {
    const { t: i18nT } = useTranslation();
  
  const [open, setOpen] = React.useState(false)
  // The app's key table (lib/keys/chatKeys) loads off the shell's path with the list's groups; the list reads it once open.
  // A list's keys (lib/listKeys listShortcuts) come with it: its own rows are the shell's, and the Work Commands' rows
  // their words' (lib/work/workWords), which are the surfaces' that show words and never the shell's (linear-27). A
  // page's group of the commands (lib/shortcuts/pageGroups commands: the open task's) has its rows made from them too.
  // The words come through the keys' chunk (lib/work/listCommands loadWords), as every surface's do: one table for both.
  const [keys, setKeys] = React.useState<{ table: typeof import("@/lib/keys/chatKeys"); list: ShortcutRow[]; words: typeof import("@/lib/work/workWords") }>()
  React.useEffect(() => {
    if (open)
      void Promise.all([loadKeys(), import("@/lib/work/listCommands").then((code) => code.loadWords())]).then(([table, words]) =>
        setKeys({ table, list: listShortcuts(words.commandShortcutRows("list", "toolbar")), words }),
      )
  }, [open])
  const [filter, setFilter] = React.useState("")
  const [hit, setHit] = React.useState<{ id: string; n: number } | null>(null)
  const filterRef = React.useRef<HTMLInputElement>(null)
  const ai = useAIAvailable()
  const [mac, setMac] = React.useState(false)
  React.useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent))
  }, [])

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A key something took already stays its own: a doc's ⌘/ is its block menu.
      if (e.defaultPrevented) return
      const slash = e.key === "/" && (e.ctrlKey || e.metaKey) && !e.altKey
      const bare = !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target)
      if (slash || (bare && (e.key === "?" || e.key === "F1"))) {
        e.preventDefault()
        setOpen(true)
      }
    }
    const onOpen = () => setOpen(true)
    document.addEventListener("keydown", onKey)
    window.addEventListener(EVENT, onOpen)
    return () => {
      document.removeEventListener("keydown", onKey)
      window.removeEventListener(EVENT, onOpen)
    }
  }, [])

  const onCalendar = usePathname() === app_calendar_path
  // A page's keys that come while the list is open (a table's lazy chunk) join it.
  const follow = React.useCallback((f: () => void) => (open ? subscribePageGroups(f) : () => {}), [open])
  const page = React.useSyncExternalStore(follow, () => (open ? pageGroups() : noGroups), () => noGroups)
  const groups = React.useMemo(
    () => [
      ...page.map((g) => ({ title: g.title, rows: g.commands ? (keys?.words.commandShortcutRows(...g.commands) ?? []) : g.rows, page: true })),
      ...(keys?.table.shortcutGroups({ ai, calendar: onCalendar, lists: { ...LISTS, list: keys.list } }) ?? []),
    ],
    [ai, onCalendar, keys, page],
  )

  // Live keys: while the list is open, a listed combination lights its row and
  // goes no further, so ⌘K finds "Search or ask" rather than opening the palette.
  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey || e.altKey)) return
      if (["Control", "Meta", "Alt", "Shift"].includes(e.key)) return
      const pressed = pressedOf(e)
      for (const g of groups) {
        for (const r of g.rows) {
          if (combosOf(r.keys).some((c) => pressedMatches(c, pressed))) {
            e.preventDefault()
            e.stopPropagation()
            setFilter("")
            setHit((h) => ({ id: `${g.title}:${r.does}`, n: (h?.n ?? 0) + 1 }))
            return
          }
        }
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, groups])

  React.useEffect(() => {
    if (!hit) return
    const row = Array.from(document.querySelectorAll<HTMLElement>("[data-shortcut-row]")).find((el) => el.dataset.shortcutRow === hit.id)
    row?.scrollIntoView?.({ block: "nearest" })
  }, [hit])

  const q = filter.trim().toLowerCase()
  const localized = groups.map((g) => ({
    ...g,
    rows: g.rows.map((r) => {
      const doesKey = SHORTCUT_DOES_KEYS[r.does]
      const note = "note" in r ? r.note : undefined
      const noteKey = note ? SHORTCUT_NOTE_KEYS[note] : undefined
      return {
        keys: r.keys,
        does: r.does,
        ...(note ? { note } : {}),
        shownDoes: doesKey ? i18nT(doesKey, { defaultValue: r.does }) : r.does,
        shownNote: noteKey && note ? i18nT(noteKey, { defaultValue: note }) : note,
      }
    }),
  }))
  const shown = localized
    .map((g) => ({
      ...g,
      rows: q ? g.rows.filter((r) => r.shownDoes.toLowerCase().includes(q) || r.keys.toLowerCase().includes(q) || pieces(r.keys, mac).some((p) => "key" in p && p.key.toLowerCase() === q)) : g.rows,
    }))
    .filter((g) => g.rows.length > 0)

  // Two columns: the first holds a page's own, Everywhere, Go to and Calendar, the second the rest.
  const first = (g: (typeof shown)[number]) => "page" in g || g.title === "Everywhere" || g.title === "Go to" || g.title === "Calendar"
  const columns = [shown.filter(first), shown.filter((g) => !first(g))].filter((c) => c.length > 0)

  const section = (g: (typeof shown)[number]) => (
    <section key={g.title} data-shortcut-group={g.title}>
      {/* As the palette titles its groups: sentence case, quiet. */}
      <h3 className="flex h-8 items-end pb-1.5 text-2xs font-medium text-ink-3">
        {SHORTCUT_GROUP_KEYS[g.title] ? i18nT(SHORTCUT_GROUP_KEYS[g.title], { defaultValue: g.title }) : g.title}
      </h3>
      <ul>
        {g.rows.map((r) => {
          const id = `${g.title}:${r.does}`
          const lit = hit?.id === id
          return (
            <li
              key={id}
              data-shortcut-row={id}
              data-hit={lit || undefined}
              className={cn("flex min-h-8 border-b border-line py-1 text-sm", lit ? "text-foreground" : "text-ink-2")}
            >
              <span>{r.shownDoes}{r.shownNote && <small>{r.shownNote}</small>}</span>
              <Keys key={lit ? hit.n : 0} keys={r.keys} mac={mac} hit={lit} />
            </li>
          )
        })}
      </ul>
    </section>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) {
          setFilter("")
          setHit(null)
        }
      }}
    >
      <DialogContent
        data-shortcuts-dialog=""
        // The header and the filter stay; the list scrolls under them, faded at
        // its ends with room after its last row, never cut through a key
        // (DESIGN-BUILD-18, 25 Oct).
        className="max-h-[85dvh] max-w-[720px] grid-rows-[auto_auto_minmax(0,1fr)] gap-0 overflow-hidden bg-pop p-0 shadow-e4"
        onOpenAutoFocus={(e) => {
          // The filter, never the close button: focus on the x opened the list
          // with an orange box on it.
          e.preventDefault()
          filterRef.current?.focus({ preventScroll: true })
        }}
      >
        <DialogHeader className="px-5 pb-3 pt-5 text-left">
          <DialogTitle className="text-title-3 font-semibold">{i18nT("keyboardShortcuts")}</DialogTitle>
          <DialogDescription className="text-xs text-ink-2">{i18nT("onAMacCtrlIs")}</DialogDescription>
        </DialogHeader>
        <label className="mx-5 mb-2 flex h-8 items-center gap-2 rounded-md bg-raised px-2.5 shadow-e1 focus-within:focus-halo">
          <Search className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
          <input
            ref={filterRef}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setHit(null)
            }}
            placeholder={i18nT("filterShortcuts")}
            aria-label={i18nT("filterShortcuts")}
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-ink-3"
          />
        </label>
        <div data-shortcut-columns="" data-edge-fade="block" className="grid min-h-0 grid-cols-1 content-start gap-x-8 overflow-y-auto overscroll-contain px-5 pb-8 pt-1 md:grid-cols-2">
          {shown.length === 0 ? (
            <p className="py-6 text-sm text-ink-3 md:col-span-2">{i18nT("noShortcutMatches")}{filter.trim()}”.</p>
          ) : (
            columns.map((col, i) => <div key={i}>{col.map(section)}</div>)
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
