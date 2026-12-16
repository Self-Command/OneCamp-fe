"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { useMedia } from "@/context/MediaQueryContext"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils/helpers/cn"
import { setDocLook } from "@/services/docChromeService"
import { busForDoc } from "@/components/docEditor/registry/commandBus"
import type { DocLookChange } from "@/types/docChrome"
import { ChromeSheet } from "./chrome/Sheet"
import { saidHere } from "@/lib/http/saidHere"
import { useBacklinksShown } from "./chrome/backlinksPref"
import { usePageFacts } from "./chrome/pageFacts"
import { useDoc } from "./chrome/useDoc"

const FONTS: { value: "" | "serif" | "mono"; label: string; labelKey?: string; family: string }[] = [
  { value: "", label: "Default", labelKey: "default2", family: "var(--font-sans)" },
  { value: "serif", label: "Serif", labelKey: "fontSerif", family: 'ui-serif, "Iowan Old Style", Charter, Georgia, serif' },
  { value: "mono", label: "Mono", labelKey: "fontMono", family: "var(--font-mono), ui-monospace, monospace" },
]

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <div className="min-w-0 flex-1">
        <p className="text-ui text-ink">{label}</p>
        {hint ? <p className="text-meta text-ink-3">{hint}</p> : null}
      </div>
      {children}
    </div>
  )
}

/**
 * Customize page (small-details P18): the page's style for everyone who opens
 * it (its font, small text and full width, D-7: kept on the doc, and saved by
 * anyone who can edit), and what shows around it for this person ("Linked
 * from").
 */
export default function CustomizePage({ docId, onClose }: { docId: string; onClose(): void }) {
    const { t: i18nT } = useTranslation();
  
  const doc = useDoc(docId)
  const { isMobile } = useMedia()
  const facts = usePageFacts(docId)
  const held = (facts.lock || doc?.doc_lock_level) === "soft" && !facts.unlockedForMe
  const canEdit = (doc?.doc_edit_access ?? 0) > 0 && !held
  const [backlinks, setBacklinks] = useBacklinksShown(docId)

  const change = async (c: Omit<DocLookChange, "doc_uuid">) => {
    try {
      await setDocLook({ doc_uuid: docId, ...c })
    } catch (e) {
      toast({ title: i18nT("thePageSStyleDidn"), description: saidHere(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    }
  }
  // Full width is the page's for everyone; this person's view follows at once
  // (DocView keeps it, through the doc's command bus).
  const fullWidth = (wide: boolean) => {
    void change({ full_width: wide })
    const shown = !!document.querySelector(`[data-doc-view] .doc-measure-full`)
    if (shown !== wide) busForDoc(docId)?.emit("toggle", { what: "fullWidth" })
  }

  return (
    <ChromeSheet
      onClose={onClose}
      title={i18nT("customisePage")}
      description={
        held ? i18nT("thePageIsLockedUnlock") : canEdit ? i18nT("theStyleIsThePage") : i18nT("onlyPeopleWhoCanEdit2")
      }
      data-doc-customize=""
      footer={
        <Button variant="ghost" size="sm" onClick={onClose}>
          {i18nT("done")}</Button>
      }
    >
      <section aria-label={i18nT("style")} className="flex flex-col gap-2">
        <h3 className="text-meta font-medium text-ink-2">{i18nT("style")}</h3>
        <RadioGroupPrimitive.Root
          value={doc?.doc_font ?? ""}
          onValueChange={(v) => void change({ font: v as "" | "serif" | "mono" })}
          disabled={!canEdit}
          aria-label={i18nT("font")}
          className="grid grid-cols-3 gap-2"
        >
          {FONTS.map((f) => (
            <RadioGroupPrimitive.Item
              key={f.label}
              value={f.value}
              data-font={f.value || "default"}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl bg-sunken py-3 text-ink-2 outline-none ring-1 ring-inset ring-transparent transition-colors",
                "hover:bg-hover focus-visible:ring-2 focus-visible:ring-brand data-[state=checked]:bg-raised data-[state=checked]:text-ink data-[state=checked]:shadow-e1 data-[state=checked]:ring-brand/60 disabled:cursor-not-allowed disabled:opacity-60",
              )}
            >
              <span aria-hidden="true" className="text-2xl" style={{ fontFamily: f.family }}>
                Ag
              </span>
              <span className="text-meta">{f.labelKey ? i18nT(f.labelKey, { defaultValue: f.label }) : f.label}</span>
            </RadioGroupPrimitive.Item>
          ))}
        </RadioGroupPrimitive.Root>
        <Row label={i18nT("smallText")} hint={i18nT("everythingAStepSmallerFor")}>
          <Switch checked={!!doc?.doc_small_text} disabled={!canEdit} onCheckedChange={(v) => void change({ small_text: v })} aria-label={i18nT("smallText")} />
        </Row>
        {!isMobile ? (
          <Row label={i18nT("fullWidth")} hint={i18nT("thePageUsesTheWhole")}>
            <Switch checked={!!doc?.doc_full_width} disabled={!canEdit} onCheckedChange={fullWidth} aria-label={i18nT("fullWidth")} />
          </Row>
        ) : null}
      </section>
      <section aria-label={i18nT("aroundThePage")} className="flex flex-col gap-1 border-t border-line pt-3">
        <h3 className="text-meta font-medium text-ink-2">{i18nT("justForYou")}</h3>
        <Row label={i18nT("linkedFrom")} hint={i18nT("theTasksProjectsAndDocs")}>
          <Switch checked={backlinks} onCheckedChange={setBacklinks} aria-label={i18nT("showWhatLinksHere")} />
        </Row>
      </section>
    </ChromeSheet>
  )
}
