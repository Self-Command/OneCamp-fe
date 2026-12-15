"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { RefreshCw, AlertTriangle } from "@/lib/icons";

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  repoCount: number
  isSubmitting: boolean
}

// What stops is listed after the description, not inside it: the description
// is a <p>, and a box and a list inside a paragraph is invalid HTML.
export default function GitHubDisconnectDialog({ open, onOpenChange, onConfirm, repoCount, isSubmitting }: Props) {
    const { t: i18nT } = useTranslation();
  
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0 text-danger-ink" aria-hidden="true" /> {i18nT("disconnectGitHub")}</AlertDialogTitle>
          <AlertDialogDescription>
            {i18nT("everythingBelowStopsAtOnce")}</AlertDialogDescription>
        </AlertDialogHeader>
        {/* What stops, as a plain list on the sunken surface: the red,
            bordered box made every line read as an error (design v3, H3). */}
        <div className="rounded-lg bg-sunken p-3 text-sm text-foreground">
          <p className="mb-1 font-medium">{i18nT("thisWill")}</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>{i18nT("unlink")}{" "}{repoCount} linked {repoCount === 1 ? "repository" : "repositories"}</li>
            <li>{i18nT("clearGitHubDetailsFromEvery")}</li>
            <li>{i18nT("revokeOneCampSAccessTo")}</li>
            <li>{i18nT("stopTakingInGitHubEvents")}</li>
          </ul>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>{i18nT("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isSubmitting} variant="dangerSolid">
            {isSubmitting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isSubmitting ? i18nT("disconnecting") : i18nT("disconnectGitHub2")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
