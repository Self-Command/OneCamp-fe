/**
 * The plan's words, in one table: every screen that names the plan, the
 * limit or the way past it says it the same way. The limit is always the
 * server's number (usePlan's limit, or a refusal's), never typed here, so the
 * copy can't drift from what the workspace is on. Pure.
 */
import type { PlanKind } from "@/types/plan"

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

const say = (t: Words | undefined, key: string, english: string, values: { value0?: string | number } = {}) =>
  typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english

/** The one call to action at the limit: "Remove the 25-person limit". */
export const removeLimit = (limit: number, t?: Words) =>
  say(t, "removePersonLimit", `Remove the ${limit}-person limit`, { value0: limit })

/** What a member who meets the limit can do. */
export const askAdmin = (limit: number, t?: Words) =>
  say(t, "askAdminToRemoveLimit", `Ask an admin to remove the ${limit}-person limit.`, { value0: limit })

/** The one call to action on a locked company control. */
export const UNLOCK_CONTROLS = "Unlock company controls"
export const unlockControls = (t?: Words) => say(t, "unlockCompanyControls", UNLOCK_CONTROLS)

/** Why paying is worth it, beside the limit. */
export const LICENSED_VALUE = "Licensed workspaces have no limit and turn on company controls."
export const licensedValue = (t?: Words) => say(t, "licensedWorkspacesValue", LICENSED_VALUE)

const PLAN_NAMES: Record<PlanKind, string> = {
  free: "Free",
  licensed: "Licensed",
  cloud: "OneCamp Cloud",
  source: "Built from source",
}
const PLAN_NAME_KEYS: Record<PlanKind, string> = {
  free: "planFree",
  licensed: "planLicensed",
  cloud: "planCloud",
  source: "planSource",
}

/** The plan's name: "Free", "Licensed", "OneCamp Cloud" or "Built from source". */
export const planName = (plan: PlanKind, t?: Words) => say(t, PLAN_NAME_KEYS[plan], PLAN_NAMES[plan])
