"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * A table's edit rules (gsheets-collab-05, airtable-15's write side), in its
 * Share dialog under Who can edit, for its managers: whether a row is its own
 * people's alone, and which columns only the people chosen edit. The server
 * reads them to its managers only (GET /tables/{id}/edit-rules) and takes them
 * whole (PUT), each change at once; a refusal says why in the server's words
 * (the request's toast). It holds them on every write: the grid, the record,
 * the API, AI, forms and imports. Its owner and admins are never ruled. A
 * private table takes no rules: only they open it.
 */

import * as React from "react"
import { AccessCard, AccessTile, ShareHeading, ShareTokenInvite, ShareUserRow, type ShareRole, usersOf } from "@/components/dialog/shareParts"
import { Button } from "@/components/ui/button"
import { EditRulesWait } from "@/components/table/EditRulesWait"
import { useFetch } from "@/hooks/useFetch"
import { OWN_ERRORS } from "@/lib/http/ownErrors"
import { isAppOffline, subscribeConnectivity } from "@/lib/connectivity"
import { Columns3, Lock, Users } from "@/lib/icons"
import { searchPeople } from "@/services/docChromeService"
import { GetEndpointUrl } from "@/services/endPoints"
import { TablesGet } from "@/services/endpoints/tables"
import { setTableEditRules } from "@/services/tableEditingService"
import { isComputed, isFromRow, type TableField } from "@/services/tableService"
import type { TableEditRules } from "@/lib/tables/editLocks"
import type { UserListInterfaceResp, UserProfileDataInterface } from "@/types/user"

/** Where a table's edit rules are read: its SWR key. */
export const editRulesKey = (tableId: string) => `${TablesGet.GetTableEditRules}/${tableId}/edit-rules`

const ROWS = [
  { value: "anyone", label: "Anyone who edits it edits every row", description: "Everyone who edits the table edits each of its rows." },
  {
    value: "owner_or_assignee",
    label: "Only a row's own people edit it",
    description: "The person who added a row, and the people in its people column, edit it. Its owner and admins edit every row.",
  },
]
const NONE = "none"
const EDITS: ShareRole[] = [{ value: "edit", label: "Can edit" }]
const notOffline = () => false

/** The rules as the server takes them: a people column only for a row rule, and only the table's own columns. */
function contract(r: TableEditRules, fields: TableField[]): TableEditRules {
  const own = new Set(fields.map((f) => f.id))
  const columns = Object.fromEntries(Object.entries(r.columns ?? {}).filter(([id]) => own.has(id)))
  const byRow = r.rows_by === "owner_or_assignee"
  return { rows_by: byRow ? "owner_or_assignee" : "anyone", ...(byRow && r.assignee_field ? { assignee_field: r.assignee_field } : {}), columns }
}

/** A member the rules name, as the shared rows draw people: by the workspace's list, or nameless once they've left it. */
const personOf = (id: string, known: Map<string, UserProfileDataInterface>): UserProfileDataInterface =>
  known.get(id) ?? { user_uuid: id, user_name: "", user_email_id: "", user_profile_object_key: "" }

export function EditRules({ tableId, fields, isPrivate }: { tableId: string; fields: TableField[]; isPrivate: boolean }) {
    const { t: i18nT } = useTranslation();
  
  const read = useFetch<{ data: TableEditRules }>(isPrivate ? "" : editRulesKey(tableId), undefined, undefined, OWN_ERRORS)
  const users = useFetch<UserListInterfaceResp>(isPrivate ? "" : GetEndpointUrl.GetAllUser)
  const offline = React.useSyncExternalStore(subscribeConnectivity, isAppOffline, notOffline)
  const given = read.data?.data
  // The server's answer to this dialog's last change, until a newer read comes.
  const [answer, setAnswer] = React.useState<{ to: TableEditRules; over: TableEditRules | undefined } | null>(null)
  const [busy, setBusy] = React.useState(false)
  const known = React.useMemo(() => new Map((users.data?.users ?? []).map((u) => [u.user_uuid, u])), [users.data])

  if (isPrivate) {
    return (
      <section className="mb-4 space-y-2" data-edit-rules="private">
        <ShareHeading>{i18nT("rowsAndColumns")}</ShareHeading>
        <AccessCard
          tile={
            <AccessTile>
              <Lock aria-hidden="true" />
            </AccessTile>
          }
          label={i18nT("onlyItsOwnerAndAdmins")}
          description={i18nT("shareItWithTheWorkspace")}
        />
      </section>
    )
  }
  const shown = answer && answer.over === given ? answer.to : given
  if (!shown) return <EditRulesWait failed={!!read.isError && !offline} offline={offline} retry={() => void read.mutate()} />

  const rules = contract(shown, fields)
  // `own`: the caller says a refusal itself (an invite, under its input, keeping who was picked), so it's handed back.
  const send = async (next: TableEditRules, own = false) => {
    setBusy(true)
    try {
      const to = await setTableEditRules(tableId, contract(next, fields))
      setAnswer({ to, over: given })
      void read.mutate({ data: to }, { revalidate: false })
    } catch (e) {
      // the request's toast says why, in the server's words, unless the caller claims them (own)
      if (own) throw e
    } finally {
      setBusy(false)
    }
  }
  const off = busy || offline
  const name = (id: string) => fields.find((f) => f.id === id)?.name ?? "A column"
  const people = fields.filter((f) => f.type === "people")
  const locked = fields.filter((f) => f.id in rules.columns)
  const lockable = fields.filter((f) => !(f.id in rules.columns) && !isComputed(f) && !isFromRow(f))
  const withColumn = (id: string, named: string[] | null) => {
    const columns = { ...rules.columns }
    if (named) columns[id] = named
    else delete columns[id]
    return { ...rules, columns }
  }
  const byRow = rules.rows_by === "owner_or_assignee"
  const assignee = rules.assignee_field ?? NONE
  return (
    <section className="mb-4 space-y-2" data-edit-rules="">
      <ShareHeading>{i18nT("rowsAndColumns")}</ShareHeading>
      {offline ? <p className="text-ui-sm text-ink-3">{i18nT("youReOfflineChangesWait")}</p> : null}
      <AccessCard
        tile={
          <AccessTile>
            <Users aria-hidden="true" />
          </AccessTile>
        }
        label={ROWS[byRow ? 1 : 0].label}
        description={ROWS[byRow ? 1 : 0].description}
        options={ROWS}
        value={rules.rows_by}
        disabled={off}
        onChange={(v) => void send({ ...rules, rows_by: v as TableEditRules["rows_by"] })}
        data-rows-by={rules.rows_by}
      >
        {byRow ? (
          <div className="mt-3 border-t border-line pt-3" data-assignee-field={assignee}>
            <AccessCard
              className="p-0"
              tile={null}
              label={assignee === NONE ? i18nT("noPeopleColumn") : i18nT("peopleIn", { value0: (name(assignee)) })}
              description={
                people.length === 0
                  ? i18nT("addAPeopleColumnSo")
                  : assignee === NONE
                    ? i18nT("onlyThePersonWhoAdded")
                    : i18nT("theyEditTheirRowsAs")
              }
              options={
                people.length
                  ? [
                      { value: NONE, label: i18nT("noPeopleColumn"), description: i18nT("onlyThePersonWhoAdded") },
                      ...people.map((f) => ({ value: f.id, label: f.name, description: i18nT("thePeopleInEditTheir", { value0: (f.name) }) })),
                    ]
                  : undefined
              }
              value={assignee}
              disabled={off}
              onChange={(v) => void send({ ...rules, assignee_field: v === NONE ? undefined : v })}
            />
          </div>
        ) : null}
      </AccessCard>
      {locked.map((f) => {
        const named = rules.columns[f.id]
        return (
          <AccessCard
            key={f.id}
            data-locked-column={f.id}
            tile={
              <AccessTile>
                <Lock aria-hidden="true" />
              </AccessTile>
            }
            label={i18nT("isLocked", { value0: (f.name) })}
            description={named.length ? i18nT("onlyThesePeopleItsOwner") : i18nT("onlyItsOwnerAndAdmins2")}
            aside={
              <Button variant="ghost" size="sm" disabled={off} aria-label={i18nT("unlock", { value0: (f.name) })} onClick={() => void send(withColumn(f.id, null))}>
                {i18nT("unlock2")}</Button>
            }
          >
            <div className="mt-3 space-y-1">
              {offline ? null : (
                // Kept on the page while a change is on its way (disabled meanwhile), so a refused invite keeps who was picked.
                <fieldset disabled={busy} className="min-w-0">
                  <ShareTokenInvite
                    search={searchPeople}
                    roles={EDITS}
                    defaultRole="edit"
                    existing={new Set(named)}
                    onInvite={async (added) => {
                      await send(withColumn(f.id, [...named, ...usersOf(added).map((u) => u.user_uuid).filter((id) => !named.includes(id))]), true)
                    }}
                  />
                </fieldset>
              )}
              {named.map((id) => (
                <ShareUserRow
                  key={id}
                  user={personOf(id, known)}
                  role="edit"
                  roles={EDITS}
                  canEdit={!off}
                  removeLabel="Stop editing this column"
                  onRemove={() => void send(withColumn(f.id, named.filter((p) => p !== id)))}
                />
              ))}
            </div>
          </AccessCard>
        )
      })}
      {lockable.length ? (
        <AccessCard
          data-lock-column=""
          tile={
            <AccessTile>
              <Columns3 aria-hidden="true" />
            </AccessTile>
          }
          label={i18nT("lockAColumn")}
          description={locked.length ? i18nT("onlyThePeopleYouChoose") : i18nT("noColumnIsLockedLock")}
          options={lockable.map((f) => ({ value: f.id, label: f.name, description: i18nT("onlyThePeopleYouChoose2", { value0: (f.name) }) }))}
          disabled={off}
          onChange={(id) => void send(withColumn(id, []))}
        />
      ) : null}
    </section>
  )
}
