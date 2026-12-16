"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { ArrowLeft, ArrowRightToLine, ChevronRight, Loader2 } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { SearchInput } from "@/components/ui/search-input"
import { ErrorState } from "@/components/ui/error-state"
import { ToastAction } from "@/components/ui/toast"
import { NodeMark, markOfRow } from "@/components/docFiles/NodeMark"
import { toast } from "@/hooks/use-toast"
import { useFetch } from "@/hooks/useFetch"
import { holdsChildren } from "@/lib/docs/docNode"
import { ix } from "@/lib/ui/interactive"
import { cn } from "@/lib/utils/helpers/cn"
import { isComposingKey } from "@/lib/keys/ime"
import { ancestorsKey, childrenKey, listKey, type Envelope } from "@/services/docGraphService"
import { searchDocs, type FoundDoc } from "@/services/docChromeService"
import { moveAll, moveReason, planMove, type MoveItem, type MoveStop } from "@/lib/docMove"
import type { DocAncestors, DocChildren, DocList, DocMovePreview, DocMoveTarget, DocSpace } from "@/types/docGraph"
import { DocIcon } from "./DocIcon"
import { ChromeSheet } from "./chrome/Sheet"
import { ChoiceCards, InlineError } from "./chrome/parts"
import { apiErrorMessage } from "@/lib/utils/apiError"
import { saidHere } from "@/lib/http/saidHere"
import { navigate } from "./chrome/pageFacts"
import { peekStagedDrop, releaseStagedDrop } from "./chrome/stagedDrop"
import { peekStagedMove, releaseStagedMove } from "./chrome/stagedMove"
import { useHandoff } from "@/hooks/useHandoff"
import { useDoc } from "./chrome/useDoc"


/** Where something can go: a page or a folder, or the top of its space. */
interface Target {
  uuid: string | null
  title: string
  icon?: string
  path?: string
}

/** How many places a level of Docs & Files lists. */
const LEVEL_LIMIT = 100

