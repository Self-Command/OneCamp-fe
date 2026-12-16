"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * SlackImportCard — admin panel for importing Slack workspace exports.
 *
 * High-level flow:
 *   1. Upload a .zip   (UploadDialog)         → backend stages in MinIO
 *   2. Build a plan    (PlanDialog)            → backend parses + counts
 *   3. Run the import  (Run button)            → backend processes async
 *   4. Watch progress  (live MQTT + SWR poll)
 *   5. Errors / Rollback / Cancel              → if anything goes wrong
 *
 * Implementation notes:
 * - Live progress via the existing admin MQTT broadcast topic.
 *   useMqttMessageHandler will revalidate SWR when a Slack_Import_Progress
 *   event arrives. We also fall back to 6s polling when MQTT is down.
 * - The card is intentionally self-contained; it does not depend on
 *   uiSlice so it can be moved to a future /app/app/admin/import page
 *   without touching unrelated state.
 *
 * Each row reads like the task panel (quiet labels, values in ink at one x)
 * and says where it stands as a dot and a word, as the other importers' rows
 * do. A row's next step is an outline button: the tab keeps one filled
 * action, New import, on the section's title row. One flat section like every
 * other admin tab, where it was a bordered Card with each import a box in it
 * and its digest a third box inside that.
 */

import { count } from "@/lib/utils/count"
import React, { useEffect, useMemo, useRef, useState, Suspense } from "react"
import { Button } from "@/components/ui/button"
import { SettingsSection, sectionActionClass } from "@/components/ui/settingsSection"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { ConfirmAlertDialog } from "@/components/dialog/confirmAlertDialog"
import { useFetch } from "@/hooks/useFetch"
import { useResilientPolling } from "@/hooks/useResilientPolling"
import { useMqtt } from "@/components/mqtt/mqttContext"
import { AdminGet } from "@/services/endpoints/admin"
import { Upload, RefreshCw, RotateCcw, Users, AlertTriangle, HardDrive } from "@/lib/icons"
import { PlayCircle } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SpotImported } from "@/components/ui/graphics"
import { cn } from "@/lib/utils/helpers/cn"
import { apiErrorMessage, apiErrorStatus } from "@/lib/utils/apiError"
import { saysWriteFailure } from "@/lib/http/writeSaid";
import { shortDateTime } from "@/lib/utils/date/shortDate"
import {
  cancelSlackImport,
  deleteStagedZip,
  rollbackSlackImport,
  runSlackImport,
  apiReadOf,
  slackJobLive,
  slackJobPercent,
  slackJobState,
  type SlackImportJob,
} from "@/services/slackImportService"
import { importProblemOf } from "@/services/importService"
import { IMPORT_LIST, ImportRowsSkeleton, ROW_ACTION, partsLine } from "@/components/admin/ImportJobRow"
import { ImportDigest, ImportJobFrame, SLACK_IMPORT_NEW_EVENT } from "@/components/admin/importParts"
import type { RowMenuItem } from "@/components/admin/connectParts"
import { ADMIN_GROUP_HUE } from "@/components/admin/adminHues"
import { lazyPiece } from "@/lib/lazy/lazyPiece";
// Lazy-load the heavy dialogs (multi-GB upload widget, plan dialog
// with mappings, error pagination). Same rationale as ImportCard:
// the admin overview should render immediately; the dialogs only
// matter when an action is taken.
const SlackImportUploadDialog = lazyPiece(() =>
  import("@/components/admin/SlackImportUploadDialog").then((m) => ({ default: m.SlackImportUploadDialog })),
)
const SlackImportPlanDialog = lazyPiece(() =>
  import("@/components/admin/SlackImportPlanDialog").then((m) => ({ default: m.SlackImportPlanDialog })),
)
const SlackImportErrorsDialog = lazyPiece(() =>
  import("@/components/admin/SlackImportErrorsDialog").then((m) => ({ default: m.SlackImportErrorsDialog })),
)
const ImportInviteDialog = lazyPiece(() =>
  import("@/components/admin/ImportInviteDialog").then((m) => ({ default: m.ImportInviteDialog })),
)
import { appMutate as swrMutate } from "@/lib/swrMutate";

