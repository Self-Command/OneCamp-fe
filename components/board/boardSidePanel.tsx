"use client"

// The board's side panel (Find and replace, Frames, Filter by tag, Add from OneCamp): a sheet on a phone, a panel
// floating at the board's right on a computer. Its name heads it, and what it does sits in a footer pinned under its
// one scroller, so however long the list above grows, the actions stay in sight (and in a thumb's reach on a phone:
// the owner's overlay rule, 18 Oct).
// Each panel's code is a chunk of its own, so the board's tools draw its frame at once (boardSideFrame, V-195): a tap
// that waits on that code raises the sheet with the panel's name and shape, never a blank board, and the panel then
// fills that same frame, so the sheet rises once. Loaded with the board's tools, never with the board's first paint;
// and with a board's slides (boardSlides), whose chunk reaches no shared core, so the frame, which reads lazyPanel,
// is a file of its own.

import * as React from "react"
import { createPortal } from "react-dom"
import { Drawer, DrawerContent, DrawerTitle, type SheetDetent } from "@/components/ui/drawer"
import { useSheetMode } from "@/components/ui/overlayMode"
import { Button } from "@/components/ui/button"
import { X } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"
import { useTranslation } from "@/lib/utils/i18n"

/** What a panel marks itself with (data-frames-panel, data-tag-filter): on the sheet, or on the panel. */
type Marks = { [mark: `data-${string}`]: string }

/** A side panel's name, close and height, and its marks: its own, and its frame's before its code has come. */
export type SideWords = {
  /** Its heading, and its name to a screen reader. */
  name: string
  /** The catalog key for `name`. */
  nameKey?: string
  /** The computer's close button's name ("Close frames"). A sheet closes by its grabber, its scrim or Escape. */
  closeLabel: string
  /** The catalog key for `closeLabel`. */
  closeKey?: string
  /** The sheet's height: half for a long list, medium to fit what it holds. */
  detent?: SheetDetent
} & Marks

/** The board's side panels, as one place says them: each panel's own words and its frame's (boardWorkbench). */
export const SIDE_PANELS: Record<"find" | "frames" | "tagFilter" | "addWork" | "slides" | "layers", (editable?: boolean) => SideWords> = {
  // A board's layers (miro-03, components/board/layersPanel): a read-only list for those who can't edit.
  layers: () => ({ name: "Layers", nameKey: "layers", closeLabel: "Close layers", closeKey: "panelCloseLayers", detent: "half", "data-layers-panel": "" }),
  find: (editable) => ({
    name: editable ? "Find and replace" : "Find on board",
    nameKey: editable ? "findAndReplace" : "findOnBoard",
    closeLabel: "Close find",
    closeKey: "closeFind",
    detent: "half",
    "data-board-find": "",
  }),
  frames: () => ({ name: "Frames", nameKey: "frames", closeLabel: "Close frames", closeKey: "panelCloseFrames", "data-frames-panel": "" }),
  tagFilter: () => ({ name: "Filter by tag", nameKey: "filterByTag", closeLabel: "Close Filter by tag", closeKey: "panelCloseFilterByTag", detent: "medium", "data-tag-filter": "" }),
  addWork: () => ({ name: "Add from OneCamp", nameKey: "addFromOneCamp", closeLabel: "Close Add from OneCamp", closeKey: "panelCloseAddFromOneCamp", detent: "half", "data-add-work": "" }),
  // A board's frames as slides, while presenting or following (components/board/boardSlides).
  slides: () => ({ name: "Slides", nameKey: "slides", closeLabel: "Close slides", closeKey: "panelCloseSlides", detent: "half", "data-slides-outline": "" }),
}

/**
 * A frame's hold on the panel in it: the frame's foot, where the panel's footer goes, and how the panel says what the
 * frame shows of it: a footer or none, its count, and the sheet's height while it holds more than its words say.
 */
export type Said = { footer: boolean; count?: number; detent?: SheetDetent }
type Host = { foot: HTMLElement | null; say: (said: Said) => void }

export const InFrame = React.createContext<Host | null>(null)

type Shell = SideWords & {
  /** How many it lists, beside its name on a computer. */
  count?: number
  /** Its foot, pinned under the scroller; none, and there's no footer. */
  foot?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}

/** The side panel's shell: a panel's own (BoardSidePanel) or the frame its code comes into (BoardSideFrame). */
export function SideShell({ name, nameKey, closeLabel, closeKey, count, foot, detent = "half", onClose, children, ...marks }: Shell) {
  const { t: i18nT } = useTranslation()
  const shownName = nameKey ? i18nT(nameKey, { defaultValue: name }) : name
  const shownClose = closeKey ? i18nT(closeKey, { defaultValue: closeLabel }) : closeLabel
  const sheet = useSheetMode()

  if (sheet) {
    return (
      <Drawer open onOpenChange={(o) => !o && onClose()} detent={detent}>
        <DrawerContent {...marks} header={<DrawerTitle asChild><p className="text-heading text-ink">{shownName}</p></DrawerTitle>} footer={foot || undefined}>
          <div className={cn("px-2", foot ? "pb-2" : "pb-6")}>{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <aside
      aria-label={shownName}
      {...marks}
      data-board-chrome=""
      // Over the canvas's right: a slide shown on the board moves beside it (presentFrame's BOARD_SIDES).
      data-board-side=""
      className="content-float pointer-events-auto absolute right-3 top-16 z-30 flex max-h-[calc(100%-9rem)] w-[300px] flex-col rounded-xl bg-pop shadow-e3"
    >
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line pl-3.5 pr-1.5">
        <p className="flex-1 text-heading text-ink">{shownName}</p>
        {count !== undefined && count > 0 && <span className="text-meta tabular-nums text-ink-3">{count}</span>}
        <Button variant="ghost" size="icon" aria-label={shownClose} onClick={onClose}>
          <X />
        </Button>
      </header>
      <div className={cn("min-h-0 flex-1 overflow-y-auto p-1.5", !foot && "pb-3")}>{children}</div>
      {foot && (
        <div data-board-panel-footer="" className="shrink-0 border-t border-line px-3 py-2.5">
          {foot}
        </div>
      )}
    </aside>
  )
}

export function BoardSidePanel({
  count,
  footer,
  children,
  ...words
}: SideWords & {
  /** How many it lists, beside its name on a computer. */
  count?: number
  /**
   * Its actions, pinned under the scroller: told whether they're on a phone's sheet, where buttons are full-size.
   * Nothing given, or nothing returned, and there's no footer.
   */
  footer?: (sheet: boolean) => React.ReactNode
  onClose: () => void
  children: React.ReactNode
}) {
  const host = React.useContext(InFrame)
  const sheet = useSheetMode()
  const foot = footer?.(sheet)
  if (host) return <FillsFrame host={host} foot={foot} count={count} detent={words.detent}>{children}</FillsFrame>
  return (
    <SideShell {...words} count={count} foot={foot}>
      {children}
    </SideShell>
  )
}

/**
 * A panel in its frame: what it holds, in place in the frame's scroller; its footer, in the frame's foot, still the
 * panel's own (a portal), so a field there keeps its words and its focus as the panel draws again.
 */
function FillsFrame({ host, foot, count, detent, children }: { host: Host; foot: React.ReactNode; count?: number; detent?: SheetDetent; children: React.ReactNode }) {
  const { say } = host
  const footer = !!foot
  React.useLayoutEffect(() => say({ footer, count, detent }), [say, footer, count, detent])
  return (
    <>
      {children}
      {foot && host.foot ? createPortal(foot, host.foot) : null}
    </>
  )
}
