"use client"

// The questions a booking page asks (gcal-7 H3w): the owner's list in the
// page's editor. Add, edit, remove, and move up or down with buttons; a kind,
// a Required switch, and a choice's options. The limits are the server's
// (lib/booking/questions); the server checks them again on save.

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { ChevronDown, ChevronUp, Plus, Trash2 } from "@/lib/icons"
import { MAX_OPTIONS, MAX_QUESTIONS, moved, questionProblems } from "@/lib/booking/questions"
import type { BookingQuestion, QuestionKind } from "@/services/bookingService"
import { useTranslation } from "@/lib/utils/i18n"

const KINDS: [QuestionKind, string, string][] = [
  ["short", "Short answer", "bookingShortAnswer"],
  ["long", "Paragraph", "bookingParagraph"],
  ["choice", "One of a few options", "bookingOneOfFew"],
  ["phone", "Phone number", "bookingPhoneNumber"],
]

function Problem({ id, children }: { id: string; children?: string }) {
  return children ? (
    <p id={id} role="alert" className="text-meta text-danger-ink">
      {children}
    </p>
  ) : null
}

/** The page's questions, in order; `showProblems` once a save was refused for them. */
export function BookingQuestions({ questions, onChange, showProblems }: { questions: BookingQuestion[]; onChange: (q: BookingQuestion[]) => void; showProblems: boolean }) {
  const { t: i18nT } = useTranslation()
  const base = React.useId()
  const set = (i: number, patch: Partial<BookingQuestion>) => onChange(questions.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  const full = questions.length >= MAX_QUESTIONS
  return (
    // A fieldset's own minimum is its content's width, and so is a grid item's: min-w-0 down to the label's input
    // lets a card shrink to a phone's pane instead of pushing its Move and Remove buttons past the edge.
    <fieldset className="grid min-w-0 gap-3 border-t border-line pt-4" data-booking-questions="">
      <legend className="sr-only">{i18nT("questions")}</legend>
      <div className="grid gap-0.5">
        <span className="text-ui font-medium text-ink">{i18nT("questions")}</span>
        <span className="text-meta text-ink-3">{i18nT("bookingQuestionsAsked")}</span>
      </div>
      {questions.length ? (
        <ol className="grid min-w-0 gap-3">
          {questions.map((q, i) => {
            const n = i + 1
            const id = `${base}-q${i}`
            const problems = showProblems ? questionProblems(q) : {}
            const options = q.options ?? []
            return (
              <li key={q.id ?? `new-${i}`} className="grid min-w-0 gap-2.5 rounded-xl bg-sunken p-3" data-question="">
                <div className="flex items-end gap-1">
                  <div className="grid min-w-0 flex-1 gap-1.5">
                    <Label htmlFor={id}>{i18nT("bookingQuestionNumber", { value0: n })}</Label>
                    <Input
                      id={id}
                      className="min-w-0"
                      value={q.label}
                      placeholder={i18nT("bookingQuestionPlaceholder")}
                      onChange={(e) => set(i, { label: e.target.value })}
                      aria-invalid={!!problems.label}
                      aria-describedby={problems.label ? `${id}-err` : undefined}
                    />
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="max-sm:size-11" aria-label={i18nT("bookingMoveQuestionUp", { value0: n })} disabled={i === 0} onClick={() => onChange(moved(questions, i, -1))}>
                    <ChevronUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="max-sm:size-11" aria-label={i18nT("bookingMoveQuestionDown", { value0: n })} disabled={i === questions.length - 1} onClick={() => onChange(moved(questions, i, 1))}>
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="max-sm:size-11" aria-label={i18nT("bookingRemoveQuestion", { value0: n })} onClick={() => onChange(questions.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <Problem id={`${id}-err`}>{problems.label}</Problem>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {/* The browser's own list (an OS sheet on a phone): Radix Select's modules would be a new copy in this chunk. */}
                  <select
                    value={q.kind}
                    onChange={(e) => {
                      const kind = e.target.value
                      set(i, { kind: kind as QuestionKind, options: kind === "choice" && options.length === 0 ? ["", ""] : q.options })
                    }}
                    aria-label={i18nT("bookingAnswerType", { value0: n })}
                    className="h-9 w-auto min-w-48 rounded-lg bg-raised px-3 text-ui text-ink shadow-e1 outline-none focus-visible:focus-halo max-sm:h-11 max-sm:basis-full max-sm:text-base"
                  >
                    {KINDS.map(([k, l, key]) => (
                      <option key={k} value={k}>
                        {i18nT(key, { defaultValue: l })}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-ui-sm text-ink-2 max-sm:min-h-11">
                    <Switch checked={q.required} onCheckedChange={(required) => set(i, { required })} />
                    {i18nT("required")}
                  </label>
                </div>
                {q.kind === "choice" ? (
                  <div className="grid gap-2 pl-3">
                    {options.map((o, k) => (
                      <div key={k} className="grid gap-1">
                        <div className="flex items-center gap-1">
                          <Input
                            aria-label={i18nT("bookingOptionNumber", { value0: k + 1 })}
                            value={o}
                            onChange={(e) => set(i, { options: options.map((x, m) => (m === k ? e.target.value : x)) })}
                            aria-invalid={!!problems.option?.[k]}
                          />
                          <Button type="button" variant="ghost" size="icon" className="max-sm:size-11" aria-label={i18nT("bookingRemoveOption", { value0: k + 1 })} onClick={() => set(i, { options: options.filter((_, m) => m !== k) })}>
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                        <Problem id={`${id}-o${k}-err`}>{problems.option?.[k]}</Problem>
                      </div>
                    ))}
                    <Problem id={`${id}-opts-err`}>{problems.options}</Problem>
                    <Button type="button" variant="ghost" size="sm" className="justify-self-start max-sm:h-11" disabled={options.length >= MAX_OPTIONS} onClick={() => set(i, { options: [...options, ""] })}>
                      <Plus className="size-3.5" aria-hidden="true" /> {i18nT("addAnOption")}
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button type="button" variant="secondary" size="sm" className="max-sm:h-11" disabled={full} onClick={() => onChange([...questions, { label: "", kind: "short", required: false }])}>
          <Plus className="size-3.5" aria-hidden="true" /> {i18nT("addAQuestion")}
        </Button>
        {full ? <span className="text-meta text-ink-3">{i18nT("bookingQuestionLimit")}</span> : null}
      </div>
    </fieldset>
  )
}
