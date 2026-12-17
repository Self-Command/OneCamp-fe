"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useEffect, useState } from "react"

import { StatusGlyph } from "@/components/ui/graphics/glyphs"
import { ProgressRing } from "@/components/ui/graphics/ProgressRing"
import { Bar } from "@/components/ui/progress"
import { prefersReducedMotion } from "@/lib/reducedMotion"
import { cn } from "@/lib/utils/helpers/cn"
import { paceGap, paceLine, percent, type GoalSummary } from "@/lib/goals"

/**
 * Ahead or behind, in words, never colour alone (work.md W08): "23 points
 * ahead" in moss ink, "8 points behind" in danger ink, "On pace" in ink-2;
 * `long` says it the goal page's way, "23 points ahead of its time". The
 * words and the threshold are lib/goals paceLine's, the goal page's too.
 */
export function PaceWords({ goal, long = false, className }: { goal: Pick<GoalSummary, "progress" | "expected" | "status">; long?: boolean; className?: string }) {
    const { t: i18nT } = useTranslation();
  
  const gap = paceGap(goal)
  const text = paceLine(gap, { short: !long }, i18nT)
  if (gap === undefined || !text) return null
  const tone = Math.abs(gap) < 5 ? "even" : gap > 0 ? "ahead" : "behind"
  return (
    <span
      data-pace={tone}
      title={i18nT("howFarItHasGot")}
      className={cn("whitespace-nowrap text-xs font-[510]", tone === "ahead" ? "text-camp-moss-ink" : tone === "behind" ? "text-danger-ink" : "text-ink-2", className)}
    >
      {text}
    </span>
  )
}

/**
 * How far a goal has got (work.md W08, W42): the 6 px bar with a pace tick
 * where it would be by now if it moved evenly over its time, so behind the
 * tick is behind. Nothing to measure yet is said, not drawn as 0 %.
 */
export function GoalProgress({
  goal,
  showLabel = true,
  className,
}: {
  goal: Pick<GoalSummary, "title" | "progress" | "expected" | "status">
  showLabel?: boolean
  className?: string
}) {
    const { t: i18nT } = useTranslation();
  
  if (goal.progress === null) {
    return <span className={cn("text-xs text-ink-3", className)}>{i18nT("nothingToMeasureYet")}</span>
  }
  const pct = Math.round(Math.min(1, Math.max(0, goal.progress)) * 100)
  const tick = goal.status === "open" && goal.expected !== undefined ? Math.round(goal.expected * 100) : undefined
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Bar
        value={pct}
        size={6}
        pace={tick !== undefined && tick > 0 && tick < 100 ? tick : undefined}
        label={i18nT("ofTheWay3", { value0: (goal.title), value1: (pct), value2: ((tick !== undefined ? i18nT("ofTheWay3WithOfItsTime", { value0: (tick) }) : "")) })}
        doneAtFull={goal.status === "open" || goal.status === "achieved"}
        className={cn("min-w-16", goal.status !== "open" && goal.status !== "achieved" && "opacity-60")}
      />
      {showLabel && <span className="w-9 shrink-0 text-right text-xs tabular-nums text-ink-2">{percent(goal.progress)}</span>}
    </div>
  )
}

/**
 * A goal's ring (W42, W43): the progress ring with the number inside, filling
 * from 0 on its first reveal (its dash transitions on the out-curve). A closed
 * goal shows how it ended instead: a moss disc and check for achieved, an
 * ink-3 disc and cross for missed or dropped.
 */
export function GoalRing({
  goal,
  size = 28,
  weight,
  grow = true,
  duration,
  children,
}: {
  goal: Pick<GoalSummary, "title" | "progress" | "status">
  size?: number
  weight?: number
  grow?: boolean
  duration?: number
  children?: React.ReactNode
}) {
    const { t: i18nT } = useTranslation();
  
  const pct = goal.progress === null ? 0 : Math.round(Math.min(1, Math.max(0, goal.progress)) * 100)
  const [shown, setShown] = useState(() => (grow && !prefersReducedMotion() ? 0 : pct))
  useEffect(() => {
    if (shown === pct) return
    const raf = requestAnimationFrame(() => setShown(pct))
    return () => cancelAnimationFrame(raf)
  }, [pct, shown])
  if (goal.status === "achieved") return <StatusGlyph status="done" size={size} label={i18nT("achieved", { value0: (goal.title) })} />
  if (goal.status === "missed" || goal.status === "dropped") {
    const ending = i18nT(goal.status === "missed" ? "goalMissed" : "goalDropped")
    return <StatusGlyph status="cancelled" size={size} label={i18nT("goalEndedAria", { value0: goal.title, value1: ending })} />
  }
  if (goal.progress === null) return <span aria-hidden="true" className="shrink-0 rounded-full border border-dashed border-ink-4" style={{ width: size, height: size }} />
  return (
    <ProgressRing
      value={shown}
      size={size}
      weight={weight ?? (size >= 64 ? 6 : 2.5)}
      duration={duration}
      label={i18nT("goalProgressAria", { value0: goal.title, value1: percent(goal.progress) })}
    >
      {children ?? <span className="text-3xs font-[590] tabular-nums text-foreground">{pct}</span>}
    </ProgressRing>
  )
}
