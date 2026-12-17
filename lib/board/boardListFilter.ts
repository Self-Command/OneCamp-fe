import { app_board_path } from "@/types/paths"

/**
 * The boards list's filters (miro-46 1 and 3): whose boards (owner=mine, the
 * viewer's own; owner=shared, every other one they may read) and where they
 * are linked (project=<uuid>, or team=<uuid> for every project of the team).
 * The page's address is the one place they live, so a filtered list is a
 * link, Back steps through the filters, and the list's request reads the
 * same three. A project and a team at once is no list the server makes, so
 * the project, the narrower, stands; anything else unknown is dropped. Pure.
 */
export type BoardOwner = "mine" | "shared"

export interface BoardFilter {
  owner: BoardOwner | null
  project: string | null
  team: string | null
}

export const NO_FILTER: BoardFilter = { owner: null, project: null, team: null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const idOf = (v: string | null) => (v && UUID.test(v.trim()) ? v.trim() : null)

/** The filter an address says. */
export function readBoardFilter(params: Pick<URLSearchParams, "get">): BoardFilter {
  const owner = params.get("owner")
  const project = idOf(params.get("project"))
  return { owner: owner === "mine" || owner === "shared" ? owner : null, project, team: project ? null : idOf(params.get("team")) }
}

/** The filter as parameters, for an address or the list's request: "owner=mine&project=<uuid>"; "" for none. */
export function boardFilterParams(f: BoardFilter): string {
  const p = new URLSearchParams()
  if (f.owner) p.set("owner", f.owner)
  if (f.project) p.set("project", f.project)
  else if (f.team) p.set("team", f.team)
  return p.toString()
}

/** The boards list at `f`, keeping whatever else the address (`current`) holds. */
export function boardsHref(f: BoardFilter, current = ""): string {
  const rest = new URLSearchParams(current)
  for (const k of ["owner", "project", "team"]) rest.delete(k)
  const q = [rest.toString(), boardFilterParams(f)].filter(Boolean).join("&")
  return q ? `${app_board_path}?${q}` : app_board_path
}

export const isFiltered = (f: BoardFilter) => !!(f.owner || f.project || f.team)

type Word = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string
const say = (translate: Word | undefined, key: string, english: string, value0?: string | number) =>
  translate ? translate(key, { defaultValue: english, value0 }) : english

/** What an empty list says under `f`; `place` names its project or team. */
export function emptyCopy(f: BoardFilter, place = "", translate?: Word): { title: string; description: string } {
  if (f.project || f.team) {
    const where = f.project
      ? place || say(translate, "boardThisProject", "this project")
      : say(translate, "boardTeamProjects", `${place || "this team"}'s projects`, place || say(translate, "boardThisTeam", "this team"))
    return {
      title:
        f.owner === "mine"
          ? say(translate, "boardEmptyLinkedMine", `None of your boards are linked to ${where} yet.`, where)
          : f.owner === "shared"
            ? say(translate, "boardEmptyLinkedShared", `Nothing shared with you is linked to ${where} yet.`, where)
            : say(translate, "boardEmptyLinkedAny", `No boards linked to ${where} yet.`, where),
      description: f.project
        ? say(translate, "boardEmptyLinkHintProject", "To link one, open the project's Attachments tab and choose Link a doc or board.")
        : say(translate, "boardEmptyLinkHintTeam", "To link one, open a project's Attachments tab and choose Link a doc or board."),
    }
  }
  return f.owner === "shared"
    ? {
        title: say(translate, "boardEmptySharedTitle", "Nothing shared with you yet."),
        description: say(translate, "boardEmptySharedDesc", "Boards someone shares with you, or with the whole workspace, show here."),
      }
    : {
        title: say(translate, "boardEmptyMineTitle", "No boards of yours yet."),
        description: say(translate, "boardEmptyMineDesc", "Boards you make show here."),
      }
}

/** Why a filter was let go: its project or team isn't there, or isn't the viewer's. */
export const unavailableLine = (f: BoardFilter, translate?: Word) =>
  f.team
    ? say(translate, "boardFilterTeamUnavailable", "That team isn't available.")
    : say(translate, "boardFilterProjectUnavailable", "That project isn't available.")
