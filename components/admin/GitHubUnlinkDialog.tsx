"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { RefreshCw, AlertTriangle } from "@/lib/icons";

interface LinkData {
  id: string
  repo_owner: string
  repo_name: string
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  link: LinkData | null
  isSubmitting: boolean
}

// The question names the repository; what stops is listed after the
// description rather than inside its <p>, which made the HTML invalid.
export default function GitHubUnlinkDialog({ open, onOpenChange, onConfirm, link, isSubmitting }: Props) {
    const { t: i18nT } = useTranslation();
  
  const repo = link ? `${link.repo_owner}/${link.repo_name}` : "this repository"
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0 text-danger-ink" aria-hidden="true" />
            <span translate="no">{i18nT("unlink")}{" "}{repo}?</span>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {i18nT("itsTasksKeepTheirContent")}</AlertDialogDescription>
        </AlertDialogHeader>
        {/* What stops, as a plain list on the sunken surface: the red,
            bordered box made every line read as an error (design v3, H3). */}
        <div className="rounded-lg bg-sunken p-3 text-sm text-foreground">
          <p className="mb-1 font-medium">{i18nT("thisWill")}</p>
          {/* What unlinking does, no more: only the repository's issues and
              pull requests come off the tasks, and the webhook, which every
              project linking the repository shares, stays while another
              project still links it. */}
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>{i18nT("takeItsIssuesAndPull")}</li>
            <li>{i18nT("stopTakingInItsEvents")}</li>
            <li>{i18nT("removeOneCampSWebhookFrom")}</li>
          </ul>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>{i18nT("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isSubmitting} variant="dangerSolid">
            {isSubmitting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isSubmitting ? i18nT("unlinking") : i18nT("unlinkRepository")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