// Progress polling fallback interval. Kept loose because MQTT carries the
// fast path; this is purely defensive.
const POLL_INTERVAL_MS = 6000
// Hard cap on fallback polling so a runaway interval can't hammer the API.
const POLL_CAP_MS = 10 * 60 * 1000

const STAGE_LABELS: Record<string, string> = {
  reading: "through Slack's API",
  validating: "Validating",
  planned: "Planned",
  queued: "Queued",
  users: "Resolving users",
  channels: "Creating channels",
  dms: "Matching DMs",
  messages: "Importing messages",
  dm_messages: "Importing DMs",
  threads: "Importing threads",
  files: "Downloading files",
  reactions: "Applying reactions",
  finalize: "Finalising",
  cancelled: "Cancelled",
  failed: "Failed",
  rolled_back: "Rolled back",
}

/** An export still waiting for its plan: the plan is where it goes next. */
const needsPlan = (j: SlackImportJob) => j.status === "validating" || (j.status === "failed" && !j.plan)

const SlackImportCard: React.FC = () => {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const confirm = useConfirm()
  const { connectionState: mqttState } = useMqtt()
  const isMqttHealthy = mqttState.isConnected

  const { data, isLoading, isError, mutate: refetch } = useFetch<{ jobs: SlackImportJob[] }>(
    AdminGet.GetSlackImportJobs,
  )

  const jobs = useMemo(() => data?.jobs ?? [], [data])
  const runningJobs = useMemo(() => jobs.filter(slackJobLive), [jobs])

  // -------- Polling fallback --------
  // useResilientPolling does the heavy lifting: pause on hidden tabs,
  // skip when MQTT is healthy, exponential backoff on errors, hard
  // cap on total duration. Keeping the hook usage minimal makes
  // every admin card use the same lifecycle.
  useResilientPolling({
    enabled: runningJobs.length > 0,
    mqttHealthy: isMqttHealthy,
    interval: POLL_INTERVAL_MS,
    capMs: POLL_CAP_MS,
    onPoll: refetch,
  })

  // -------- Dialog state --------
  const [uploadOpen, setUploadOpen] = useState(false)
  const [planJobId, setPlanJobId] = useState<string | null>(null)
  const [errorsJobId, setErrorsJobId] = useState<string | null>(null)
  const [busyJobId, setBusyJobId] = useState<string | null>(null)
  const [inviteJob, setInviteJob] = useState<SlackImportJob | null>(null)
  const [rollbackJob, setRollbackJob] = useState<SlackImportJob | null>(null)
  // The import an export uploaded twice already made, marked in the list.
  const [highlightId, setHighlightId] = useState<string | null>(null)

  useEffect(() => {
    if (!highlightId) return
    const t = setTimeout(() => setHighlightId(null), 8000)
    return () => clearTimeout(t)
  }, [highlightId])

  // The import picker's Slack card (ImportCard) asks for a new Slack import:
  // this section owns the upload, so it opens it here.
  useEffect(() => {
    const open = () => setUploadOpen(true)
    window.addEventListener(SLACK_IMPORT_NEW_EVENT, open)
    return () => window.removeEventListener(SLACK_IMPORT_NEW_EVENT, open)
  }, [])

  // The guided run's Slack tile (ImportCard's FIRST_RUN_SLACK_HREF) brings the
  // admin here with ?slack=new: the upload opens, and the address loses the
  // ask, so a reload doesn't open it again.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get("slack") !== "new") return
    url.searchParams.delete("slack")
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
    setUploadOpen(true)
    document.getElementById("import-slack")?.scrollIntoView?.({ block: "start" })
  }, [])

  const onUploaded = (jobId: string) => {
    setUploadOpen(false)
    setPlanJobId(jobId)
    refetch()
  }

  // A read through Slack's API runs on the server: marked in the list, which
  // shows how far it is, and planned from there when it finishes.
  const onReading = (jobId: string) => {
    setUploadOpen(false)
    setHighlightId(jobId)
    refetch()
  }

  // The same export uploaded again: show the import it made. One still
  // waiting for its plan goes to the plan; any other is marked in the list,
  // where it used to open the plan of an import that had already finished.
  const onShowExisting = (jobId: string) => {
    setUploadOpen(false)
    const existing = jobs.find((j) => j.id === jobId)
    if (existing && needsPlan(existing)) {
      setPlanJobId(jobId)
      return
    }
    setHighlightId(jobId)
    if (!existing) refetch()
  }

  const onPlanRan = () => {
    setPlanJobId(null)
    refetch()
  }

  const handleRun = async (job: SlackImportJob) => {
    try {
      setBusyJobId(job.id)
      await runSlackImport(job.id)
      toast({ title: i18nT("importStarted"), description: i18nT("isImportingNow", { value0: (job.slack_workspace_name) }) })
      // Bust the live progress source.
      swrMutate((key) => typeof key === "string" && key.includes("/admin/import/slack/jobs"))
    } catch (err) {
      // The request shows no toast of its own: this is the one.
      toast({
        title: i18nT("couldnTStartTheImport"),
        description: importProblemOf(err).message,
        variant: "destructive",
      })
    } finally {
      setBusyJobId(null)
    }
  }

  const handleCancel = (job: SlackImportJob) => {
    confirm({
      title: i18nT("cancelTheImportOf", { value0: (job.slack_workspace_name) }),
      description: i18nT("whatHasComeAcrossSo2"),
      confirmText: i18nT("cancelImport"),
      cancelText: i18nT("keepImporting"),
      destructive: true,
      onConfirm: async () => {
        try {
          setBusyJobId(job.id)
          await cancelSlackImport(job.id)
          toast({ title: i18nT("cancellingTheImport"), description: i18nT("itStopsOnceTheMessages") })
          swrMutate((key) => typeof key === "string" && key.includes("/admin/import/slack/jobs"))
        } catch (err) {
          saysWriteFailure(err)
          toast({ title: i18nT("couldnTCancelTheImport"), description: importProblemOf(err).message, variant: "destructive" })
        } finally {
          setBusyJobId(null)
        }
      },
    })
  }

  const handleDiscard = (job: SlackImportJob) => {
    confirm({
      title: i18nT("discardThisExport"),
      description: i18nT("hasnTBeenImportedYet", { value0: (job.slack_workspace_name) }),
      confirmText: i18nT("discardExport"),
      destructive: true,
      onConfirm: async () => {
        try {
          setBusyJobId(job.id)
          await cancelSlackImport(job.id)
          toast({ title: i18nT("discarded") })
          swrMutate((key) => typeof key === "string" && key.includes("/admin/import/slack/jobs"))
        } catch (err) {
          saysWriteFailure(err)
          toast({ title: i18nT("couldnTDiscardIt"), description: importProblemOf(err).message, variant: "destructive" })
        } finally {
          setBusyJobId(null)
        }
      },
    })
  }

  // Rolling back used the browser's own prompt to type ROLLBACK: unstyled,
  // blocking, and suppressed in some installed-app windows. It asks in its
  // own dialog now (RollbackDialog), for the workspace's name.
  const doRollback = async (job: SlackImportJob) => {
    try {
      setBusyJobId(job.id)
      await rollbackSlackImport(job.id)
      toast({ title: i18nT("rolledBack"), description: i18nT("whatTheImportOfBrought", { value0: (job.slack_workspace_name) }) })
      setRollbackJob(null)
      swrMutate((key) => typeof key === "string" && key.includes("/admin/import/slack/jobs"))
    } catch (err) {
      // The request shows no toast of its own: this is the one.
      toast({ title: i18nT("couldnTRollBackThe"), description: importProblemOf(err).message, variant: "destructive" })
    } finally {
      setBusyJobId(null)
    }
  }

  const handleDeleteStagedZip = async (job: SlackImportJob) => {
    confirm({
      title: i18nT("deleteTheUploadedExport"),
      description: i18nT("theSlackFileForIs", { value0: (job.slack_workspace_name) }),
      confirmText: i18nT("deleteExport"),
      destructive: true,
      onConfirm: async () => {
        try {
          setBusyJobId(job.id)
          await deleteStagedZip(job.id)
          toast({ title: i18nT("exportFileDeleted") })
          swrMutate((key) => typeof key === "string" && key.includes("/admin/import/slack/jobs"))
        } catch (err) {
          // The request shows no toast of its own: this is the one.
          toast({
            title: i18nT("couldnTDeleteTheExport"),
            description: importProblemOf(err).message,
            variant: "destructive",
          })
        } finally {
          setBusyJobId(null)
        }
      },
    })
  }

  return (
    <>
      <SettingsSection
        id="import-slack"
        title={i18nT("importFromSlack")}
        description={i18nT("uploadASlackWorkspaceExport")}
        action={
          <>
            <Button variant="outline" size="sm" className={cn(sectionActionClass, "gap-1.5")} onClick={() => refetch()}>
              <RefreshCw /> {i18nT("refresh")}</Button>
            <Button size="sm" className={cn(sectionActionClass, "gap-1.5")} onClick={() => setUploadOpen(true)}>
              <Upload /> {i18nT("newImport")}</Button>
          </>
        }
      >
        {isLoading ? (
          <ImportRowsSkeleton label={i18nT("loadingImports")} />
        ) : isError ? (
          <ErrorState
            compact
            subject="the import history"
            subjectKey="errorLoadTheImportHistory"
            detail={apiErrorStatus(isError) ? apiErrorMessage(isError) : undefined}
            onRetry={() => void refetch()}
          />
        ) : jobs.length === 0 ? (
          // A first run: nothing imported yet, so the imported spot, at the
          // empty state's quiet size (it was the large accent one, the only
          // one on the tab, above a boxed line from the next section).
          <EmptyState
            illustration={<SpotImported hue={ADMIN_GROUP_HUE.workspace} />}
            title={i18nT("noImportsFromSlackYet")}
            description={
              <>
                {i18nT("choose2")}{" "}<strong className="font-medium text-foreground">{i18nT("newImport")}</strong> {i18nT("toUploadASlackExport")}{" "}<em>{i18nT("slackSettingsWorkspaceSettingsImport")}</em>.
              </>
            }
          />
        ) : (
          <ul aria-label={i18nT("slackImports")} className={IMPORT_LIST}>
            {jobs.map((job) => (
              <li key={job.id}>
                <JobRow
                  job={job}
                  busy={busyJobId === job.id}
                  highlighted={highlightId === job.id}
                  onPlan={() => setPlanJobId(job.id)}
                  onRun={() => handleRun(job)}
                  onCancel={() => handleCancel(job)}
                  onRollback={() => setRollbackJob(job)}
                  onDeleteZip={() => handleDeleteStagedZip(job)}
                  onShowErrors={() => setErrorsJobId(job.id)}
                  onInvite={() => setInviteJob(job)}
                  onDiscard={() => handleDiscard(job)}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>

      {rollbackJob && (
        <RollbackDialog
          job={rollbackJob}
          busy={busyJobId === rollbackJob.id}
          onClose={() => setRollbackJob(null)}
          onConfirm={() => doRollback(rollbackJob)}
        />
      )}

      <Suspense fallback={null}>
        <SlackImportUploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          onUploaded={onUploaded}
          onShowExisting={onShowExisting}
          onChanged={() => refetch()}
          onReading={onReading}
        />
        {planJobId && (
          <SlackImportPlanDialog
            jobId={planJobId}
            open={!!planJobId}
            onOpenChange={(open) => !open && setPlanJobId(null)}
            onComplete={onPlanRan}
            onChanged={() => refetch()}
          />
        )}
        {inviteJob && (
          <ImportInviteDialog
            jobId={inviteJob.id}
            label={inviteJob.slack_workspace_name}
            open={!!inviteJob}
            onOpenChange={(open) => !open && setInviteJob(null)}
          />
        )}
        {errorsJobId && (
          <SlackImportErrorsDialog
            jobId={errorsJobId}
            open={!!errorsJobId}
            onOpenChange={(open) => !open && setErrorsJobId(null)}
          />
        )}
      </Suspense>
    </>
  )
}

/**
 * Rolling back an import, confirmed by typing the workspace's name: it takes
 * away everything the import brought in and cannot be undone from here.
 */
function RollbackDialog({
  job,
  onClose,
  onConfirm,
}: {
  job: SlackImportJob
  busy: boolean
  onClose: () => void
  onConfirm: () => Promise<unknown> | void
}) {
    const { t: i18nT } = useTranslation();
  
  const name = job.slack_workspace_name
  // The app's confirm with type-to-confirm (admin H4): the action waits for
  // the workspace's name, and the dialog stays until the server answers.
  return (
    <ConfirmAlertDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={i18nT("rollBackTheImportOf", { value0: (name) })}
      description={i18nT("thisTakesAwayEverythingThe")}
      confirmText={i18nT("rollBackImport")}
      cancelText={i18nT("keepIt")}
      destructive
      requireText={name}
      onConfirm={onConfirm}
    />
  )
}

interface JobRowProps {
  job: SlackImportJob
  busy: boolean
  /** The import a repeated upload pointed to: marked and brought into view. */
  highlighted?: boolean
  onPlan: () => void
  onRun: () => void
  onCancel: () => void
  onRollback: () => void
  onDeleteZip: () => void
  onShowErrors: () => void
  /** Invite the people who came across; offered once the import finished. */
  onInvite?: () => void
  /** Discard an export still waiting to be planned or run. */
  onDiscard?: () => void
}

// Exported for tests. The card around it needs polling, MQTT and endpoint
// config to mount, none of which the row's own rendering depends on.
export const JobRow: React.FC<JobRowProps> = ({ job, busy, highlighted, onPlan, onRun, onCancel, onRollback, onDeleteZip, onShowErrors, onInvite, onDiscard }) => {
    const { t: i18nT } = useTranslation();
  
  const stageLabel = (job.stage && STAGE_LABELS[job.stage]) || job.stage || ""
  // A read through Slack's API: how far it is, while it reads and once it has.
  const state = slackJobState(job)
  const reading = state === "reading"
  const read = apiReadOf(job)
  // A member's own DMs: it plans and runs itself, and its notes are theirs.
  const memberRead = !!job.options?.member_dms
  const pct = slackJobPercent(job)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!highlighted) return
    ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" })
    ref.current?.focus({ preventScroll: true })
  }, [highlighted])

  const done = job.status === "completed" || job.status === "failed" || job.status === "cancelled" || job.status === "rolled_back"
  const ran = job.status === "running" || job.status === "completed" || job.status === "paused"
  const meta = memberRead ? memberReadMeta(job, state) : [`${job.started_at || reading ? "Started" : job.source === "api" ? "Read" : "Uploaded"} ${shortDateTime(new Date(job.started_at ?? job.created_at))}`]
  if (read && !ran && !memberRead) {
    if (reading && read.of > 0) meta.push(`${read.conversations.toLocaleString()} of ${count(read.of, "conversation", "conversations")}`)
    else if (!reading) meta.push(count(read.conversations, "conversation", "conversations"))
    meta.push(count(read.messages + read.replies, "message", "messages"))
    if (read.files > 0) meta.push(count(read.files, "file", "files"))
  }
  if (ran && !memberRead) meta.push(count(job.items_imported, "item", "items"), partsLine(job.chunks_done, job.chunks_total))
  if (ran && !memberRead && job.chunks_failed > 0) meta.push(`${count(job.chunks_failed, "part", "parts")} failed`)

  // Done: what's left behind ⋯, so a list of finished imports is quiet.
  const menu: RowMenuItem[] = []
  if (done) {
    if (job.status === "completed" && onInvite && !memberRead) menu.push({ label: i18nT("inviteThePeopleWhoCame"), icon: Users, onSelect: onInvite, disabled: busy })
    if (job.errors_total > 0 && !memberRead) menu.push({ label: i18nT("see2", { value0: (count(job.errors_total, i18nT("see2Error"), i18nT("see2Errors"))) }), icon: AlertTriangle, onSelect: onShowErrors })
    menu.push({ label: i18nT("freeStorage"), icon: HardDrive, onSelect: onDeleteZip, disabled: busy })
    if (job.status !== "rolled_back")
      menu.push({ label: i18nT("rollBack"), icon: RotateCcw, onSelect: onRollback, destructive: true, disabled: busy, separated: true })
  }

  return (
    <ImportJobFrame
      rowRef={ref}
      jobId={job.id}
      vendor="slack"
      vendorName="Slack"
      name={memberRead ? memberReadName(job) : job.slack_workspace_name}
      status={state}
      stage={stageLabel}
      meta={meta}
      pct={pct}
      highlighted={highlighted}
      errorsLabel={job.errors_total > 0 && !memberRead ? count(job.errors_total, "error", "errors") : undefined}
      onShowErrors={onShowErrors}
      menu={menu}
      actions={
        <>
          {job.status === "validating" && !memberRead && (
            <Button size="sm" variant="secondary" className={ROW_ACTION} onClick={onPlan} disabled={busy}>
              {i18nT("plan2")}</Button>
          )}
          {(job.status === "planned" || (job.status === "failed" && job.plan)) && !memberRead && (
            <Button size="sm" variant="secondary" className={ROW_ACTION} onClick={onRun} disabled={busy}>
              <PlayCircle />
              {job.status === "failed" ? i18nT("runAgain") : i18nT("run2")}
            </Button>
          )}
          {job.status === "failed" && !memberRead && (
            <Button size="sm" variant="secondary" className={ROW_ACTION} onClick={onPlan} disabled={busy}>
              {i18nT("planAgain")}</Button>
          )}
          {(job.status === "pending" || job.status === "validating" || job.status === "planned") && onDiscard && (
            <Button size="sm" variant="ghost" className={ROW_ACTION} onClick={onDiscard} disabled={busy}>
              {i18nT("discard")}</Button>
          )}
          {(job.status === "running" || job.status === "paused") && (
            <Button size="sm" variant="ghost" className={ROW_ACTION} onClick={onCancel} disabled={busy}>
              {i18nT("cancel")}</Button>
          )}
        </>
      }
      below={(fresh) =>
        job.error_message || job.digest ? (
          <>
            {job.error_message && <p className="max-w-full break-words text-xs text-danger-ink">{job.error_message}</p>}
            {/* What came across, under the import at the row's own level. It
                streams in, ringed in moss, when the import has just finished. */}
            {job.digest && <ImportDigest digest={job.digest} fresh={fresh} />}
          </>
        ) : null
      }
    />
  )
}

/**
 * What the admins' history says of a member's own read: when it was queued,
 * started or brought, and how many conversations and messages, the counters
 * that apply to it (an import's items and parts don't). Pure.
 */
export function memberReadMeta(job: SlackImportJob, state: string): string[] {
  const when = shortDateTime(new Date(job.started_at ?? job.created_at))
  const lead = state === "queued" || state === "waiting" ? "Queued" : job.status === "completed" ? "Brought" : "Started"
  const meta = [`${lead} ${when}`]
  const read = apiReadOf(job)
  if (!read) return meta
  if (state === "reading" && read.of > 0) meta.push(`${read.conversations.toLocaleString()} of ${count(read.of, "conversation", "conversations")}`)
  else if (read.conversations > 0) meta.push(count(read.conversations, "conversation", "conversations"))
  if (read.messages + read.replies > 0) meta.push(count(read.messages + read.replies, "message", "messages"))
  return meta
}

/**
 * A member's own read in the admins' history: whose DMs, never what's in them
 * (the server keeps its plan, notes and digest to the member). Pure.
 */
export function memberReadName(job: Pick<SlackImportJob, "member_name">): string {
  const who = job.member_name?.trim()
  return who ? `${who}'s own DMs` : "A member's own DMs"
}

export default SlackImportCard
