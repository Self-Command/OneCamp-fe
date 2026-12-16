"use client"

import { BadgeCheck } from "@/lib/icons"
import type { TaskWaiting } from "@/types/task"
import { useTranslation } from "@/lib/utils/i18n"

/** A held card's mark on its board (a move or an ask waiting for approval): the approvals badge and the word, in sun. A chunk of its own. */
export default function WaitingMark({ waiting }: { waiting: TaskWaiting }) {
  const { t: i18nT } = useTranslation()
  return (
    <span title={i18nT("waitingForApproval")} data-waiting-mark={waiting.to_status} className="inline-flex shrink-0 items-center gap-0.5 font-medium text-camp-sun-ink">
      <BadgeCheck aria-hidden className="size-3" />
      <span aria-hidden="true">{i18nT("waitingShort")}</span>
      <span className="sr-only">{i18nT("waitingForApproval")}</span>
    </span>
  )
}
