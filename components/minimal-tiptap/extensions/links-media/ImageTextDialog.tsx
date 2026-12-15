"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { isComposingKey } from "@/lib/keys/ime"
import { webHref } from "@/lib/codec/mediaLink"
import { takePendingImage } from "./blockActions"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"

/**
 * A picture's words (small-details V25, E4): its alt text, read to someone
 * who can't see it and shown when it can't load, or the link it opens. Opened
 * from the block menu's Alt text and Link (blockActions.ts), for the picture
 * that was selected.
 */
export default function ImageTextDialog({ onClose }: { docId: string; onClose(): void }) {
    const { t: i18nT } = useTranslation();
  
  const [target] = React.useState(takePendingImage)
  React.useEffect(() => () => target?.done(), [target])
  const alt = target?.mode === "alt"
  const initial = String((alt ? target?.node.attrs.alt : target?.node.attrs.href) || "")
  const [value, setValue] = React.useState(initial)
  const [problem, setProblem] = React.useState("")
  React.useEffect(() => {
    if (!target) onClose()
  }, [target, onClose])
  if (!target) return null

  const save = (next: string | null) => {
    if (!alt && next && !webHref(next)) {
      setProblem(i18nT("giveALinkThatStarts"))
      return
    }
    target.save(alt ? { alt: next } : { href: next }, alt ? "alt text" : "link")
    onClose()
  }

  return (
    <ResponsiveDialog
      title={alt ? i18nT("altText") : i18nT("linkThePicture")}
      description={alt ? i18nT("sayWhatThePictureShows") : i18nT("clickingThePictureOpensThis")}
      onClose={onClose}
      footer={
        <>
          {!alt && initial ? (
            <Button type="button" variant="ghost" className="mr-auto" onClick={() => save(null)}>
              {i18nT("removeLink")}</Button>
          ) : null}
          <Button type="button" variant="secondary" onClick={onClose}>
            {i18nT("cancel")}</Button>
          <Button type="submit" form="media-text">
            {i18nT("save")}</Button>
        </>
      }
    >
      <form
        id="media-text"
        onSubmit={(e) => {
          e.preventDefault()
          save(value.trim() || null)
        }}
      >
        {alt ? (
          <textarea
            aria-label={i18nT("altText")}
            value={value}
            maxLength={500}
            rows={3}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !isComposingKey(e.nativeEvent)) {
                e.preventDefault()
                save(value.trim() || null)
              }
            }}
            placeholder={i18nT("aTeamOfFiveAround")}
            className="w-full resize-none rounded-lg bg-raised px-3 py-2 text-ui-sm text-ink shadow-e1 outline-none placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-brand"
          />
        ) : (
          <Input
            type="url"
            inputMode="url"
            aria-label={i18nT("link2")}
            aria-invalid={problem ? true : undefined}
            placeholder="https://"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setProblem("")
            }}
          />
        )}
        {problem ? (
          <p role="alert" className="mt-2 text-meta text-danger-ink">
            {problem}
          </p>
        ) : null}
      </form>
    </ResponsiveDialog>
  )
}