/** Docs the search finds, as it is typed (180 ms after the last key), newest answer only. */
function useFoundDocs(query: string): { docs: FoundDoc[] | null; failed: boolean } {
  const [state, setState] = React.useState<{ docs: FoundDoc[] | null; failed: boolean }>({ docs: null, failed: false })
  React.useEffect(() => {
    const q = query.trim()
    if (!q) {
      setState({ docs: null, failed: false })
      return
    }
    const ctl = new AbortController()
    const t = setTimeout(() => {
      searchDocs(q, ctl.signal)
        .then((docs) => setState({ docs, failed: false }))
        .catch(() => {
          if (!ctl.signal.aborted) setState({ docs: [], failed: true })
        })
    }, 180)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [query])
  return state
}

/** What a move's access prompt says, from the server's preview (A5). Pure. */
type Word = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string
const say = (translate: Word | undefined, key: string, english: string, value0?: string | number) =>
  translate ? translate(key, { defaultValue: english, value0 }) : english

export function adoptWording(p: Pick<DocMovePreview, "pages">, parent: string, translate?: Word): { label: string; description: string } {
  const n = (p.pages ?? 1) - 1
  const pages = n === 1 ? " So does the page under it that you have full access to." : n > 1 ? ` So do the ${n} pages under it that you have full access to.` : ""
  return {
    label: say(translate, "docMoveAdoptLabel", "Use the new parent's access"),
    description:
      n === 1
        ? say(translate, "docMoveAdoptDescOne", `The same people and teams as “${parent}” can open it.${pages}`, parent)
        : n > 1
          ? say(translate, "docMoveAdoptDescMany", `The same people and teams as “${parent}” can open it.${pages}`, parent)
          : say(translate, "docMoveAdoptDescOnly", `The same people and teams as “${parent}” can open it.`, parent),
  }
}

/**
 * What keeping its access means, from the preview: a move into a project's
 * or team's space, or out of one, changes who can open the page all the
 * same. Pure.
 */
export function keepWording(p: Pick<DocMovePreview, "space" | "was">, translate?: Word): string {
  if (p.space) {
    return say(translate, "docMoveKeepSpace", `Its own people and teams keep it, and everyone in “${p.space.name}” can open it too.`, p.space.name)
  }
  if (p.was) {
    return say(translate, "docMoveKeepWas", `Its own people and teams keep it, and being in “${p.was.name}” no longer opens it.`, p.was.name)
  }
  return say(translate, "docMoveKeepAll", "Everyone who can open it now still can, and nobody else.")
}

const itemsWord = (items: MoveItem[], translate?: Word) =>
  items.length === 1
    ? `“${items[0].title.trim() || say(translate, "untitled", "Untitled")}”`
    : say(translate, "docMoveItemsMany", `${items.length} items`, items.length)

/** What Move to… moves. */
export type MoveToProps = { onClose(): void } & (
  /** The open page (More), the blocks B1 staged from it, or a page dropped on a breadcrumb. */
  | { docId: string }
  /** Rows of Docs & Files, one or several, and the way down to where they are, the top first. */
  | { items: MoveItem[]; space?: DocSpace; start: MoveStop[] }
)

/**
 * Move to… (B6; structure.md P0.5, PROGRAM D-1 "moving a page asks what to
 * do about access"), for the open page and for Docs & Files' rows, one or
 * several (docs F1b). The open page searches for where it goes, or chooses
 * the top of Docs; rows go down a level at a time from where they are (the
 * pages and folders there: a file or a link holds nothing, and nothing goes
 * into itself), and Move here moves them to the level shown. Every move is
 * planned as every other way of moving one plans it (planMove): when it
 * would change who can open it, it says how many people lose or gain access,
 * and why, and asks: into a page, the open page may keep its access or use
 * the new parent's; rows keep theirs, as a drag does. Undo puts what moved
 * back where it was (lib/docMove moveAll). Opened from B1's block menu with
 * blocks staged, it moves those blocks instead ("Move 3 blocks to…"), or
 * with a child page's block, it moves that page (its block follows it, docs
 * C7a).
 */
export default function MoveToDialog(props: MoveToProps) {
    const { t: i18nT } = useTranslation();
  
  const { onClose } = props
  const rows = "items" in props ? props : null
  const openDocId = "docId" in props ? props.docId : ""
  const staged = useHandoff(() => (openDocId ? peekStagedMove(openDocId) : null), releaseStagedMove)
  // Another page to move: dropped on a breadcrumb, its new parent already
  // chosen, or a child page's block, its new parent to choose here.
  const drop = useHandoff(() => (openDocId && !staged ? peekStagedDrop(openDocId) : null), releaseStagedDrop)
  const docId = drop?.page.uuid ?? openDocId
  const doc = useDoc(docId)
  const above = useFetch<Envelope<DocAncestors>>(docId && !staged ? ancestorsKey(docId) : "", undefined, undefined, OWN_ERRORS).data?.data
  const recent = useFetch<Envelope<DocList>>(rows ? "" : listKey("recent", { limit: 12 }), undefined, undefined, OWN_ERRORS).data?.data
  const title = (drop && drop.page.uuid !== openDocId ? drop.page.title : doc?.doc_title)?.trim() || i18nT("untitled")
  const parentNow = above?.ancestors?.[above.ancestors.length - 1]
  const items = React.useMemo<MoveItem[]>(() => rows?.items ?? [{ id: docId, title, from: parentNow?.uuid ?? null }], [rows?.items, docId, title, parentNow?.uuid])
  const space: DocSpace = rows?.space ?? "workspace"
  const [chosen, setChosen] = React.useState<Target | null>(null)
  const [preview, setPreview] = React.useState<DocMovePreview | null>(null)
  const [access, setAccess] = React.useState<"keep" | "adopt">("adopt")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")

  /** Where an item goes: under a page or a folder, or the top of its space. */
  const moveTarget = (item: MoveItem, target: Target): DocMoveTarget => ({ doc_uuid: item.id, ...(target.uuid ? { parent_uuid: target.uuid } : { space }), place: "last" })

  const finish = async (target: Target, how: "keep" | "adopt") => {
    setBusy(true)
    setError("")
    try {
      if (staged) {
        await staged.moveTo(target.uuid!)
        toast({
          title: i18nT("movedTo", { value0: (staged.count === 1 ? i18nT("t1Block") : i18nT("blocks", { value0: (staged.count) })), value1: (target.title) }),
          action: (
            <ToastAction altText={i18nT("docMoveOpenNamed", { defaultValue: `Open ${target.title}`, value0: target.title })} onClick={() => navigate(`/app/doc/${target.uuid}`)}>
              {i18nT("open")}</ToastAction>
          ),
        })
        onClose()
        return
      }
      const done = await moveAll(items, (item) => ({ ...moveTarget(item, target), access: target.uuid ? how : "keep" }), space)
      if (done.error !== undefined) {
        const why = apiErrorMessage(
          done.error,
          done.moved.length
            ? i18nT("docMoveRestNot")
            : items.length === 1
              ? i18nT("docMoveOneFailed")
              : i18nT("docMoveNothingFailed"),
        )
        setError(done.moved.length ? i18nT("ofMoved", { value0: (done.moved.length), value1: (items.length), value2: (why) }) : why)
        return
      }
      const one = items.length === 1
      const undo = done.undo
      toast({
        title: rows ? i18nT("movedTo", { value0: itemsWord(items, i18nT), value1: (target.title.trim() || i18nT("movedToUntitled")) }) : target.uuid ? i18nT("movedTo2", { value0: (target.title) }) : i18nT("movedToTheTopOf"),
        description: done.results.some((r) => r.access === "adopt") ? i18nT("itHasItsNewParent") : undefined,
        action: undo ? (
          <ToastAction
            altText={one ? i18nT("docMoveMoveItBack") : i18nT("docMoveMoveThemBack")}
            onClick={() =>
              void undo().catch((e: unknown) =>
                toast({ variant: "destructive", title: one ? i18nT("itDidnTMoveBack") : i18nT("theyDidnTMoveBack"), description: apiErrorMessage(e, one ? i18nT("moveItFromItsNew") : i18nT("moveThemFromTheirNew")) }),
              )
            }
          >
            {i18nT("undo")}</ToastAction>
        ) : undefined,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error && staged ? e.message : saidHere(e, i18nT("itDidnTMoveTry")))
    } finally {
      setBusy(false)
    }
  }

  const choose = async (target: Target) => {
    setError("")
    if (staged) return void finish(target, "keep")
    setChosen(target)
    setBusy(true)
    try {
      // The open page may take its new parent's access; rows keep theirs, as a drag does.
      let how: "keep" | "adopt" = "keep"
      for (const item of items) {
        const plan = await planMove(moveTarget(item, target), !rows)
        if (plan.ask) {
          setPreview(plan.preview)
          setAccess(plan.preview.lose || rows ? "keep" : "adopt")
          return
        }
        how = plan.access
      }
      await finish(target, how)
    } catch (e) {
      setChosen(null)
      setError(saidHere(e, i18nT("couldnTCheckWhoD")))
    } finally {
      setBusy(false)
    }
  }

  // A dropped page goes straight to the question about its access.
  const asked = React.useRef(false)
  React.useEffect(() => {
    const target = drop?.target
    if (!target || asked.current) return
    asked.current = true
    void choose({ uuid: target.uuid, title: target.title, icon: target.icon })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the staged drop
  }, [drop])

  const heading = staged
    ? staged.count === 1
      ? i18nT("docMoveHeadingOneBlock")
      : i18nT("docMoveHeadingBlocks", { defaultValue: `Move ${staged.count} blocks to…`, value0: staged.count })
    : drop && !drop.page.title && drop.page.uuid !== openDocId
      ? i18nT("docMoveHeadingPage")
      : i18nT("docMoveHeadingItems", { defaultValue: `Move ${itemsWord(items, i18nT)} to…`, value0: itemsWord(items, i18nT) })

  if (chosen && preview) {
    const adopt = adoptWording(preview, chosen.title, i18nT)
    const reason = items.length === 1 ? moveReason(preview, items[0].title.trim() || i18nT("untitled"), i18nT) : null
    const where = chosen.uuid || rows
      ? i18nT("docMoveWhereParent", { defaultValue: `into “${chosen.title.trim() || i18nT("untitled")}”`, value0: chosen.title.trim() || i18nT("untitled") })
      : i18nT("docMoveWhereTop")
    return (
      <ChromeSheet
        onClose={onClose}
        title={preview.summary}
        description={i18nT("moving", { value0: itemsWord(items, i18nT), value1: where, value2: reason ? ` ${reason}` : "" })}
        data-doc-move-dialog="access"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setChosen(null)
                setPreview(null)
              }}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {i18nT("back")}</Button>
            <Button size="sm" busy={busy} onClick={() => void finish(chosen, access)} data-doc-move-confirm="">
              {i18nT("move")}</Button>
          </>
        }
      >
        {/* Rows keep their access, and to the top of Docs there is no parent's access to take: the question is the move. */}
        {chosen.uuid && !rows ? (
          <ChoiceCards
            label={i18nT("whatHappensToWhoCan")}
            value={access}
            onChange={setAccess}
            choices={[
              { value: "keep", label: i18nT("keepItsCurrentAccess"), description: keepWording(preview, i18nT) },
              { value: "adopt", label: adopt.label, description: adopt.description },
            ]}
          />
        ) : null}
        <InlineError>{error}</InlineError>
      </ChromeSheet>
    )
  }

  if (rows) return <ChooseLevel items={items} space={rows.space} start={rows.start} heading={heading} busy={busy} error={error} onChoose={choose} onClose={onClose} />
  return <ChoosePage docId={docId} parentNow={parentNow?.uuid} staged={!!staged} recent={recent} heading={heading} busy={busy} chosen={chosen} error={error} onChoose={choose} onClose={onClose} />
}

