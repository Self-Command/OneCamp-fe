"use client"

import * as React from 'react'
import type { Editor } from '@tiptap/react'
import type { FormatAction } from '../../types'
import type { toggleVariants } from '@/components/ui/toggle'
import type { VariantProps } from 'class-variance-authority'
import { ChevronDown, Minus, Plus, Quote, SquareCode } from '@/lib/icons'
import { useTranslation } from '@/lib/utils/i18n'
import { ToolbarSection } from '../toolbar-section'

type InsertElementAction = 'codeBlock' | 'blockquote' | 'horizontalRule'
interface InsertElement extends FormatAction {
  value: InsertElementAction
}

const formatActions: InsertElement[] = [
  {
    value: 'codeBlock',
    label: 'Code block',
    labelKey: 'codeBlock',
    icon: <SquareCode className="size-4" />,
    action: editor => editor.chain().focus().toggleCodeBlock().run(),
    isActive: editor => editor.isActive('codeBlock'),
    canExecute: editor => editor.can().chain().toggleCodeBlock().run(),
    shortcuts: ['mod', 'alt', 'C']
  },
  {
    value: 'blockquote',
    label: 'Blockquote',
    labelKey: 'toolbarBlockquote',
    icon: <Quote className="size-4" />,
    action: editor => editor.chain().focus().toggleBlockquote().run(),
    isActive: editor => editor.isActive('blockquote'),
    canExecute: editor => editor.can().chain().toggleBlockquote().run(),
    shortcuts: ['mod', 'shift', 'B']
  },
  {
    value: 'horizontalRule',
    label: 'Divider',
    labelKey: 'docCopyDivider',
    icon: <Minus className="size-4" />,
    action: editor => editor.chain().focus().setHorizontalRule().run(),
    isActive: () => false,
    canExecute: editor => editor.can().chain().setHorizontalRule().run(),
    shortcuts: ['mod', 'alt', '-']
  }
]

// Built once: ToolbarSection is memoised, and an icon or list made in render
// is a new prop every time, which re-rendered it anyway.
const DROPDOWN_ICON = (
  <>
    <Plus className="size-4" />
    <ChevronDown className="size-4" />
  </>
)
const ALL_ACTIONS = formatActions.map(action => action.value)

interface SectionFiveProps extends VariantProps<typeof toggleVariants> {
  editor: Editor
  activeActions?: InsertElementAction[]
  mainActionCount?: number
}

export const SectionFive: React.FC<SectionFiveProps> = ({
  editor,
  activeActions = ALL_ACTIONS,
  mainActionCount = 0,
  size,
  variant
}) => {
  const { t: i18nT } = useTranslation()
  return (
    <ToolbarSection
      editor={editor}
      actions={formatActions}
      activeActions={activeActions}
      mainActionCount={mainActionCount}
      dropdownIcon={DROPDOWN_ICON}
      dropdownTooltip={i18nT("toolbarInsertElements")}
      size={size}
      variant={variant}
    />
  )
}

SectionFive.displayName = 'SectionFive'

