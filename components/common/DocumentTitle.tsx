"use client"

import { useEffect, useMemo, useSyncExternalStore } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { useSelector } from "react-redux"
import type { RootState } from "@/store/store"
import { pageTitle, type TitleLookups } from "@/lib/utils/pageTitle"
import { usePageNameFor } from "@/lib/utils/pageName"
import { userDisplayName } from "@/lib/utils/userDisplayName"
import { useTranslation } from "@/lib/utils/i18n"
import { placeForLocation } from "@/lib/adminSections"

const byId = <T,>(items: T[] | undefined, id: (t: T) => string | undefined, name: (t: T) => string | undefined) => {
  const out: Record<string, string> = {}
  for (const t of items || []) {
    const k = t && id(t)
    const v = t && name(t)
    if (k && v) out[k] = v
  }
  return out
}

/** A name a page gives itself while it shows (the 404), over what its address says. */
let named: string | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Names the tab for as long as the calling page is on screen. */
export function useTabName(label: string) {
  useEffect(() => {
    named = label
    tell()
    return () => {
      if (named === label) {
        named = null
        tell()
      }
    }
  }, [label])
}

/**
 * Keeps the tab title equal to the page and what is waiting; see pageTitle.
 * It reads the address's ?tab= (an admin section), so it sits under Suspense.
 */
export function DocumentTitle() {
  const pathname = usePathname()
  const tab = useSearchParams()?.get("tab") ?? null
  const label = useSyncExternalStore(subscribe, () => named, () => null)
  const sidebar = useSelector((s: RootState) => s.users.userSidebar)
  const { t: i18nT } = useTranslation()

  const lookups = useMemo<TitleLookups>(() => {
    const people: Record<string, string> = {}
    for (const chat of sidebar.userChats || []) {
      for (const p of chat?.dm_participants || []) {
        const name = userDisplayName(p)
        if (p?.user_uuid && name) people[p.user_uuid] = name
      }
    }
    return {
      channels: byId(sidebar.userChannels, (c) => c.ch_uuid, (c) => c.ch_name),
      projects: byId(sidebar.userProjects, (p) => p.project_uuid, (p) => p.project_name),
      teams: byId(sidebar.userTeams, (t) => t.team_uuid, (t) => t.team_name),
      docs: byId(sidebar.userDocs, (d) => d.doc_uuid, (d) => d.doc_title),
      boards: byId(sidebar.userBoards, (b) => b.board_uuid, (b) => b.board_title),
      people,
    }
  }, [sidebar])

  const unread =
    (sidebar.totalUnreadActivityCount || 0) +
    (sidebar.userChats || []).reduce((n, c) => n + (c?.dm_unread || 0), 0)

  // A page the sidebar can't name names itself (a task, a goal).
  const own = usePageNameFor(pathname || "")
  const place = placeForLocation(pathname || "", tab)
  const placeLabel = place?.labelKey ? i18nT(place.labelKey, { defaultValue: place.label }) : place?.label
  const title = pageTitle(
    pathname || "",
    own ? { ...lookups, own } : lookups,
    unread,
    { tab, label, placeLabel },
    {
      sections: {
        home: i18nT("home"),
        channel: i18nT("channels"),
        chat: i18nT("dMs"),
        inbox: i18nT("inbox"),
        mail: i18nT("mail"),
        myTask: i18nT("myTasks"),
        task: i18nT("task"),
        later: i18nT("later"),
        doc: i18nT("docs"),
        board: i18nT("whiteboardsNav"),
        project: i18nT("project"),
        team: i18nT("team"),
        calendar: i18nT("calendar"),
        goals: i18nT("goals"),
        tables: i18nT("tables"),
        templates: i18nT("templates"),
        search: i18nT("search"),
        settings: i18nT("settings"),
        admin: i18nT("admin"),
        user: i18nT("profile"),
        profile: i18nT("profile"),
        posts: i18nT("yourPosts"),
        recordings: i18nT("meetingNotesNav"),
        meet: i18nT("pageTitleMeeting"),
      },
      subpages: { "calendar/booking": i18nT("bookingPages") },
      groupChat: i18nT("groupChat"),
      settingsSuffix: i18nT("settings"),
    },
  )

  // Next applies the route's static metadata title after hydration, and on a
  // full page load streams that <title> into <body>, not <head>. So the title
  // is held: set it, and set it again whenever the <title> element changes or
  // is replaced. It writes only when the value differs, so it cannot loop.
  useEffect(() => {
    let watched: Element | null = null
    const onTitle = new MutationObserver(() => hold())
    const watch = () => {
      const el = document.querySelector("title")
      if (el && el !== watched) {
        onTitle.disconnect()
        onTitle.observe(el, { subtree: true, childList: true, characterData: true })
        watched = el
      }
    }
    const hold = () => {
      watch()
      if (document.title !== title) document.title = title
    }
    hold()
    // A new <title> can be inserted at the top of <head> or <body>.
    const onInsert = new MutationObserver(() => hold())
    onInsert.observe(document.head, { childList: true })
    onInsert.observe(document.body, { childList: true })
    return () => {
      onTitle.disconnect()
      onInsert.disconnect()
    }
  }, [title])

  return null
}
