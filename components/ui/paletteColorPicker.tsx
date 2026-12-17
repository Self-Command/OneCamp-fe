"use client"
import { useTranslation } from "@/lib/utils/i18n";

// A colour for a status or a field option (design v3, work.md W48): the camp
// hues, each a named swatch. Writes the name the server stores
// (lib/taskStatus STORED_NAME), so what was saved before still reads.
// `hues` narrows the choice (a status offers only its category's hues).

import { useState } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { STORED_NAME, colorDot, statusHueOf, type StatusHue } from "@/lib/taskStatus"
import { Check } from "@/lib/icons"
import { cn } from "@/lib/utils/helpers/cn"

const HUE_KEYS: Record<StatusHue, string> = {
  neutral: "colourGrey",
  sun: "colourSun",
  moss: "colourMoss",
  lake: "colourLake",
  sky: "colourSky",
  dusk: "colourDusk",
  berry: "colourBerry",
}

const ALL: StatusHue[] = ["neutral", "sky", "lake", "moss", "sun", "berry", "dusk"]

/** `label` names what it colours ("Blog"), so a list of them reads apart. */
export function ColorPicker({ value, onChange, disabled, hues = ALL, label }: { value: string; onChange: (c: string) => void; disabled?: boolean; hues?: StatusHue[]; label?: string }) {
    const { t: i18nT } = useTranslation();
  
  const [open, setOpen] = useState(false)
  const current = statusHueOf(value)
  const currentName = i18nT(HUE_KEYS[current])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-touch-target=""
          aria-label={label ? i18nT("colourOf3", { value0: (label), value1: currentName }) : i18nT("colour2", { value0: currentName })}
          className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
        >
          <span className={cn("size-3 rounded-full", colorDot(value))} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-1.5" align="start">
        <div className="flex gap-1" role="listbox" aria-label={i18nT("colour")}>
          {hues.map((h) => {
            const stored = STORED_NAME[h]
            const on = h === current
            const name = i18nT(HUE_KEYS[h])
            return (
              <button
                key={h}
                type="button"
                role="option"
                aria-selected={on}
                aria-label={name}
                title={name}
                onClick={() => {
                  setOpen(false)
                  onChange(stored)
                }}
                className={cn("flex size-7 items-center justify-center rounded-md hover:bg-hover", on && "bg-press")}
              >
                <span className={cn("flex size-4 items-center justify-center rounded-full text-white", colorDot(stored))}>
                  {on && <Check className="size-2.5" aria-hidden="true" />}
                </span>
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
