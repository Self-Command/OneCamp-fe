"use client"
import { useTranslation } from "@/lib/utils/i18n";

// A board's exports and its file in (miro-36), loaded when More › Export… or
// More › Open a board file… is pressed:
// - a PDF, one page per frame in the Frames panel's order (the whole board on
//   one page when it has none), through the browser's print dialog, as a
//   doc's PDF is (lib/export/print), drawn by Excalidraw's own SVG export;
// - the notes as CSV for a spreadsheet (lib/board/exportBoard);
// - the board as an .excalidraw file, its pictures inside it, which opens
//   here or in Excalidraw;
// - a picture of it, through Excalidraw's own dialog;
// - an .excalidraw file laid on the board, as one undo step
//   (boardOps.addCopies); its pictures are kept as the board's own as a
//   pasted one is (the canvas uploads a picture new to the board).
// Nothing goes through a server but the pictures read back for the file.

import * as React from "react"
import type { HocuspocusProvider } from "@hocuspocus/provider"
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { useItemLabel } from "@/components/labels/labelData"
import { LabelHeldNote } from "@/components/labels/labelHeldNote"
import { RULE_NO_EXPORT, labelHas } from "@/lib/labels/labelRules"
import { Button } from "@/components/ui/button"
import { addCopies, type SceneElement } from "@/components/board/boardOps"
import { facilitationOf, roundIn } from "@/components/board/facilitationDock"
import { closedVotes, noteRows, notesCsv, pdfFrames, type ExportElement } from "@/lib/board/exportBoard"
import { NOTE_AUTHORS } from "@/lib/board/authors"
import { frameOrderOf } from "@/lib/board/frames"
import { downloadFile, exportFileName } from "@/lib/export/download"
import { printHost } from "@/lib/export/print"
import { prefersReducedMotion } from "@/lib/reducedMotion"
import { useToast } from "@/hooks/use-toast"
import type { BoardExportFormat } from "@/components/board/exportRecord"
import { runBoardExport, saveBoardFile } from "@/components/board/exportRun"
import { cn } from "@/lib/utils/helpers/cn"
import { FileSpreadsheet, FileText, ImageIcon, Layers } from "@/lib/icons"

type Format = BoardExportFormat
type Words = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string
const say = (
  t: Words | undefined,
  key: string,
  english: string,
  values: { value0?: string | number; value1?: string | number } = {},
) => (typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english)

/** The board's own order and votes, from its shared document. */
function shared(provider: HocuspocusProvider) {
  const doc = provider.document
  return {
    frameOrder: frameOrderOf(doc.getMap<unknown>("boardMeta")),
    voting: roundIn(facilitationOf(doc)),
    votes: Array.from(doc.getMap<unknown>("votes").entries()) as [string, unknown][],
    authors: doc.getMap<unknown>(NOTE_AUTHORS),
  }
}

/** Prints each page's SVG, one page each (lib/export/print printHost). */
function printPages(svgs: SVGSVGElement[], title: string) {
  printHost(
    "board",
    (host) => {
      for (const svg of svgs) {
        const page = document.createElement("section")
        svg.removeAttribute("width")
        svg.removeAttribute("height")
        page.appendChild(svg)
        host.appendChild(page)
      }
    },
    "[data-board-print] section{display:flex;align-items:center;justify-content:center;height:calc(100vh - 1px);break-after:page}[data-board-print] section:last-child{break-after:auto}[data-board-print] svg{max-width:100%;max-height:100%}",
    title,
  )
}

export async function exportBoard(
  format: Format,
  api: ExcalidrawImperativeAPI,
  provider: HocuspocusProvider,
  title: string,
  t?: Words,
): Promise<string | null> {
  const elements = api.getSceneElements() as unknown as ExportElement[]
  const defaultTitle = say(t, "board", "Board")
  const name = exportFileName(title || defaultTitle)
  const { frameOrder, voting, votes, authors } = shared(provider)
  if (format === "picture") {
    api.updateScene({ appState: { openDialog: { name: "imageExport" } } as never })
    return null
  }
  if (format === "csv") {
    const live = new Set(elements.map((e) => e.id))
    const counts = closedVotes(voting, votes, live)
    const rows = noteRows(elements, frameOrder, counts, window.location.origin, authors, t)
    downloadFile(`${name}.csv`, notesCsv(rows, counts !== null, t), "text/csv;charset=utf-8")
    return rows.length === 1
      ? say(t, "exportCsvSavedOne", "1 note saved as {{value0}}", { value0: `${name}.csv` })
      : say(t, "exportCsvSavedMany", "{{value0}} notes saved as {{value1}}", { value0: rows.length, value1: `${name}.csv` })
  }
  if (format === "file") return saveBoardFile(api, title, t)
  const excalidraw = await import("@excalidraw/excalidraw")
  // A PDF: each frame a page, in the Frames panel's order.
  const frames = pdfFrames(elements, frameOrder)
  const appState = { ...api.getAppState(), exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: "#ffffff" }
  const svgs: SVGSVGElement[] = []
  for (const frame of frames.length ? frames : [null]) {
    svgs.push(
      await excalidraw.exportToSvg({
        elements: api.getSceneElements(),
        appState: appState as never,
        files: api.getFiles(),
        exportPadding: frame ? 0 : 24,
        ...(frame ? { exportingFrame: frame as never } : {}),
      }),
    )
  }
  printPages(svgs, title || defaultTitle)
  return null
}

