"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * The search page's order (best match, newest, oldest), beside its count: a
 * chunk of its own, as it shows only once there are results, so the page's
 * first load carries neither it nor its menu (app/firstLoad.test.ts).
 */
import { ChevronDown } from "@/lib/icons"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { QuerySort } from "@/lib/search/queryApi"

const SORT_LABELS: Record<QuerySort, { key: string; fallback: string }> = {
    best: { key: "sortBestLower", fallback: "best match" },
    newest: { key: "sortNewestLower", fallback: "newest" },
    oldest: { key: "sortOldestLower", fallback: "oldest" },
}

/** The order the results are in: a key or an answer leaves it as it is. */
export function SortMenu({ sort, onSort }: { sort: QuerySort; onSort: (sort: QuerySort) => void }) {
      const { t: i18nT } = useTranslation();
    
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="xs" className="-ml-1 shrink-0 gap-0.5 text-ink-3">
                    {i18nT("sortedBy")}{" "}{i18nT(SORT_LABELS[sort].key, { defaultValue: SORT_LABELS[sort].fallback })}
                    <ChevronDown className="size-3" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
                <DropdownMenuRadioGroup value={sort} onValueChange={(v) => onSort(v as QuerySort)}>
                    <DropdownMenuRadioItem value="best">{i18nT("bestMatch")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="newest">{i18nT("newest")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="oldest">{i18nT("oldest")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
