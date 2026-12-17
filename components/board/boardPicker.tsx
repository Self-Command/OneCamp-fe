"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * Pick a board, for what it is picked for (PURPOSES), most recently edited
 * first, with a search. A dialog on a computer, the shared sheet on a phone
 * (ResponsiveDialog). Loaded when first opened.
 * - "present" (calls package B): the boards you may edit, and New board. The
 *   server presents only a board its presenter may edit (board_not_editable),
 *   so the list asks for those alone (GET /board/getBoardList?editable=1). New
 *   board asks the call for one (new_board): the server makes it, shares it
 *   with the call's conversation and puts it on the stage.
 * - "show" (a doc's "/whiteboard", miro-34): every board you can open, since
 *   the doc shows it read-only, to whoever else can open it too.
 */

import * as React from "react"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { SearchInput } from "@/components/ui/search-input"
import { ErrorState } from "@/components/ui/error-state"
import { EmptyState } from "@/components/ui/empty-state"
import { ListSkeleton } from "@/components/ui/ListSkeleton"
import { Button } from "@/components/ui/button"
import { useFetch } from "@/hooks/useFetch"
import { useDebounce } from "@/hooks/useDebounce"
import { useRelativeTime } from "@/hooks/useRelativeTime"
import { OWN_ERRORS } from "@/lib/axiosInstance"
import { ix } from "@/lib/ui/interactive"
import { Plus, Presentation } from "@/lib/icons"
import { BoardsGet } from "@/services/endpoints/boards"
import type { BoardListItem, BoardListResponse } from "@/types/board"

export type BoardPurpose = "present" | "show"

const PURPOSES: Record<
  BoardPurpose,
  {
    title: string
    titleKey: string
    description: string
    descriptionKey: string
    editable: boolean
    search: string
    searchKey: string
    none: string
    noneKey: string
    noneMatch: string
    noneMatchForKey: string
    noneHint: string
    noneHintKey: string
  }
> = {
  present: {
    title: "Present a board",
    titleKey: "boardPickerPresentTitle",
    description: "Everyone in the call sees it on the stage.",
    descriptionKey: "boardPickerPresentDesc",
    editable: true,
    search: "Search boards you can edit",
    searchKey: "boardPickerPresentSearch",
    none: "No boards you can edit yet",
    noneKey: "boardPickerPresentNone",
    noneMatch: "No boards you can edit match",
    noneMatchForKey: "boardPickerPresentNoneMatchFor",
    noneHint: "Make a new one to draw on together.",
    noneHintKey: "boardPickerPresentNoneHint",
  },
  show: {
    title: "Show a whiteboard",
    titleKey: "boardPickerShowTitle",
    description: "It stays live in the doc, for whoever can open the board.",
    descriptionKey: "boardPickerShowDesc",
    editable: false,
    search: "Search boards",
    searchKey: "boardPickerShowSearch",
    none: "No boards yet",
    noneKey: "boardPickerShowNone",
    noneMatch: "No boards match",
    noneMatchForKey: "boardPickerShowNoneMatchFor",
    noneHint: "Boards you make or are added to show here.",
    noneHintKey: "boardPickerShowNoneHint",
  },
}

/** One board to pick: its name, and when it was last changed. */
function BoardRow({ board, onPick }: { board: BoardListItem; onPick: (board: string, title: string) => void }) {
    const { t: i18nT } = useTranslation();
  
  const edited = useRelativeTime(board.board_updated_at ?? null)
  const title = !board.board_title || board.board_title === "Untitled board" ? i18nT("untitledBoard") : board.board_title
  return (
    <button type="button" onClick={() => onPick(board.board_uuid, title)} {...ix("row")} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left">
      <Presentation className="size-4 shrink-0 text-ink-3" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-ui font-medium text-ink">{title}</span>
        {edited ? <span className="text-meta text-ink-3">{i18nT("edited2")}{" "}{edited}</span> : null}
      </span>
    </button>
  )
}

export default function BoardPicker({
  purpose = "present",
  onPick,
  onNew,
  onClose,
}: {
  purpose?: BoardPurpose
  onPick: (board: string, title: string) => void
  /** New board, where the purpose makes one (a call's stage). */
  onNew?: () => void
  onClose: () => void
}) {
    const { t: i18nT } = useTranslation();
  
  const words = PURPOSES[purpose]
  const title = i18nT(words.titleKey, { defaultValue: words.title })
  const description = i18nT(words.descriptionKey, { defaultValue: words.description })
  const searchWords = i18nT(words.searchKey, { defaultValue: words.search })
  const none = i18nT(words.noneKey, { defaultValue: words.none })
  const noneHint = i18nT(words.noneHintKey, { defaultValue: words.noneHint })
  const [search, setSearch] = React.useState("")
  const term = useDebounce(search, 350)
  const emptyTitle = term
    ? i18nT(words.noneMatchForKey, { defaultValue: `${words.noneMatch} “${term}”`, value0: term })
    : none
  const { data, isLoading, isError, mutate } = useFetch<BoardListResponse>(
    `${BoardsGet.GetBoardList}?${words.editable ? "editable=1&" : ""}pageSize=30&pageIndex=0${term ? `&search=${encodeURIComponent(term)}` : ""}`,
    undefined,
    undefined,
    OWN_ERRORS,
  )
  const boards = data?.data?.boards ?? []

  const pick = (board: string, title: string) => {
    onClose()
    onPick(board, title)
  }
  const makeNew = () => {
    onClose()
    onNew?.()
  }
  return (
    <ResponsiveDialog
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {i18nT("cancel")}</Button>
          {onNew ? (
            <Button onClick={makeNew} className="gap-1.5">
              <Plus aria-hidden />
              {i18nT("newBoard")}</Button>
          ) : null}
        </>
      }
    >
      <SearchInput value={search} onValueChange={setSearch} aria-label={searchWords} placeholder={searchWords} />
      <div className="mt-3 flex max-h-[min(50vh,420px)] flex-col gap-0.5 overflow-y-auto">
        {isError ? (
          <ErrorState subject="your boards" subjectKey="errorLoadYourBoards" onRetry={() => void mutate()} compact />
        ) : isLoading && !data ? (
          <ListSkeleton rows={4} showAvatar={false} />
        ) : boards.length === 0 ? (
          <EmptyState
            title={emptyTitle}
            description={noneHint}
            headingLevel={3}
          />
        ) : (
          boards.map((b) => <BoardRow key={b.board_uuid} board={b} onPick={pick} />)
        )}
      </div>
    </ResponsiveDialog>
  )
}
