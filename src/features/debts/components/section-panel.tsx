import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONE = {
  neutral: 'text-foreground',
  debt: 'text-kind-debt',
  fixed: 'text-kind-fixed',
  expense: 'text-kind-expense',
} as const

/**
 * One section of the month: its own surface, and a header band with an icon in
 * the colour of that kind of money, so sections are told apart at a glance.
 */
export function SectionPanel({
  title,
  icon: Icon,
  tone = 'neutral',
  summary,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string
  icon: LucideIcon
  tone?: keyof typeof TONE
  /** Short line under the title, e.g. the total. */
  summary?: ReactNode
  /** Control on the right of the header. */
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        'border-border bg-card flex min-w-0 flex-col overflow-hidden rounded-md border',
        className,
      )}
    >
      <header className="border-border bg-muted flex min-h-13 shrink-0 items-center justify-between gap-3 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            aria-hidden="true"
            className={cn('size-4 shrink-0', TONE[tone])}
          />
          <div className="min-w-0">
            <h2 className="text-[0.9375rem] leading-5 font-medium">{title}</h2>
            {summary ? (
              <p className="text-muted-foreground text-xs leading-4">
                {summary}
              </p>
            ) : null}
          </div>
        </div>
        {action}
      </header>
      <div className={cn('min-h-0', bodyClassName)}>{children}</div>
    </section>
  )
}
