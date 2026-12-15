"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Save a project as a template, for anyone in the workspace to start a
// project from: its own statuses and its tasks, with dates kept as days from
// its start so they move with the next project. Who's on each task, the
// comments, files and time stay with this project.

import * as React from "react"
import { useDispatch } from "react-redux"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ToastAction } from "@/components/ui/toast"
import { useToast } from "@/hooks/use-toast"
import { saveProjectAsTemplate } from "@/hooks/useProjectTemplates"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { openUI } from "@/store/slice/uiSlice"
import { TEMPLATE_LIMITS } from "@/lib/projectTemplates"


export function SaveAsTemplateDialog({ projectId, projectName, open, onOpenChange }: { projectId: string; projectName?: string; open: boolean; onOpenChange: (open: boolean) => void }) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const dispatch = useDispatch()
  const nameId = React.useId()
  const aboutId = React.useId()
  const [name, setName] = React.useState("")
  const [about, setAbout] = React.useState("")
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  // Each time it opens, it starts from the project's name.
  React.useEffect(() => {
    if (open) {
      setName((projectName ?? "").slice(0, TEMPLATE_LIMITS.name))
      setAbout("")
      setError("")
    }
  }, [open, projectName])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      const saved = await saveProjectAsTemplate(projectId, { name, description: about })
      onOpenChange(false)
      toast({
        title: i18nT("savedAsATemplate", { value0: (saved.name) }),
        description: i18nT("itSUnderNewProject"),
        action: (
          <ToastAction altText="Start a project from it" onClick={() => dispatch(openUI({ key: "createProject", data: { templateId: saved.id } }))}>
            {i18nT("useIt")}</ToastAction>
        ),
      })
    } catch (err) {
      setError(apiErrorMessage(err, i18nT("itCouldnTBeSaved")))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{i18nT("saveAsATemplate")}</DialogTitle>
          <DialogDescription>
            {i18nT("keepsThisProjectSStatuses")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={nameId}>{i18nT("name")}</Label>
            <Input id={nameId} value={name} maxLength={TEMPLATE_LIMITS.name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={aboutId}>
              {i18nT("whenToUseIt")}{" "}<span className="font-normal text-muted-foreground">{i18nT("optional2")}</span>
            </Label>
            <Textarea id={aboutId} value={about} maxLength={TEMPLATE_LIMITS.about} rows={2} placeholder={i18nT("aNewClientOnA")} onChange={(e) => setAbout(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger-ink">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {i18nT("cancel")}</Button>
            <Button type="submit" disabled={!name.trim()} busy={busy}>
              {busy ? i18nT("saving") : i18nT("saveTemplate")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
