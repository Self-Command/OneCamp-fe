// What people may call things. One set of rules for every dialog that names
// something, so a name accepted in one place isn't refused in another, and the
// server's check for channel and team names (helpers.IsValidName) matches.
//
// WHY THESE RULES. The dialogs each carried their own copy of "four to thirty
// ASCII letters, digits and underscores", which refused a channel called
// #qa, a doc called "What's next?", a person called José or O'Brien, a job
// title of "CEO", and every name in a non-Latin script, and allowed an
// underscore the server then rejected.

import { z } from "zod"

export type NameKind = "workspace" | "person" | "title" | "label"

interface Rule {
  min: number
  max: number
  pattern: RegExp
  /** What the pattern allows, for the error. Empty when anything printable is. */
  allows: string
}

export const NAME_RULES: Record<NameKind, Rule> = {
  // Channels, teams, projects: the server checks channel and team names too.
  workspace: { min: 2, max: 40, pattern: /^[\p{L}\p{M}\p{N} _-]+$/u, allows: "letters, numbers, spaces, hyphens and underscores" },
  // A person's name in any language.
  person: { min: 1, max: 60, pattern: /^[\p{L}\p{M}\p{N} .'’-]+$/u, allows: "letters, spaces, apostrophes, hyphens and full stops" },
  // Doc titles: anything you can type, but not control characters.
  title: { min: 1, max: 120, pattern: /^[^\p{Cc}]+$/u, allows: "" },
  // Short free text such as a job title.
  label: { min: 1, max: 60, pattern: /^[^\p{Cc}]+$/u, allows: "" },
}

export interface NameProblemText {
  empty: (what: string) => string
  min: (what: string, min: number) => string
  max: (what: string, max: number) => string
  allows: (what: string, allows: string, kind: NameKind) => string
  control: (what: string) => string
  letterOrNumber: (what: string) => string
  unseen: (what: string) => string
  fallback: (what: string) => string
}

export const DEFAULT_NAME_PROBLEM_TEXT: NameProblemText = {
  empty: (what) => `${what} can't be empty`,
  min: (what, min) => `${what} needs at least ${min} characters`,
  max: (what, max) => `${what} can be at most ${max} characters`,
  allows: (what, allows) => `${what} can use ${allows}`,
  control: (what) => `${what} can't contain control characters`,
  letterOrNumber: (what) => `${what} needs at least one letter or number`,
  unseen: (what) => `${what} has a character that can't be seen, or an accent on its own. Type it again without it.`,
  fallback: (what) => `${what} can't be used`,
}

export type NameProblemTranslator = (
  key: string,
  options: { defaultValue: string; value0?: string | number; value1?: string | number },
) => string

/** The name-rule messages through the official translator, with English fallbacks. */
export function translatedNameProblemText(t: NameProblemTranslator): NameProblemText {
  const msg = (
    key: string,
    fallback: string,
    values?: { value0?: string | number; value1?: string | number },
  ) => t(key, { defaultValue: fallback, ...values })
  return {
    empty: (what) => msg("nameCanNotBeEmpty", `${what} can't be empty`, { value0: what }),
    min: (what, min) => msg("nameNeedsAtLeast", `${what} needs at least ${min} characters`, { value0: what, value1: min }),
    max: (what, max) => msg("nameCanBeAtMost", `${what} can be at most ${max} characters`, { value0: what, value1: max }),
    allows: (what, allows, kind) =>
      msg("nameCanUse", `${what} can use ${allows}`, {
        value0: what,
        value1:
          kind === "person"
            ? msg("nameAllowsPerson", "letters, spaces, apostrophes, hyphens and full stops")
            : kind === "workspace"
              ? msg("nameAllowsWorkspace", "letters, numbers, spaces, hyphens and underscores")
              : allows,
      }),
    control: (what) => msg("nameCanNotContainControl", `${what} can't contain control characters`, { value0: what }),
    letterOrNumber: (what) => msg("nameNeedsLetterOrNumber", `${what} needs at least one letter or number`, { value0: what }),
    unseen: (what) =>
      msg(
        "nameHasUnseenCharacter",
        `${what} has a character that can't be seen, or an accent on its own. Type it again without it.`,
        { value0: what },
      ),
    fallback: (what) => msg("nameCanNotBeUsed", `${what} can't be used`, { value0: what }),
  }
}

// Characters that can't be seen: format characters (a zero-width space or
// joiner) and variation selectors.
const UNSEEN = /[\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/u

/**
 * Whether every character of a person's name can be seen where it is, as the
 * server's helpers.IsValidPersonName asks: no format character or variation
 * selector, every accent on a letter or number, and at least one letter or
 * number. Two names that look the same can't then differ invisibly, and
 * "..." isn't anybody's name. Takes the name in NFC.
 */
export function seenAsTyped(name: string): boolean {
  if (UNSEEN.test(name)) return false
  let hasLetter = false
  let prevBase = false
  for (const ch of name) {
    if (/\p{M}/u.test(ch)) {
      if (!prevBase) return false
      continue
    }
    prevBase = /[\p{L}\p{N}]/u.test(ch)
    hasLetter ||= prevBase
  }
  return hasLetter
}

/** Whether a name follows its rule; the value is trimmed (and, for a person, put in NFC) first. */
export function isValidName(kind: NameKind, value: string): boolean {
  const r = NAME_RULES[kind]
  const v = kind === "person" ? value.trim().normalize("NFC") : value.trim()
  const n = [...v].length
  return n >= r.min && n <= r.max && r.pattern.test(v) && (kind !== "person" || seenAsTyped(v))
}

/** A zod schema for a name; `what` starts the error, e.g. "Channel name". */
export function nameSchema(kind: NameKind, what: string, text: NameProblemText = DEFAULT_NAME_PROBLEM_TEXT) {
  const r = NAME_RULES[kind]
  const schema = z
    .string()
    .trim()
    .refine((v) => [...v].length >= r.min, r.min === 1 ? text.empty(what) : text.min(what, r.min))
    .refine((v) => [...v].length <= r.max, text.max(what, r.max))
    .refine((v) => v === "" || r.pattern.test(v), r.allows ? text.allows(what, r.allows, kind) : text.control(what))
  if (kind !== "person") return schema
  return schema
    .refine((v) => v === "" || /[\p{L}\p{N}]/u.test(v), text.letterOrNumber(what))
    .refine((v) => v === "" || seenAsTyped(v.normalize("NFC")), text.unseen(what))
}

/** An optional field: empty, or a valid name. */
export function optionalNameSchema(kind: NameKind, what: string, text: NameProblemText = DEFAULT_NAME_PROBLEM_TEXT) {
  return z.union([z.string().trim().length(0), nameSchema(kind, what, text)]).optional()
}

/** The rule's words for a name it refuses, or "" for one it accepts; `what` starts them. */
/**
 * What a channel name looks like as it is typed, in New channel and in a
 * rename: lowercase, spaces as hyphens. A rename once kept "engineering qa",
 * a name creating a channel never makes (QA F-16).
 */
export function channelSlug(typed: string): string {
  return typed.toLowerCase().replace(/\s+/g, "-")
}

export function nameProblem(kind: NameKind, what: string, value: string, text: NameProblemText = DEFAULT_NAME_PROBLEM_TEXT): string {
  const checked = nameSchema(kind, what, text).safeParse(value)
  return checked.success ? "" : checked.error.issues[0]?.message || text.fallback(what)
}

// A person's @handle: short, unique, lowercase, made from their name when they
// join. Its own rule, the server's (helpers.IsValidHandle), checked only when
// someone changes it.
export const HANDLE_RULE = {
  min: 2,
  max: 30,
  pattern: /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._-]*$/u,
  allows: "lowercase letters, numbers, full stops, hyphens and underscores, starting with a letter or number",
}

/**
 * Words a mention means for a group of people, so nobody's handle may be one
 * (the server's helpers.HandleIsReserved).
 */
export const RESERVED_HANDLES = ["everyone", "here", "channel", "all", "admin"]

export interface HandleProblemText {
  reserved: (handle: string) => string
  invalid: (min: number, max: number, allows: string) => string
}

export const DEFAULT_HANDLE_PROBLEM_TEXT: HandleProblemText = {
  reserved: (handle) => `@${handle} means a group of people in a mention, so it can't be anyone's handle. Try another.`,
  invalid: (min, max, allows) => `A handle can use ${min} to ${max} ${allows}.`,
}

/** A handle as typed, in the form it is kept: trimmed, without a leading @, lowercase, in NFC. */
export function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase().normalize("NFC")
}

/** Why a (normalized) handle can't be had, or "" when it can. */
export function handleProblem(handle: string, text: HandleProblemText = DEFAULT_HANDLE_PROBLEM_TEXT): string {
  if (RESERVED_HANDLES.includes(handle)) {
    return text.reserved(handle)
  }
  if (UNSEEN.test(handle)) {
    return text.invalid(HANDLE_RULE.min, HANDLE_RULE.max, HANDLE_RULE.allows)
  }
  const n = [...handle].length
  if (n < HANDLE_RULE.min || n > HANDLE_RULE.max || !HANDLE_RULE.pattern.test(handle)) {
    return text.invalid(HANDLE_RULE.min, HANDLE_RULE.max, HANDLE_RULE.allows)
  }
  return ""
}
