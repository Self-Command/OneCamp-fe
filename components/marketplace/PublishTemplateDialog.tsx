"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Sparkles } from "@/lib/icons"
import { TemplateKind, publishTemplate } from "@/services/marketplaceService"

// PublishTemplateDialog is a reusable dialog for publishing something the user
// built (an agent, automation, or table) as a reusable template. The caller
// passes the kind and the stable payload (the create-input the backend replays
// on install).
export function PublishTemplateDialog({
  open,
  onOpenChange,
  kind,
  payload,
  defaultName,
  defaultIcon,
  onPublished,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: TemplateKind
  payload: unknown
  defaultName?: string
  defaultIcon?: string
  onPublished?: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [name, setName] = React.useState(defaultName || "")
  const [description, setDescription] = React.useState("")
  const [icon, setIcon] = React.useState(defaultIcon || "")
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setName(defaultName || "")
      setIcon(defaultIcon || "")
      setDescription("")
    }
  }, [open, defaultName, defaultIcon])

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast({ title: i18nT("giveYourTemplateAName"), variant: "destructive" })
      return
    }
    setBusy(true)
    try {
      await publishTemplate({
        kind,
        name: trimmed,
        description: description.trim() || undefined,
        icon: icon.trim() || undefined,
        payload,
      })
      toast({ title: i18nT("savedAsATemplate2") })
      onOpenChange(false)
      onPublished?.()
    } catch {
      // surfaced by interceptor
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> {i18nT("saveAsTemplate")}</DialogTitle>
          <DialogDescription>
            {i18nT("shareThis")}{" "}{kind} {i18nT("soTeammatesCanInstallTheir")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{i18nT("name")}</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{i18nT("description")}</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={i18nT("whatDoesItDoWhen")}
              className="min-h-[70px]"
              maxLength={2000}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{i18nT("iconEmojiOptional")}</label>
            <Input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={8} className="w-24" />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {i18nT("cancel")}</Button>
          <Button onClick={submit} busy={busy}>
            {i18nT("publish")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

