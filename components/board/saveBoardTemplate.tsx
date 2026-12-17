"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Save this board as a template for the workspace (miro-19 3): its notes,
// frames and shapes, listed on the Templates page and in every board's
// template picker under "Your team's". A board's pictures stay with it (their
// files are the board's own), and a note's task stays with the board it was
// made on (lib/board/copyElements, templateElements).

import * as React from "react"
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Loader2 } from "@/lib/icons"
import { useToast } from "@/hooks/use-toast"
import { appMutate } from "@/lib/swrMutate"
import { boardTemplatesKey, publishTemplate } from "@/services/marketplaceService"
import { saidHere } from "@/lib/http/saidHere"
import { templateElements, type CopyableElement } from "@/lib/board/copyElements"
import { outwardNow, outwardScene } from "@/lib/board/sceneOut"
import { heldNoteCount } from "@/lib/board/privateNotes"
import { BOARD_TEMPLATE_MAX_BYTES, boardTemplatePayload } from "@/lib/board/teamTemplates"

const kb = (bytes: number) => `${Math.ceil(bytes / 1024).toLocaleString()} KB`

export default function SaveBoardTemplate({ api, title, onClose }: { api: ExcalidrawImperativeAPI; title: string; onClose: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [name, setName] = React.useState(title.trim() || i18nT("untitledBoard"))
  const [description, setDescription] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  // The board as it is when the dialog opens, as it may leave this tab (lib/board/sceneOut: a note held in private
  // mode stays out). While a round's private mode is still coming, it is read once that code is in.
  const [scene, setScene] = React.useState(() => outwardNow<CopyableElement>(api))
  React.useEffect(() => {
    if (scene) return
    outwardScene<CopyableElement>(api).then(setScene, () => setError(i18nT("boardCouldntBeRead")))
  }, [api, scene])
  const elements = React.useMemo(() => templateElements(scene ?? []), [scene])
  const pictures = !!scene?.some((e) => e.type === "image" && !e.isDeleted)
  // Held notes stay out of the template; the count says so, as Make tasks does.
  const held = scene ? heldNoteCount(scene) : 0
  const heldLine = held > 0
    ? i18nT(held === 1 ? "boardPrivateNoteStays" : "boardPrivateNotesStay", {
        defaultValue: ` ${held.toLocaleString()} private ${held === 1 ? "note stays" : "notes stay"} out until the round ends.`,
        value0: held.toLocaleString(),
      })
    : ""
  // What the board weighs is read once; a name typed adds only its own bytes
  // (the payload with an empty title, its two quotes taken back).
  const boardBytes = React.useMemo(() => boardTemplatePayload("", elements).bytes - 2, [elements])
  const bytes = boardBytes + new TextEncoder().encode(JSON.stringify(name.trim())).length
  const tooBig = bytes > BOARD_TEMPLATE_MAX_BYTES
  const ready = !busy && !!name.trim() && elements.length > 0 && !tooBig

  const save = async () => {
    if (!ready) return
    setBusy(true)
    setError("")
    try {
      await publishTemplate({ kind: "board", name: name.trim(), description: description.trim(), payload: boardTemplatePayload(name, elements).payload })
      // Every picker and the Templates page list it at once.
      void appMutate(boardTemplatesKey)
      toast({ title: i18nT("savedToTemplates"), description: i18nT("anyoneInTheWorkspaceCan") })
      onClose()
    } catch (err) {
      setError(saidHere(err, i18nT("theTemplateCouldnTBe")))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ResponsiveDialog
      title={i18nT("saveAsATemplate")}
      description={i18nT("theBoardSNotesFrames")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {i18nT("cancel")}</Button>
          <Button onClick={() => void save()} disabled={!ready} className="gap-1.5" data-save-board-template="">
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {i18nT("saveTemplate")}</Button>
        </>
      }
    >
      <div className="grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-ui-sm font-medium text-ink">{i18nT("name")}</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} aria-label={i18nT("templateName")} />
        </label>
        <label className="grid gap-1.5">
          <span className="text-ui-sm font-medium text-ink">{i18nT("whatItSFor")}</span>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={3} aria-label={i18nT("whatItSFor")} placeholder={i18nT("aRetroForTheEnd")} />
        </label>
        <p className="text-ui-sm text-ink-3" data-template-contents="">
          {!scene
            ? i18nT("readingTheBoard")
            : elements.length === 0
            ? i18nT("thereSNothingOnThe", { value0: (heldLine) })
            : i18nT("fromTheBoard", { value0: (elements.length.toLocaleString()), value1: ((elements.length === 1 ? i18nT("fromTheBoardThing") : i18nT("fromTheBoardThings"))), value2: ((pictures ? i18nT("fromTheBoardPicturesStayWithThe") : "")), value3: (heldLine) })}
        </p>
        {tooBig && (
          <p role="alert" className="text-ui-sm text-danger-ink">
            {i18nT("thisBoardComesToAnd", { value0: (kb(bytes)), value1: (kb(BOARD_TEMPLATE_MAX_BYTES)) })}
          </p>
        )}
        {error && (
          <p role="alert" className="text-ui-sm text-danger-ink">
            {error}
          </p>
        )}
      </div>
    </ResponsiveDialog>
  )
}
