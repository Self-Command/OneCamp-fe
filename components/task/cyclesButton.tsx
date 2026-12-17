"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Cycles in a project's toolbar: the button names the cycle the list shows;
// the popover lists each cycle with its progress, shows one on a click, opens
// its burndown, and lets admins start and complete one (unfinished tasks carry
// into the next).

import * as React from "react"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RefreshCw, TrendingDown, X } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"
import { useProjectCycles } from "@/hooks/useProjectCycles"
import { cycleLabel, percentDone, runningCycles, timeLeft, type Cycle } from "@/lib/tasks/cycles"
import { ProgressRing } from "@/components/ui/graphics/ProgressRing"
import { lazyView } from "@/lib/lazy/lazyView"
import { withSvgChart } from "@/components/charts/svgChartCode"

// The burndown and its chart load when a cycle's chart is asked for.
const CycleBurndownDialog = dynamic(() => withSvgChart(import("@/components/task/cycleBurndownDialog")).then((m) => m.CycleBurndownDialog), { loading: () => null })

// The switcher's body (its cycles, their actions, the new cycle's form) is its
// own chunk: the project's first screen draws only the chip (app/firstLoad.test.ts).
const Switcher = lazyView(() => import("@/components/task/cyclesSwitcher"))
/** Starts loading the switcher's body, as the chip does on pointer or focus. */
export const warmSwitcher = () => Switcher.warm()

/**
 * Cycles in the list's toolbar (design v3, work.md W45): a chip "◔ Launch
 * week · 3 d left" whose 16 px ring is how far the cycle is; it opens a
 * switcher with the current cycle as a card at the top, then the rest. With
 * a cycle shown, the chip is raised, with Burndown and "show all" beside it.
 * With cycles side by side (jira-04 C) and none shown, it names the one
 * ending first and counts the rest ("+1"); the list shows one, or all.
 */
export function CyclesButton({
  projectId,
  activeCycleId,
  onShow,
}: {
  projectId: string
  /** The cycle the list is filtered to, if any. */
  activeCycleId?: string
  /** Show one cycle's tasks, or all (null). */
  onShow: (cycleId: string | null) => void
}) {
    const { t: i18nT } = useTranslation();
  
  const [open, setOpen] = React.useState(false)
  const [making, setMaking] = React.useState(false)
  const [chartFor, setChartFor] = React.useState<Cycle | null>(null)
  // The burndown opens from the popover, which is gone by then: closing it
  // puts focus back on the Cycles button.
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const { cycles } = useProjectCycles(projectId)
  const active = cycles.find((c) => c.id === activeCycleId)
  const running = runningCycles(cycles)
  const chip = active ?? running[0]
  // The others running beside the one the chip names, when it names none shown.
  const also = active ? [] : running.slice(1)

  return (
    <div className="flex items-center gap-0.5" data-cycles="">
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMaking(false) }}>
        <PopoverTrigger asChild>
          <Button
            ref={triggerRef}
            variant={active ? "secondary" : "ghost"}
            size="sm"
            aria-label={chip ? i18nT("cycles", { value0: (cycleLabel(chip, i18nT)), value1: (timeLeft(chip, Date.now(), i18nT)), value2: ((also.length ? i18nT("cyclesAlsoRunning", { value0: (also.map((c) => cycleLabel(c, i18nT)).join(", ")) }) : "")) }) : i18nT("cycles2")}
            className={cn("gap-1.5", active && "ring-1 ring-inset ring-brand/40")}
            // The switcher's chunk starts loading as the pointer or the focus
            // reaches the chip, so it is in by the click.
            onPointerEnter={() => void warmSwitcher()}
            onFocus={() => void warmSwitcher()}
          >
            {chip ? (
              <>
                <ProgressRing value={percentDone(chip.progress)} size={16} weight={2.5} label={i18nT("done3", { value0: (percentDone(chip.progress)) })} />
                <span className="max-w-40 truncate">{cycleLabel(chip, i18nT)}</span>
                <span className="text-ink-3">· {timeLeft(chip, Date.now(), i18nT)}</span>
                {also.length > 0 && <span className="text-ink-3 tabular-nums">+{also.length}</span>}
              </>
            ) : (
              <>
                <RefreshCw className="size-3.5" aria-hidden />
                {i18nT("cycles2")}</>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-2">
          <Switcher.View
            fallback={<p className="p-2 text-sm text-ink-2">{i18nT("loading")}</p>}
            render={(m) => (
              <m.CyclesSwitcher
                projectId={projectId}
                activeCycleId={activeCycleId}
                making={making}
                onMaking={setMaking}
                onShow={(id) => {
                  onShow(id)
                  setOpen(false)
                }}
                onChart={(c) => {
                  setChartFor(c)
                  setOpen(false)
                }}
              />
            )}
          />
        </PopoverContent>
      </Popover>
      {active && (
        <>
          <Button variant="ghost" size="icon-sm" aria-label={i18nT("burndown3", { value0: (cycleLabel(active, i18nT)) })} title={i18nT("burndown")} onClick={() => setChartFor(active)}>
            <TrendingDown className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={i18nT("showAllTasks")} onClick={() => onShow(null)}>
            <X className="size-3.5" />
          </Button>
        </>
      )}
      {chartFor && <CycleBurndownDialog projectId={projectId} cycle={chartFor} onClose={() => setChartFor(null)} returnFocus={triggerRef} />}
    </div>
  )
}
