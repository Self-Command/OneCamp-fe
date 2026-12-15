"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Who can change a project's tasks (Work Access, A1): its members (the
// workspace's default unless an admin chose otherwise), its members on the
// tasks assigned to them, or its admins only; or whatever the workspace has.
// The project's admins choose, and the server records each change. A choice
// shows at once and springs back, with the server's reason, when refused.

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { SavedTick } from "@/components/ui/saveStatus"
import { useProjectPolicy, type ProjectCalls } from "@/hooks/useProjectPolicy"
import type { EditWho } from "@/lib/work/types"
import {
  EDIT_WHO,
  EDIT_WHO_CHOICES,
  editWhoLabel,
  type PolicyInfo,
} from "@/services/workAccessService"

/** The radio's value for "as the workspace has it". */
const WORKSPACE = "workspace"

/** What the project's choice is, as the radio shows it. Pure. */
export function chosenOf(info?: PolicyInfo): string {
  if (!info) return ""
  return info.is_set ? String(info.value) : WORKSPACE
}

export function ProjectAccessDialog({ projectId, calls, open, onOpenChange }: { projectId: string; calls: ProjectCalls; open: boolean; onOpenChange: (o: boolean) => void }) {
    const { t: i18nT } = useTranslation();
  
  const policy = useProjectPolicy(projectId, EDIT_WHO, open, calls)
  const { info, status } = policy
  // While a choice saves it shows; null is the workspace's.
  const shown = policy.picked === undefined ? chosenOf(info) : policy.picked === null ? WORKSPACE : String(policy.picked)

  const choose = (next: string): Promise<boolean> =>
    policy.choose(next === WORKSPACE ? null : (next as EditWho), `Who can change tasks: ${next === WORKSPACE ? "As the workspace has it" : editWhoLabel(next)}`, () => choose(shown))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {i18nT("whoCanChangeTasks")}<SavedTick status={status} />
          </DialogTitle>
          <DialogDescription>
            {i18nT("adminsAlwaysCanViewersAnd")}</DialogDescription>
        </DialogHeader>
        {policy.isError && !info ? (
          <p role="alert" className="text-ui-sm text-danger-ink">
            {i18nT("thisProjectSSettingsCouldn")}{" "}
            <button type="button" className="underline underline-offset-2" onClick={policy.retry}>
              {i18nT("tryAgain")}</button>
          </p>
        ) : (
          <RadioGroup
            value={shown}
            onValueChange={(v) => void choose(v)}
            aria-label={i18nT("whoCanChangeTasks")}
            aria-busy={!info || status.state === "saving"}
            disabled={!info || status.state === "saving"}
            className="gap-0 divide-y divide-line overflow-hidden rounded-lg border border-line"
          >
            {EDIT_WHO_CHOICES.map((c) => (
              <label key={c.value} data-edit-who={c.value} className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-hover has-[[data-state=checked]]:bg-brand-muted/40">
                <RadioGroupItem value={c.value} aria-label={c.label} />
                <span className="min-w-0">
                  <span className="block text-ui font-medium text-ink">{c.label}</span>
                  <span className="block text-meta text-ink-3">{c.detail}</span>
                </span>
              </label>
            ))}
            <label data-edit-who={WORKSPACE} className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-hover has-[[data-state=checked]]:bg-brand-muted/40">
              <RadioGroupItem value={WORKSPACE} aria-label={i18nT("asTheWorkspaceHasIt")} />
              <span className="min-w-0">
                <span className="block text-ui font-medium text-ink">{i18nT("asTheWorkspaceHasIt")}</span>
                <span className="block text-meta text-ink-3">
                  {info ? i18nT("andItFollowsIfA", { value0: (editWhoLabel(info.default)) }) : " "}
                </span>
              </span>
            </label>
          </RadioGroup>
        )}
        {status.state === "error" && (
          <p role="alert" className="text-ui-sm text-danger-ink">
            {status.error || i18nT("thatCouldnTBeSaved2")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
