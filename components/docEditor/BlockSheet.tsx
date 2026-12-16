"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"
import type { Editor } from "@tiptap/core"
import type { LucideIcon } from "lucide-react"
import { Check, ChevronLeft, ChevronRight } from "@/lib/icons"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { SheetCancel, SheetGroup } from "@/components/ui/sheet-menu"
import { DrawerItem } from "@/components/drawers/drawerItem"
import { useEditionGate } from "@/components/docEditor/registry/gate"
import { useRegistryVersion } from "@/components/docEditor/registry/slots"
import type { BlockMenuRequest } from "@/components/minimal-tiptap/extensions/block-commands/menuRequest"
import { selectedBlocks } from "@/components/minimal-tiptap/extensions/block-selection/blockSelection"
import { blocksOf, chosenLabel, menuRows, type MenuRow } from "./blockMenuRows"

/**
 * THE BLOCK SHEET (B1; small-details M5, M6; perf 5.3): what a 500 ms
 * long-press on a block opens on a phone. The block menu's actions (the
 * registry surface `blockMenu`), as a sheet's rows in their groups: Turn into
 * and Text direction open their lists in the sheet; Move up and Move down
 * keep it open, so a block can be walked several places; Delete is alone and
 * last. On a phone this is how blocks move (there is no handle to drag).
 */

/** What a screen reader hears for each group of rows. */
const GROUP_LABEL: Record<string, string> = { style: "Style", block: "Block", move: "Move", comment: "Comment", ai: "Ask AI", delete: "Delete" }
const GROUP_LABEL_KEYS: Record<string, string> = { style: "style", block: "blockGroup", move: "move", comment: "comment", ai: "askAI", delete: "delete" }

/** Actions after which the sheet stays, following its block. */
const KEEP_OPEN = new Set(["block.moveUp", "block.moveDown"])

export default function BlockSheet({ editor, docId, request, onClose }: { editor: Editor; docId: string; request: BlockMenuRequest; onClose(refocus: boolean): void }) {
    const { t: i18nT } = useTranslation();
  
  const gate = useEditionGate()
  useRegistryVersion()
  const [req, setReq] = React.useState(request)
  const [list, setList] = React.useState<"turn" | "dir" | null>(null)

  // A move keeps the sheet, now standing for the blocks where they went.
  const done = React.useCallback(
    (refocus: boolean, actionId?: string) => {
      if (!actionId || !KEEP_OPEN.has(actionId)) return onClose(refocus)
      setTimeout(() => {
        const chosen = selectedBlocks(editor.state)
        if (chosen) setReq((r) => ({ ...r, blocks: chosen.map((b) => b.pos) }))
        else onClose(false)
      }, 0)
    },
    [editor, onClose],
  )
  const rows = menuRows(editor, docId, gate, req, done, i18nT)
  const blocks = blocksOf(editor, req) ?? []

  const groups: MenuRow[][] = []
  for (const row of rows.main) {
    const last = groups[groups.length - 1]
    if (last && last[0].group === row.group) last.push(row)
    else groups.push([row])
  }
  const item = (row: MenuRow) => (
    <DrawerItem
      key={row.id}
      icon={row.icon as LucideIcon | undefined}
      label={row.label}
      destructive={row.danger}
      onClick={() => (row.list ? setList(row.list) : row.run())}
      trailing={row.list ? <ChevronRight aria-hidden="true" className="size-4 text-ink-3" /> : row.checked ? <Check aria-label={i18nT("current")} className="size-4 text-ink-2" /> : undefined}
    />
  )

  return (
    <Drawer detent="menu" open onOpenChange={(open) => !open && onClose(false)}>
      <DrawerContent data-block-sheet="">
        <div className="w-full pb-2">
          <DrawerTitle className="px-4 pb-1 pt-2 text-meta font-medium text-ink-3">{list === "turn" ? i18nT("turnInto") : list === "dir" ? i18nT("textDirection") : chosenLabel(editor, blocks, gate, i18nT)}</DrawerTitle>
          <DrawerDescription className="sr-only">{i18nT("actionsForTheBlockYou")}</DrawerDescription>
          {list ? (
            <>
              <SheetGroup label={i18nT("back")}>
                <DrawerItem icon={ChevronLeft as LucideIcon} label={i18nT("back")} onClick={() => setList(null)} />
              </SheetGroup>
              <SheetGroup label={list === "turn" ? i18nT("turnInto") : i18nT("textDirection")}>{rows[list].map(item)}</SheetGroup>
            </>
          ) : (
            groups.map((g) => (
              <SheetGroup key={g[0].group} label={GROUP_LABEL_KEYS[g[0].group] ? i18nT(GROUP_LABEL_KEYS[g[0].group], { defaultValue: GROUP_LABEL[g[0].group] }) : i18nT("actions")}>
                {g.map(item)}
              </SheetGroup>
            ))
          )}
          <SheetCancel />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
