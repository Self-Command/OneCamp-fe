"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { FilterChip } from "@/components/task/filterChip"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import { cn } from "@/lib/utils/helpers/cn"
import { tagTone } from "@/lib/tags"
import { useProjectTags } from "@/hooks/useProjectTags"

/** The board's tag filter: show tasks carrying any of the chosen tags. */
export function TagFilter({ projectId, active, onChange }: { projectId: string; active: string[]; onChange: (tags: string[]) => void }) {
    const { t: i18nT } = useTranslation();
  
  const { tags } = useProjectTags(projectId)
  if (tags.length === 0 && active.length === 0) return null
  const on = (t: string) => active.some((a) => a.toLowerCase() === t.toLowerCase())
  return (
    <Combobox multiple>
      <ComboboxTrigger asChild>
        <FilterChip title={i18nT("tag")} selected={active} />
      </ComboboxTrigger>
      <ComboboxContent label={i18nT("tag")}>
        <ComboboxInput placeholder={i18nT("tag")} />
        <ComboboxList>
          <ComboboxEmpty>{i18nT("noSuchTag")}</ComboboxEmpty>
          {tags.map((t) => (
            <ComboboxItem key={t.name} checked={on(t.name)} value={t.name} onSelect={() => onChange(on(t.name) ? active.filter((a) => a.toLowerCase() !== t.name.toLowerCase()) : [...active, t.name])}>
              <span className={cn("truncate rounded px-1.5 text-xs font-medium", tagTone(t.name))}>{t.name}</span>
              <span className="ml-auto pl-2 text-xs tabular-nums text-ink-3">{t.count}</span>
            </ComboboxItem>
          ))}
          {active.length > 0 && (
            <>
              <ComboboxSeparator />
              <ComboboxItem value="__clear__" keywords={["Clear tags"]} onSelect={() => onChange([])} className="justify-center text-center">
                {i18nT("clearTags")}</ComboboxItem>
            </>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
