import { cn } from '@/lib/utils'

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'text-foreground text-lg font-semibold tracking-tight whitespace-nowrap',
        className,
      )}
    >
      Trytracker
    </span>
  )
}
