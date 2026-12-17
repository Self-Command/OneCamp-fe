/**
 * Hook for displaying relative time like "2 min ago", "Just now"
 */
"use client"

import * as React from 'react'
import { shortDate } from '@/lib/utils/date/shortDate'
import { useTranslation } from '@/lib/utils/i18n'

export function useRelativeTime(date: Date | string | null) {
  const { t: i18nT } = useTranslation()
  const [relative, setRelative] = React.useState<string>('')

  const compute = React.useCallback((d: Date | string | null) => {
    if (!d) return ''
    const then = typeof d === 'string' ? new Date(d) : d
    const now = new Date()
    const diffMs = now.getTime() - then.getTime()
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHour = Math.floor(diffMin / 60)
    const diffDay = Math.floor(diffHour / 24)

    if (diffSec < 10) return i18nT('justNow2', { defaultValue: 'Just now' })
    if (diffSec < 60) return i18nT('relativeSecondsAgo', { defaultValue: `${diffSec}s ago`, value0: diffSec })
    if (diffMin < 2) return i18nT('relativeOneMinuteAgo', { defaultValue: '1 min ago' })
    if (diffMin < 60) return i18nT('relativeMinutesAgo', { defaultValue: `${diffMin} min ago`, value0: diffMin })
    if (diffHour < 2) return i18nT('relativeOneHourAgo', { defaultValue: '1 hour ago' })
    if (diffHour < 24) return i18nT('relativeHoursAgo', { defaultValue: `${diffHour} hours ago`, value0: diffHour })
    if (diffDay < 2) return i18nT('yesterday', { defaultValue: 'Yesterday' })
    if (diffDay < 7) return i18nT('relativeDaysAgo', { defaultValue: `${diffDay} days ago`, value0: diffDay })

    return shortDate(then, now)
  }, [i18nT])

  React.useEffect(() => {
    setRelative(compute(date))
    // Update every minute for recent times
    const timer = setInterval(() => {
      setRelative(compute(date))
    }, 60000)
    return () => clearInterval(timer)
  }, [date, compute])

  return relative
}

/** The hook's words inside a sentence: "Edited yesterday", "Viewed just now"; a date keeps its capital. Pure. */
export const midSentence = (relative: string) => relative.replace(/^(Just|Yesterday)/, (w) => w.toLowerCase())