/** The open page's places: the search's answers, or recent pages and the top of Docs. */
function ChoosePage({
  docId,
  parentNow,
  staged,
  recent,
  heading,
  busy,
  chosen,
  error,
  onChoose,
  onClose,
}: {
  docId: string
  parentNow?: string
  staged: boolean
  recent?: DocList
  heading: string
  busy: boolean
  chosen: Target | null
  error: string
  onChoose: (target: Target) => void
  onClose: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const [query, setQuery] = React.useState("")
  const found = useFoundDocs(query)
  const [active, setActive] = React.useState(0)
  const listId = React.useId()

  const options: Target[] = React.useMemo(() => {
    const rows: Target[] = []
    if (!staged && !query.trim() && parentNow) rows.push({ uuid: null, title: i18nT("docs"), path: i18nT("docMoveTopLevel") })
    const docs = found.docs ?? (query.trim() ? [] : (recent?.docs ?? []).map((d) => ({ doc_uuid: d.doc_uuid, doc_title: d.doc_title, doc_icon: d.doc_icon, path: d.path })))
    for (const d of docs as (FoundDoc & { path?: { doc_title?: string; redacted?: boolean }[] })[]) {
      if (d.doc_uuid === docId || d.doc_uuid === (staged ? undefined : parentNow)) continue
      rows.push({ uuid: d.doc_uuid, title: d.doc_title?.trim() || i18nT("untitled"), icon: d.doc_icon, path: d.path?.map((c) => (c.redacted ? "…" : c.doc_title || i18nT("untitled"))).join(" › ") || undefined })
    }
    return rows
  }, [staged, query, found.docs, recent, docId, parentNow])

  React.useEffect(() => setActive(0), [query])

  return (
    <ChromeSheet onClose={onClose} title={heading} size="md" data-doc-move-dialog="choose">
      <div>
        <SearchInput
          value={query}
          onValueChange={setQuery}
          placeholder={i18nT("searchForAPage")}
          aria-label={i18nT("searchForAPage")}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
          onKeyDown={(e) => {
            // An input method's Enter picks its word: it never moves the page.
            if (isComposingKey(e.nativeEvent)) return
            if (e.key === "ArrowDown" && options.length) {
              e.preventDefault()
              setActive((i) => (i + 1) % options.length)
            } else if (e.key === "ArrowUp" && options.length) {
              e.preventDefault()
              setActive((i) => (i - 1 + options.length) % options.length)
            } else if (e.key === "Enter" && options[active] && !busy) {
              e.preventDefault()
              onChoose(options[active])
            }
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <p className="px-1 text-meta font-medium text-ink-3">{query.trim() ? i18nT("pages") : i18nT("recent")}</p>
        <ul id={listId} role="listbox" aria-label={i18nT("whereToMoveIt")} className="flex max-h-[min(50dvh,320px)] flex-col overflow-y-auto">
          {options.map((o, i) => (
            <li
              key={o.uuid ?? "top"}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => !busy && onChoose(o)}
              data-doc-move-target={o.uuid ?? "top"}
              className={cn("flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5", i === active && "bg-hover")}
            >
              {o.uuid ? <DocIcon icon={o.icon} id={o.uuid} size={18} /> : <ArrowRightToLine aria-hidden="true" className="size-[18px] text-ink-3" />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-ui text-ink">{o.title}</span>
                {o.path ? <span className="truncate text-meta text-ink-3">{o.path}</span> : null}
              </span>
              {busy && chosen?.uuid === o.uuid ? <Loader2 aria-label={i18nT("checking3")} className="size-4 animate-spin text-ink-3" /> : null}
            </li>
          ))}
          {options.length === 0 ? (
            <li className="px-2 py-6 text-center text-ui-sm text-ink-3">
              {found.failed ? i18nT("searchIsnTAnsweringTry") : query.trim() ? (found.docs ? i18nT("noPageIsCalledThat") : i18nT("searching")) : i18nT("searchForThePageTo")}
            </li>
          ) : null}
        </ul>
      </div>
      <InlineError>{error}</InlineError>
    </ChromeSheet>
  )
}

/**
 * Rows' places, a level at a time from where they are: the pages and folders
 * there, each opening the level inside it, and Back up the way it came. Move
 * here chooses the level shown.
 */
function ChooseLevel({
  items,
  space,
  start,
  heading,
  busy,
  error,
  onChoose,
  onClose,
}: {
  items: MoveItem[]
  space?: DocSpace
  start: MoveStop[]
  heading: string
  busy: boolean
  error: string
  onChoose: (target: Target) => void
  onClose: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const [path, setPath] = React.useState<MoveStop[]>(start)
  const at = path[path.length - 1] ?? { id: null, title: "" }
  const moving = React.useMemo(() => new Set(items.map((i) => i.id)), [items])
  const key = at.id ? childrenKey(at.id, { limit: LEVEL_LIMIT }) : space ? childrenKey(null, { space, limit: LEVEL_LIMIT }) : ""
  const level = useFetch<Envelope<DocChildren>>(key, undefined, undefined, OWN_ERRORS)
  const places = (level.data?.data?.nodes ?? []).filter((n) => n.uuid && !n.redacted && holdsChildren(n.node_kind) && !moving.has(n.uuid))
  // Where they all are already: moving them there would change nothing.
  const here = items.every((i) => i.from === at.id)
  const where = at.title.trim() || i18nT("untitled")
  const up = path.length > 1 ? path[path.length - 2] : null

  return (
    <ChromeSheet
      onClose={onClose}
      title={heading}
      size="md"
      data-doc-move-dialog="choose"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {i18nT("cancel")}</Button>
          <Button size="sm" busy={busy} disabled={here} onClick={() => onChoose({ uuid: at.id, title: at.title })} className="gap-1.5">
            {i18nT("moveHere")}</Button>
        </>
      }
    >
      <div className="flex min-h-9 items-center gap-1.5">
        {up ? (
          <button
            type="button"
            aria-label={i18nT("backTo", { value0: (up.title.trim() || i18nT("backToUntitled")) })}
            onClick={() => setPath((p) => p.slice(0, -1))}
            {...ix("icon")}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-2"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <span className="min-w-0 truncate text-ui font-medium text-ink" data-move-at={at.id ?? "top"}>
          {where}
        </span>
        {here ? <span className="shrink-0 text-meta text-ink-3">{items.length === 1 ? i18nT("docMoveIsHereNow") : i18nT("docMoveAreHereNow")}</span> : null}
      </div>
      {level.isLoading && !level.data ? (
        <div className="flex h-24 items-center justify-center text-ink-3">
          <Loader2 className="size-4 animate-spin" aria-label={i18nT("loading4")} />
        </div>
      ) : level.isError && !level.data ? (
        // A failed read of this level, said with Try again: "Nothing to move into here." said it was empty (UX review A27).
        <ErrorState compact subject="the pages and folders here" subjectKey="errorLoadThePagesAndFoldersHere" onRetry={() => void level.mutate()} className="rounded-xl bg-sunken px-3" />
      ) : places.length === 0 ? (
        <p className="rounded-xl bg-sunken px-3 py-6 text-center text-ui-sm text-ink-3">{i18nT("nothingToMoveIntoHere")}</p>
      ) : (
        <ul aria-label={i18nT("placesToMoveTo")} className="flex max-h-[min(50dvh,340px)] flex-col gap-px overflow-y-auto">
          {places.map((n) => (
            <li key={n.uuid}>
              <button
                type="button"
                aria-label={n.title?.trim() || i18nT("untitled")}
                onClick={() => setPath((p) => [...p, { id: n.uuid!, title: n.title ?? "" }])}
                {...ix("row", { hue: undefined })}
                className="group flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-ui text-ink pointer-coarse:h-12"
              >
                <NodeMark node={markOfRow(n)} size={16} />
                <span className="min-w-0 flex-1 truncate">{n.title?.trim() || i18nT("untitled")}</span>
                <ChevronRight className="size-4 shrink-0 text-ink-3 transition-transform duration-[140ms] group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <InlineError>{error}</InlineError>
    </ChromeSheet>
  )
}
