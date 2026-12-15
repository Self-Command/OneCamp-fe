"use client"
import { useTranslation } from "@/lib/utils/i18n";

// A project's time: how much was logged over a range, by person and by task,
// billable and not, and every entry as a CSV file for an invoice. Any member
// of the project can read it; its admins also set the project's rates and see
// what the billable time comes to.

import * as React from "react"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { focusDialogItself } from "@/components/ui/overlayFocus"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useFetch } from "@/hooks/useFetch"
import { useToast } from "@/hooks/use-toast"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { Download, FileText, Loader2 } from "@/lib/icons"
import { ProjectRatesDialog } from "@/components/project/ProjectRatesDialog"
import { ProjectInvoices } from "@/components/project/ProjectInvoices"
import { formatCents } from "@/lib/rates"
import { REPORT_PRESETS, formatDuration, formatHours, presetRange, type ReportPreset, type TimeLine, type TimeReport } from "@/lib/tasks/time"
import { ProjectsGet } from "@/services/endpoints/projects"
import { browserTZ } from "@/lib/utils/timeZone"
import { downloadFrom } from "@/lib/utils/download"
import { withItsWords } from "@/lib/utils/downloadRefusal"

export function ProjectTimeDialog({
  projectId,
  projectName,
  isAdmin = false,
  open,
  onOpenChange,
}: {
  projectId: string
  projectName?: string
  isAdmin?: boolean
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [ratesOpen, setRatesOpen] = React.useState(false)
  const [preset, setPreset] = React.useState<ReportPreset>("this-month")
  const [downloading, setDownloading] = React.useState(false)
  // The range is fixed when the preset is picked, so a report open across
  // midnight doesn't refetch every render.
  const range = React.useMemo(() => presetRange(preset, new Date()), [preset])
  const query = `from=${encodeURIComponent(range.from.toISOString())}&to=${encodeURIComponent(range.to.toISOString())}`
  const base = `${ProjectsGet.ProjectTime}/${projectId}/time`
  // Says its own failure, in the dialog; the toast stays quiet.
  const { data, isLoading, isError: error, mutate } = useFetch<{ data: TimeReport }>(open ? `${base}?${query}` : "", undefined, undefined, OWN_ERRORS)
  const report = data?.data
  // Money, when the project has rates and the reader is one of its admins.
  const priced = report?.currency && report.amount_cents !== undefined ? (cents: number) => formatCents(cents, report.currency!) : undefined

  const download = async () => {
    setDownloading(true)
    try {
      // Asked for as a file, a refusal comes back as one too: its words are
      // read back from it, so the toast below says them.
      await downloadFrom(`${base}?${query}&format=csv&tz=${encodeURIComponent(browserTZ())}`, "time.csv").catch(withItsWords)
    } catch (e) {
      toast({ title: i18nT("couldnTDownloadTheReport"), description: apiErrorMessage(e, i18nT("tryAgainInAMoment")), variant: "destructive" })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto outline-none sm:max-w-xl" onOpenAutoFocus={focusDialogItself}>
        <DialogHeader>
          <DialogTitle>{i18nT("time")}{projectName ? i18nT("on3", { value0: (projectName) }) : ""}</DialogTitle>
          <DialogDescription>{i18nT("timeLoggedOnThisProject")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Select value={preset} onValueChange={(v) => setPreset(v as ReportPreset)}>
            <SelectTrigger className="h-9 w-44" aria-label={i18nT("range")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPORT_PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <Button variant="secondary" size="sm" onClick={() => setRatesOpen(true)}>
                {i18nT("rates")}</Button>
            )}
            <Button asChild variant="secondary" size="sm" className={`gap-1.5 ${!report || report.billable_seconds === 0 ? "pointer-events-none opacity-50" : ""}`}>
              <a href={`/invoice/${projectId}?${query}`} target="_blank" rel="noopener" aria-disabled={!report || report.billable_seconds === 0}>
                <FileText className="h-4 w-4" />
                {i18nT("makeAnInvoice")}</a>
            </Button>
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={download} disabled={downloading || !report || report.entries === 0}>
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {i18nT("downloadCSV")}</Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-ink-2" /></div>
        ) : error ? (
          <p className="py-6 text-center text-sm text-danger-ink">{apiErrorMessage(error, "Couldn't load the report. Try again.")}</p>
        ) : !report || report.entries === 0 ? (
          <p className="py-10 text-center text-sm text-ink-2">
            {i18nT("noTimeLoggedInThis")}</p>
        ) : (
          <div className="grid gap-5">
            <dl data-kpi-band="" className="grid grid-cols-3 rounded-xl bg-sunken px-4 py-3">
              <Stat label={i18nT("total")} value={formatDuration(report.seconds)} />
              <Stat label={i18nT("billable")} value={formatDuration(report.billable_seconds)} />
              {priced ? (
                <Stat label={i18nT("comesTo")} value={priced(report.amount_cents ?? 0)} />
              ) : (
                <Stat label={i18nT("billableHours")} value={formatHours(report.billable_seconds)} />
              )}
            </dl>
            {report.running > 0 && (
              <p className="text-xs text-ink-2">
                {report.running === 1 ? i18nT("oneTimerIs") : i18nT("timersAre", { value0: (report.running) })} {i18nT("stillRunningAndCountedUp")}</p>
            )}
            {report.truncated && <p className="text-xs text-danger-ink">{i18nT("thisRangeHasTooMany")}</p>}
            {isAdmin && !priced && (
              <p className="text-xs text-ink-2">
                {i18nT("setTheProjectS")}{" "}
                <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={() => setRatesOpen(true)}>
                  rates
                </button>{" "}
                {i18nT("toSeeWhatItsBillable")}</p>
            )}
            <Breakdown title={i18nT("byPerson")} lines={report.by_person} total={report.seconds} priced={priced} />
            <Breakdown title={i18nT("byTask")} lines={report.by_task} total={report.seconds} priced={priced} />
          </div>
        )}
        {/* Saved invoices are the project's, whatever range is shown above. */}
        {isAdmin && <ProjectInvoices projectId={projectId} />}
      </DialogContent>
      {isAdmin && <ProjectRatesDialog projectId={projectId} open={ratesOpen} onOpenChange={setRatesOpen} onSaved={() => void mutate()} />}
    </Dialog>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    // Figures in a row split by hairlines, not three boxes: they are one
    // reading, and the boxes made the dialog a grid of cards.
    <div className="min-w-0 pr-4">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="truncate text-title-3 font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  )
}

function Breakdown({ title, lines, total, priced }: { title: string; lines: TimeLine[]; total: number; priced?: (cents: number) => string }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <section className="grid gap-2">
      <h3 className="text-ui-sm font-semibold text-foreground">{title}</h3>
      <ul className="grid gap-2.5">
        {lines.map((l) => (
          <li key={l.id} className="grid gap-1">
            {/* On a phone the money wraps under the name rather than squeezing it to a few letters. */}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
              <span className="min-w-0 max-w-full truncate">{l.name}</span>
              <span className="ml-auto shrink-0 text-right tabular-nums">
                {formatDuration(l.seconds)}
                {l.billable_seconds !== l.seconds && <span className="text-xs text-ink-2"> · {formatDuration(l.billable_seconds)} billable</span>}
                {priced && l.amount_cents !== undefined && (
                  <span className="text-xs text-ink-2">
                    {" · "}
                    <span className="font-medium text-foreground">{priced(l.amount_cents)}</span>
                    {l.rate_cents !== undefined && i18nT("atH", { value0: (priced(l.rate_cents)) })}
                  </span>
                )}
              </span>
            </div>
            {/* A 4 px bar: the whole of their time in a tint, the billable part in the theme's progress. */}
            <div data-time-bar="" className="relative h-1 overflow-hidden rounded-[2px] bg-press" aria-hidden>
              <div className="absolute inset-y-0 left-0 rounded-[2px] bg-progress opacity-30" style={{ width: `${total ? Math.max(2, (l.seconds / total) * 100) : 0}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-[2px] bg-progress" style={{ width: `${total ? Math.max(l.billable_seconds ? 2 : 0, (l.billable_seconds / total) * 100) : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
