import { AUTONOMY, autonomyOf } from "@/lib/agentAutonomy"
import { firstNameOf } from "@/lib/personName"
import type { AgentCard } from "@/services/agentService"

type Words = (key: string, options?: { defaultValue?: string; value0?: string | number; value1?: string | number }) => string
const say = (t: Words | undefined, key: string, english: string, values?: { value0?: string | number; value1?: string | number }) =>
  typeof t === "function" ? t(key, { defaultValue: english, ...values }) : english

/**
 * The agent card in words. Every line answers a question a person asks of a
 * new participant in a channel: who is this for, what will it do on its own,
 * what can it touch, and has it been kept in bounds. Pure, so the phrasing is
 * tested rather than eyeballed.
 */

/** "Priya" or "its sponsor" when the account could not be resolved. */
export function sponsorName(card: Pick<AgentCard, "sponsor">, t?: Words): string {
  return firstNameOf(card.sponsor) || say(t, "agentItsSponsor", "its sponsor")
}

export function autonomyPhrase(autonomy: string, t?: Words): string {
  const value = autonomyOf(autonomy)
  const phrase = AUTONOMY.find((a) => a.value === value)!.phrase
  const key = value === "auto" ? "agentAutonomyAuto" : value === "plan" ? "agentAutonomyPlan" : "agentAutonomyApproval"
  return say(t, key, phrase)
}

/** Where it may act. Counts, not names: a reader may not see every channel. */
export function reachPhrase(card: Pick<AgentCard, "scoped_channels" | "scoped_projects" | "sponsor">, t?: Words): string {
  const parts: string[] = []
  if (card.scoped_channels > 0) {
    parts.push(
      say(
        t,
        card.scoped_channels === 1 ? "agentChannelCountOne" : "agentChannelCountMany",
        `${card.scoped_channels} ${card.scoped_channels === 1 ? "channel" : "channels"}`,
        { value0: card.scoped_channels },
      ),
    )
  }
  if (card.scoped_projects > 0) {
    parts.push(
      say(
        t,
        card.scoped_projects === 1 ? "agentProjectCountOne" : "agentProjectCountMany",
        `${card.scoped_projects} ${card.scoped_projects === 1 ? "project" : "projects"}`,
        { value0: card.scoped_projects },
      ),
    )
  }
  if (parts.length === 0) return say(t, "agentAnywhereCanAct", `Anywhere ${sponsorName(card)} can act`, { value0: sponsorName(card, t) })
  return say(t, "agentOnlyIn", `Only in ${parts.join(" and ")}`, { value0: parts.join(say(t, "agentReachAnd", " and ")) })
}

/** What it may do, labelled; none listed means its sponsor's full set. */
export function abilitiesPhrase(card: Pick<AgentCard, "tools" | "sponsor">, label: (tool: string) => string, t?: Words): string {
  if (!card.tools?.length) return say(t, "agentAnythingCanDo", `Anything ${sponsorName(card)} can do`, { value0: sponsorName(card, t) })
  const names = card.tools.map(label)
  if (names.length <= 4) return names.join(", ")
  return say(t, "agentAndMore", `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`, {
    value0: names.slice(0, 3).join(", "),
    value1: names.length - 3,
  })
}

/** "12 runs · 5 changes · 2 refused", or a plain sentence when it was idle. */
export function weekPhrase(card: Pick<AgentCard, "runs" | "actions" | "refusals" | "window_days">, t?: Words): string {
  if (card.runs === 0 && card.actions === 0 && card.refusals === 0) {
    return say(t, "agentNoRunsInDays", `Has not run in the last ${card.window_days} days`, { value0: card.window_days })
  }
  const parts = [
    say(
      t,
      card.runs === 1 ? "agentRunCountOne" : "agentRunCountMany",
      `${card.runs} ${card.runs === 1 ? "run" : "runs"}`,
      { value0: card.runs },
    ),
    say(
      t,
      card.actions === 1 ? "agentChangeCountOne" : "agentChangeCountMany",
      `${card.actions} ${card.actions === 1 ? "change" : "changes"}`,
      { value0: card.actions },
    ),
  ]
  if (card.refusals > 0) parts.push(say(t, "agentRefusedCount", `${card.refusals} refused`, { value0: card.refusals }))
  return parts.join(" · ")
}

/** The Review step's one sentence, as an agent is made: who it acts for, its limit, where, and the record. */
export function governanceSentence(name: string, channels: number, t?: Words): string {
  const where =
    channels === 0
      ? say(t, "agentWhereAnywhereAsked", "wherever it is asked")
      : channels === 1
        ? say(t, "agentWhereOneChannel", "in the one channel you chose")
        : say(t, "agentWhereChannels", `in the ${channels} channels you chose`, { value0: channels })
  return say(
    t,
    "agentGovernanceSentence",
    `${name} acts for you. It can do only what you can, ${where}, and every action is on the record.`,
    { value0: name, value1: where },
  )
}
