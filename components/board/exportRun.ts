import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import type { ExportElement } from "@/lib/board/exportBoard"
import type { useToast } from "@/hooks/use-toast"
import { urlToDataURL } from "@/lib/utils/file/urlToDataURL"
import { downloadFile, exportFileName } from "@/lib/export/download"
import { EXPORT_FAILED, EXPORT_REFUSED_TITLE, recordBoardExport, type BoardExportFormat } from "@/components/board/exportRecord"

// What both export paths run, the Export dialog (./boardExport) and Ctrl or Cmd+S (./exportRecord), in a module
// of its own: the key, which rides in Excalidraw's lazy chunk wherever a board's canvas draws (a call's stage, a
// guest's viewer), loads only this. Loading the dialog's module there would carry the dialog's chunks to each
// of those places (main's ruling, 2 Nov).

/**
 * The board as an .excalidraw file named after it ("Board" when no name is
 * known), its pictures read into it so it opens anywhere. What's said of it.
 */
export async function saveBoardFile(
  api: ExcalidrawImperativeAPI,
  title: string,
  t?: (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string,
): Promise<string> {
  const say = (
    key: string,
    english: string,
    values: { value0?: string | number; value1?: string | number } = {},
  ) => (typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english)
  const name = exportFileName(title || say("board", "Board"))
  const elements = api.getSceneElements() as unknown as ExportElement[]
  const excalidraw = await import("@excalidraw/excalidraw")
  const files: Record<string, unknown> = {}
  const used = new Set(elements.map((e) => (e as { fileId?: string }).fileId).filter(Boolean))
  let missing = 0
  for (const [id, f] of Object.entries(api.getFiles())) {
    if (!used.has(id)) continue
    const dataURL = await urlToDataURL(String((f as { dataURL?: string }).dataURL ?? ""))
    if (dataURL) files[id] = { ...(f as object), dataURL }
    else missing++
  }
  const json = excalidraw.serializeAsJSON(api.getSceneElements(), api.getAppState(), files as never, "local")
  downloadFile(`${name}.excalidraw`, json, "application/vnd.excalidraw+json")
  const file = `${name}.excalidraw`
  if (missing > 0) {
    return missing === 1
      ? say("exportSavedFileMissingOne", "Saved as {{value0}}, without 1 picture that couldn't be read", { value0: file })
      : say(
          "exportSavedFileMissingMany",
          `Saved as ${file}, without ${missing} pictures that couldn't be read`,
          { value0: file, value1: missing },
        )
  }
  return say("exportSavedFile", "Saved as {{value0}}", { value0: file })
}

/**
 * An export told to the admin log (./exportRecord), then made and said: the
 * Export dialog's and Ctrl or Cmd+S's alike. The tell comes first, so an
 * export the log refuses (too many in a few minutes) or can't be reached for
 * is never made, and says why (V-363); a file that then fails to be made
 * leaves its tell in the log, which over-tells rather than under-tells. A
 * picture is told at its own dialog's PNG or SVG instead. `made` runs before
 * the toast. Whether it was made.
 */
export async function runBoardExport({
  format,
  make,
  boardId,
  toast,
  made,
  t,
}: {
  format: BoardExportFormat
  make: () => Promise<string | null>
  boardId: string
  toast: ReturnType<typeof useToast>["toast"]
  made?: () => void
  t?: (key: string, options?: { defaultValue?: string }) => string
}): Promise<boolean> {
  const say = (key: string, english: string) => (typeof t === "function" ? t(key, { defaultValue: english }) : english)
  if (format !== "picture") {
    try {
      await recordBoardExport(boardId, format, t)
    } catch (err) {
      toast({ variant: "destructive", title: say("boardExportRefusedTitle", EXPORT_REFUSED_TITLE), description: (err as Error).message })
      return false
    }
  }
  try {
    const said = await make()
    made?.()
    if (said) toast({ title: said })
    return true
  } catch {
    toast({
      variant: "destructive",
      title: say("boardExportFailedTitle", EXPORT_FAILED.title),
      description: say("boardExportFailedDesc", EXPORT_FAILED.description),
    })
    return false
  }
}
