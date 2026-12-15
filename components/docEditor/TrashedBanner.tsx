"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { NodeLink } from "@/components/docFiles/NodeLink"
import { RotateCcw, Trash2 } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { busyWith } from "@/lib/ui/busyWith"
import { EmptyState } from "@/components/ui/empty-state"
import { SpotError } from "@/components/ui/graphics"
import { SafeHtml } from "@/components/safeHtml/SafeHtml"
import { toast } from "@/hooks/use-toast"
import { useFetch } from "@/hooks/useFetch"
import { useRelativeTime } from "@/hooks/useRelativeTime"
import { useConfirm } from "@/hooks/useConfirm"
import { docRestored } from "@/lib/docCache"
import { docCoverOf } from "@/lib/docLook"
import { displayNameOf } from "@/lib/personName"
import { shortDate } from "@/lib/utils/date/shortDate"
import { cn } from "@/lib/utils/helpers/cn"
import { purgeDoc, restoreDoc } from "@/services/docGraphService"
import { pagesLeftInTrash, purgeWarning } from "@/components/docTree/docActions"
import { trashedKey } from "@/services/docChromeService"
import type { TrashedDocPage } from "@/types/docChrome"
import { DOC_EDITOR_CLASS } from "./useDocEditor"
import { snapshotHtml } from "./snapshotHtml"
import { DocIcon } from "./DocIcon"
import { saidHere } from "@/lib/http/saidHere"
import { navigate } from "./chrome/pageFacts"
import "./chrome/look.css"
import CoverArt from "./chrome/CoverArt"


/**
 * A doc in the trash, for someone it was there for (E2): a banner that says
 * so, who deleted it and when, and when it goes for good, with Restore and
 * Delete for good for the people who may; under it, the doc as it was, read
 * only. It answers the server's 410, in the place the old DocDeleted page had.
 */
export function TrashedBanner({ docId, canRestore, onRestored }: { docId: string; canRestore: boolean; onRestored: () => void }) {
    const { t: i18nT } = useTranslation();
  
  const page = useFetch<{ data?: TrashedDocPage }>(trashedKey(docId), undefined, undefined, OWN_ERRORS)
  const doc = page.data?.data
  const confirm = useConfirm()
  const [busy, setBusy] = React.useState<"restore" | "purge" | null>(null)
  const when = useRelativeTime(doc?.deleted_at ?? null)
  const may = doc ? doc.can_restore : canRestore

  const restore = async () => {
    setBusy("restore")
    try {
      await restoreDoc(docId, { ownErrors: true })
      toast({ title: i18nT("docRestored"), description: doc?.subpages ? i18nT("withDeletedAlongWithIt", { value0: (doc.subpages), value1: ((doc.subpages === 1 ? i18nT("withDeletedAlongWithItPage") : i18nT("withDeletedAlongWithItPages"))) }) : undefined })
      docRestored(docId)
      onRestored()
    } catch (e) {
      toast({ title: i18nT("couldnTRestoreTheDoc"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    } finally {
      setBusy(null)
    }
  }
  const purge = async () => {
    setBusy("purge")
    try {
      const res = await purgeDoc(docId, { ownErrors: true })
      toast({ title: i18nT("deletedForGood2"), description: pagesLeftInTrash(res.kept) })
      navigate("/app/doc")
    } catch (e) {
      toast({ title: i18nT("itSStillInThe"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    } finally {
      setBusy(null)
    }
  }
  const askPurge = () =>
    confirm({
      title: i18nT("deleteThisDocForGood"),
      description: purgeWarning(`“${doc?.doc_title || "Untitled"}”`, doc?.subpages),
      confirmText: i18nT("deleteForGood"),
      destructive: true,
      onConfirm: () => void purge(),
    })

  if (!doc && page.isError) {
    // No page to show (an older server): say so, as before.
    return (
      <EmptyState
        illustration={<SpotError />}
        title={i18nT("thisDocWasDeleted")}
        description={may ? i18nT("itSInTheTrash") : i18nT("itsOwnerItsEditorsOr")}
        headingLevel={2}
        className="py-20"
        action={
          <div className="flex items-center gap-2">
            {may ? (
              <Button size="sm" onClick={() => void restore()} {...busyWith(busy, "restore")} className="gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {i18nT("restore")}</Button>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <NodeLink href="/app/doc">{i18nT("backToDocs")}</NodeLink>
            </Button>
          </div>
        }
      />
    )
  }

  const by = doc?.deleted_by ? displayNameOf(doc.deleted_by) : ""
  const cover = docCoverOf(doc?.doc_cover_key)
  const where = doc?.archived ? "archived" : "in the trash"
  return (
    <div className="flex h-full flex-col bg-sheet" data-doc-trashed="">
      <div role="status" className="shrink-0 bg-[color-mix(in_oklab,var(--destructive)_9%,var(--sheet))] px-5 py-3 md:px-8" data-doc-trash-banner="">
        <div className="mx-auto flex max-w-[960px] flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-ui font-medium text-danger-ink">{i18nT("thisDocIs")}{" "}{where}</p>
            <p className="text-ui-sm text-ink-2">
              {[by && `${by} ${doc?.archived ? "archived" : "deleted"} it`, when, doc?.purge_at && `It goes for good on ${shortDate(new Date(doc.purge_at))}`].filter(Boolean).join(" · ") || i18nT("loading")}
              {doc?.subpages ? i18nT("wentWithIt", { value0: (doc.subpages), value1: ((doc.subpages === 1 ? i18nT("wentWithItPage") : i18nT("wentWithItPages"))) }) : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {may ? (
              <Button size="sm" onClick={() => void restore()} {...busyWith(busy, "restore")} className="gap-1.5" data-doc-restore="">
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {i18nT("restore")}</Button>
            ) : (
              <span className="text-meta text-ink-3">{i18nT("itsOwnerItsEditorsOr2")}</span>
            )}
            {doc?.can_purge ? (
              <Button variant="destructive" size="sm" onClick={askPurge} disabled={!!busy} className="gap-1.5" data-doc-purge="">
                <Trash2 className="size-3.5" aria-hidden="true" />
                {i18nT("deleteForGood")}</Button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="doc-scroll min-h-0 flex-1 overflow-y-auto [container-type:inline-size]" aria-busy={!doc}>
        <div className={cn("mx-auto flex w-full flex-col", doc?.doc_full_width ? "doc-measure-full" : "doc-measure")}>
          <div className="pb-6" data-doc-title-block="" data-doc-font={doc?.doc_font || undefined} data-doc-small={doc?.doc_small_text ? "" : undefined} data-has-cover={cover ? "" : undefined}>
            {cover ? (
              <div className="doc-cover">
                <CoverArt cover={cover} offset={doc?.doc_cover_offset} />
              </div>
            ) : null}
            <div className={cn("px-5 md:px-8", cover ? "pt-4" : "pt-8 md:pt-14")}>
              {doc?.doc_icon ? (
                <span className="doc-page-icon">
                  <DocIcon icon={doc.doc_icon} id={docId} size={64} />
                </span>
              ) : null}
              <h1 className="doc-title m-0 text-ink">{doc ? doc.doc_title || i18nT("untitled") : ""}</h1>
            </div>
          </div>
          {doc?.doc_body ? (
            <div className={cn(DOC_EDITOR_CLASS, "pb-16 opacity-80")}>
              <SafeHtml html={doc.doc_body} sanitizer={snapshotHtml} className="ProseMirror" />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default TrashedBanner
