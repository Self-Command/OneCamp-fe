"use client"
import { useTranslation } from "@/lib/utils/i18n";

// Write this up's preview and its actions (claude-boards-09 1, miro-30 2), a lazy piece of Ask AI's panel: the body in
// the panel's card at 1280 and in its drawer on a phone, the actions under the body on the card and pinned at the
// drawer's foot. Each theme, decision and action names the notes it came from with the panel's own cites (a press
// selects one on the board). AI-only (AI_ONLY): the hook is components/board/useBoardWriteUp.

import * as React from "react"
import { Button } from "@/components/ui/button"
import { CheckSquare, FileText, Loader2 } from "@/lib/icons"
import { makeTasksLabel } from "@/lib/board/notes"
import { NoteChips } from "@/components/board/boardCites"
import type { BoardWriteUp, Cite } from "@/components/board/useBoardWriteUp"

const SCOPE_WORDS = { board: "the whole board", frame: "this frame", selection: "the selection" } as const
const SCOPE_KEYS = { board: "scopeTheWholeBoard", frame: "scopeThisFrame", selection: "scopeTheSelection" } as const
const EMPTY = "Nothing to write up here yet. Add a few notes or text first, or choose Whole board."

function Section({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4 className="text-2xs font-medium uppercase tracking-wide text-ink-3">{name}</h4>
      <ul className="space-y-2">{children}</ul>
    </section>
  )
}

// A row's card: the panel's sunken rows in light (raised is the panel's own white there), raised in dark as before.
function Row({ cites, show, children }: { cites: Cite[]; show: (id: string) => void; children: React.ReactNode }) {
    const { t: i18nT } = useTranslation();
  
  return (
    <li className="rounded-md bg-sunken p-2.5 text-xs leading-relaxed text-ink dark:bg-raised">
      {children}
      <NoteChips label={i18nT("from")} notes={cites} show={show} />
    </li>
  )
}

export function WriteUpBody({ w, show }: { w: BoardWriteUp; show: (id: string) => void }) {
    const { t: i18nT } = useTranslation();
  
  const s = w.state
  if (!s) return null
  if (s.kind === "loading")
    return (
      <p role="status" className="mb-3 flex items-center gap-2 text-meta text-ink-2">
        <Loader2 className="size-3.5 animate-spin text-agent" aria-hidden="true" />
        {i18nT("writingUp")}{" "}{i18nT(SCOPE_KEYS[w.kind], { defaultValue: SCOPE_WORDS[w.kind] })}…
      </p>
    )
  if (s.kind === "empty") return <p className="mb-3 text-meta text-ink-2">{i18nT("writeUpEmpty", { defaultValue: EMPTY })}</p>
  // A refusal in the server's own words is an alert; an older server without the route is calm news, as Ask says it.
  if (s.kind === "refused")
    return (
      <p role={s.calm ? "status" : "alert"} className={`mb-3 text-meta ${s.calm ? "text-ink-2" : "text-danger-ink"}`}>
        {s.text}
      </p>
    )
  if (s.kind === "failed")
    return (
      <div role="status" className="mb-3 flex items-center gap-2">
        <span className="min-w-0 flex-1 text-meta text-ink-2">{s.text}</span>
        <Button size="sm" variant="outline" className="h-7 shrink-0 text-xs" data-touch-target="" onClick={w.retry}>
          {i18nT("tryAgain")}</Button>
      </div>
    )
  const { outline, destination, cites } = s
  return (
    <div data-board-writeup="" className="mb-3 space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-ui font-semibold text-ink">{outline.title || i18nT("writeUpTitleFallback")}</h3>
        {destination && <p className="text-2xs text-ink-3">{i18nT("goesTo", { value0: (destination.name) })}</p>}
      </div>
      {outline.themes.length > 0 && (
        <Section name={i18nT("themesSection")}>
          {outline.themes.map((t, i) => (
            <Row key={i} cites={cites.themes[i] ?? []} show={show}>
              <p className="font-medium">{t.title}</p>
              {t.points.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-2">
                  {t.points.map((p, j) => (
                    <li key={j}>{p}</li>
                  ))}
                </ul>
              )}
            </Row>
          ))}
        </Section>
      )}
      {outline.decisions.length > 0 && (
        <Section name={i18nT("decisionsSection")}>
          {outline.decisions.map((d, i) => (
            <Row key={i} cites={cites.decisions[i] ?? []} show={show}>
              <p>{d.text}</p>
            </Row>
          ))}
        </Section>
      )}
      {outline.actions.length > 0 && (
        <Section name={i18nT("actions")}>
          {outline.actions.map((a, i) => (
            <Row key={i} cites={cites.actions[i] ?? []} show={show}>
              <p>{a.text}</p>
              {(a.owner || a.due) && (
                <p className="text-2xs text-ink-3">
                  {[a.owner?.name, a.due && i18nT("dueOnDate", { value0: a.due })].filter(Boolean).join(" · ")}
                </p>
              )}
            </Row>
          ))}
        </Section>
      )}
      {w.createError && (
        <p role={w.createError.calm ? "status" : "alert"} className={`text-meta ${w.createError.calm ? "text-ink-2" : "text-danger-ink"}`}>
          {w.createError.text}
        </p>
      )}
    </div>
  )
}

/** Back, and on a preview Make tasks (its actions, to the shared list) and Create doc: under the body, or the drawer's foot. */
export function WriteUpActions({ w }: { w: BoardWriteUp }) {
    const { t: i18nT } = useTranslation();
  
  const ready = w.state?.kind === "ready" ? w.state : null
  return (
    <div className="flex items-center justify-between gap-2" data-touch-group="24">
      <Button variant="ghost" size="sm" onClick={w.close} data-touch-target="">
        {i18nT("back")}</Button>
      {ready && (
        <div className="flex items-center gap-1.5">
          {w.makeTasks && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={w.makeTasks} data-touch-target="">
              <CheckSquare className="h-3.5 w-3.5" />
              {makeTasksLabel(ready.outline.actions.length)}
            </Button>
          )}
          <Button size="sm" className="gap-1.5" onClick={() => void w.create()} busy={w.creating} data-touch-target="">
            <FileText className="h-3.5 w-3.5" />
            {i18nT("createDoc")}</Button>
        </div>
      )}
    </div>
  )
}

/** The panel's one lazy piece: its body, or its actions. */
export default function WriteUp({ w, show, part }: { w: BoardWriteUp; show: (id: string) => void; part: "body" | "actions" }) {
  return part === "body" ? <WriteUpBody w={w} show={show} /> : <WriteUpActions w={w} />
}
