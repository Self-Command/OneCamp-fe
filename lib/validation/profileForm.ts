// The profile editor's rules, for the desktop dialog and the phone page alike.
//
// One rule for a person's name, the server's and the sign-up page's
// (names.ts, "person"), and one for the @handle. A value already saved is
// accepted as it is: a name a sign-up or an identity provider produced before
// the rule must never stop someone saving their job title. Only what they
// change is checked. The handle is sent only when it changes, so an unchanged
// one is never checked again or taken from them.

import { z } from "zod"
import {
  handleProblem,
  nameProblem,
  normalizeHandle,
  optionalNameSchema,
  type HandleProblemText,
  type NameProblemText,
} from "@/lib/validation/names"
import type { UserProfileUpdateInterface } from "@/types/user"

/** What the profile holds now, which the form compares against. */
export interface SavedNames {
  fullName: string
  displayName: string
  handle: string
}

/** A person's name that is accepted unchanged, and otherwise follows the rule. */
const personName = (what: string, saved: string, text?: NameProblemText) =>
  z.string().trim().superRefine((value, ctx) => {
    if (value === saved.trim()) return
    const problem = nameProblem("person", what, value, text)
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem })
  })

export interface ProfileFormText {
  (key: string, options: { defaultValue: string; value0?: string | number; value1?: string | number; value2?: string | number }): string
}

/** The profile form's schema, for what is saved now. */
export function profileFormSchema(saved: SavedNames, t?: ProfileFormText) {
  const msg = (
    key: string,
    fallback: string,
    values?: { value0?: string | number; value1?: string | number; value2?: string | number },
  ) =>
    t ? t(key, { defaultValue: fallback, ...values }) : fallback
  const nameText: NameProblemText = {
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
  const handleText: HandleProblemText = {
    reserved: (handle) =>
      msg(
        "handleReserved",
        `@${handle} means a group of people in a mention, so it can't be anyone's handle. Try another.`,
        { value0: handle },
      ),
    invalid: (min, max, allows) =>
      msg("handleRule", `A handle can use ${min} to ${max} ${allows}.`, {
        value0: min,
        value1: max,
        value2: msg("handleAllows", allows),
      }),
  }
  const fullName = msg("profileFullNameLabel", "Full name")
  const displayName = msg("profileDisplayNameLabel", "Display name")
  const jobTitle = msg("jobTitle", "Job title")
  const interests = msg("profileInterestsLabel", "Interests")
  const selectLanguage = msg("profileSelectLanguage", "Please select a language.")
  return z.object({
    fullName: personName(fullName, saved.fullName, nameText),
    displayName: personName(displayName, saved.displayName, nameText),
    handle: z.string().superRefine((value, ctx) => {
      const handle = normalizeHandle(value)
      if (handle === normalizeHandle(saved.handle)) return
      const problem = handleProblem(handle, handleText)
      if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem })
    }),
    jobTitle: optionalNameSchema("label", jobTitle, nameText).transform((e) => (e === "" ? undefined : e)),
    hobbies: optionalNameSchema("label", interests, nameText).transform((e) => (e === "" ? undefined : e)),
    language: z.string({ required_error: selectLanguage }),
    status: z.boolean({}),
  })
}

export type ProfileFormValues = z.infer<ReturnType<typeof profileFormSchema>>

/**
 * The names a save sends: each name as entered (or as saved, when left empty),
 * and the handle only when it changed.
 */
export function profileNamesPayload(
  values: Pick<ProfileFormValues, "fullName" | "displayName" | "handle">,
  saved: SavedNames,
): Pick<UserProfileUpdateInterface, "user_name" | "user_full_name" | "user_handle"> {
  const out: Pick<UserProfileUpdateInterface, "user_name" | "user_full_name" | "user_handle"> = {
    user_name: values.displayName?.trim() || saved.displayName,
    user_full_name: values.fullName?.trim() || saved.fullName,
  }
  const handle = normalizeHandle(values.handle ?? "")
  if (handle && handle !== normalizeHandle(saved.handle)) out.user_handle = handle
  return out
}

/**
 * The three name fields, in the order the editor shows them, with the line
 * under each that says what it is for. The display name is the one people
 * see (lib/personName); the full name stands in when it is empty.
 */
export const PROFILE_NAME_FIELDS = [
  { name: "displayName", label: "Display name", help: "Shown on your messages." },
  { name: "fullName", label: "Full name", help: "Your whole name, on your profile. Shown when you have no display name." },
  { name: "handle", label: "Handle", help: "How people @mention you." },
] as const satisfies ReadonlyArray<{ name: keyof SavedNames; label: string; help: string }>

export const PROFILE_NAME_FIELD_KEYS = {
  displayName: { label: "profileDisplayNameLabel", help: "profileDisplayNameHelp" },
  fullName: { label: "profileFullNameLabel", help: "profileFullNameHelp" },
  handle: { label: "profileHandleLabel", help: "profileHandleHelp" },
} as const satisfies Record<keyof SavedNames, { label: string; help: string }>

/** A name field's label and help line. */
export const profileNameField = (name: keyof SavedNames) => PROFILE_NAME_FIELDS.find((f) => f.name === name)!
