"use client"

import { MilestoneMark } from "@/components/work/milestones/MilestoneMark"
import { cn } from "@/lib/utils/helpers/cn"
import { targetWords, type Milestone } from "@/lib/work/milestones"
import { useTranslation } from "@/lib/utils/i18n"

/**
 * A project's next milestone as the projects overview's rows name it
 * (linear-16): its diamond, its name and its target day, in red once it has
 * passed unfinished. It shrinks before the project's name does.
 */
export function NextMilestone({ m, now, className }: { m: Milestone; now?: Date; className?: string }) {
  const { t: i18nT } = useTranslation()
  const target = targetWords(m, now)
  const targetText = target ? `${target.text}${target.late ? i18nT("milestoneLate") : ""}` : ""
  return (
    <span
      data-next-milestone=""
      title={targetText ? i18nT("nextMilestoneWithTarget", { value0: m.name, value1: targetText }) : i18nT("nextMilestoneTitle", { value0: m.name })}
      className={cn("flex min-w-0 shrink-[2] items-center gap-1.5 text-xs text-ink-3", className)}
    >
      <MilestoneMark progress={m.progress} next={m.next} className="size-2" />
      <span className="sr-only">{i18nT("nextMilestone")}</span>
      <span className="min-w-0 truncate">{m.name}</span>
      {target && (
        <span className={cn("shrink-0 tabular-nums", target.late && "text-danger-ink")}>
          {target.text}
          {target.late && <span className="sr-only">{i18nT("milestoneLate")}</span>}
        </span>
      )}
    </span>
  )
}