/** Lays an .excalidraw file's drawing on the board, where the person is looking, as one undo step. */
export async function openBoardFile(api: ExcalidrawImperativeAPI, file: File): Promise<number> {
  const { loadFromBlob } = await import("@excalidraw/excalidraw")
  const scene = await loadFromBlob(file, null, null)
  const elements = scene.elements.filter((e) => !e.isDeleted) as unknown as SceneElement[]
  const files = Object.values(scene.files ?? {})
  if (files.length > 0) api.addFiles(files)
  return addCopies(api, elements, `file-${Date.now().toString(36)}`, { animate: !prefersReducedMotion() }).length
}

const OPTIONS: {
  id: Format
  label: string
  labelKey?: string
  says: (frames: number, notes: number, t?: Words) => string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  {
    id: "pdf",
    label: "PDF",
    says: (frames, _notes, t) =>
      frames === 0
        ? say(t, "exportPdfWhole", "The whole board on one page.")
        : frames === 1
          ? say(t, "exportPdfOneFrame", "Each frame on a page, in the Frames panel's order (1 page).")
          : say(t, "exportPdfManyFrames", `Each frame on a page, in the Frames panel's order (${frames} pages).`, { value0: frames }),
    icon: FileText,
  },
  {
    id: "csv",
    label: "Notes as CSV",
    labelKey: "exportNotesCsv",
    says: (_, notes, t) =>
      notes === 0
        ? say(t, "exportCsvNone", "No notes on this board yet.")
        : notes === 1
          ? say(t, "exportCsvOneNote", "Words, who wrote them, colours, tags, frames, tasks and closed votes of 1 note, for a spreadsheet.")
          : say(
              t,
              "exportCsvManyNotes",
              `Words, who wrote them, colours, tags, frames, tasks and closed votes of ${notes} notes, for a spreadsheet.`,
              { value0: notes },
            ),
    icon: FileSpreadsheet,
  },
  {
    id: "file",
    label: "Board file (.excalidraw)",
    labelKey: "exportBoardFile",
    says: (_frames, _notes, t) =>
      say(t, "exportFileDesc", "Everything on the board with its pictures, to open here or in Excalidraw."),
    icon: Layers,
  },
  {
    id: "picture",
    label: "Picture",
    labelKey: "exportPicture",
    says: (_frames, _notes, t) => say(t, "exportPictureDesc", "PNG or SVG of the board, or of what is selected."),
    icon: ImageIcon,
  },
]

export default function BoardExport({
  api,
  provider,
  title,
  boardId,
  onClose,
  format: initial = "pdf",
  deck = false,
}: {
  api: ExcalidrawImperativeAPI
  provider: HocuspocusProvider
  title: string
  /** The board, its exports are told under in the admin log. */
  boardId: string
  onClose: () => void
  /** The format chosen as it opens: the deck (Export deck (PDF), claude-boards-09 2) is this export with PDF. */
  format?: Format
  /** Opened as the deck: named so, the frames' PDF chosen; the label rule holds as for any export. */
  deck?: boolean
}) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [format, setFormat] = React.useState<Format>(initial)
  const [busy, setBusy] = React.useState(false)
  // A label that holds exports back (miro-44 L): the server refuses the export's tell in its own words, so no file is
  // made; the dialog says so before anyone tries.
  const label = useItemLabel("board", boardId)
  const held = labelHas(label, RULE_NO_EXPORT)
  const counts = React.useMemo(() => {
    const els = api.getSceneElements() as unknown as ExportElement[]
    return { frames: pdfFrames(els, shared(provider).frameOrder).length, notes: noteRows(els, null, null).length }
  }, [api, provider])

  const run = async () => {
    setBusy(true)
    try {
      await runBoardExport({
        format,
        make: () => exportBoard(format, api, provider, title, i18nT),
        boardId,
        toast,
        made: onClose,
        t: i18nT,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ResponsiveDialog
      title={deck ? i18nT("exportTheDeck") : i18nT("exportThisBoard")}
      description={i18nT("aCopyToKeepOr")}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {i18nT("cancel")}</Button>
          <Button onClick={() => void run()} disabled={held || (format === "csv" && counts.notes === 0)} busy={busy} className="gap-1.5" data-board-export-run="">
            {i18nT("export2")}</Button>
        </>
      }
    >
      {held && label ? <LabelHeldNote label={label} rule={RULE_NO_EXPORT} className="mb-3" /> : null}
      <div role="radiogroup" aria-label={i18nT("format")} className="grid gap-2" data-board-export="">
        {OPTIONS.map((o) => {
          const on = format === o.id
          const Icon = o.icon
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFormat(o.id)}
              className={cn(
                "flex min-h-11 items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-brand/40 bg-brand-muted ring-1 ring-inset ring-brand/30" : "border-line hover:bg-hover",
              )}
            >
              <Icon className={cn("mt-0.5 size-4 shrink-0", on ? "text-brand-text" : "text-ink-3")} />
              <span className="grid gap-0.5">
                <span className="text-ui-sm font-medium text-ink">
                  {o.labelKey ? i18nT(o.labelKey, { defaultValue: o.label }) : o.label}
                </span>
                <span className="text-meta text-ink-3">{o.says(counts.frames, counts.notes, i18nT)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </ResponsiveDialog>
  )
}
