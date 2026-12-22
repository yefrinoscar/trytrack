import { createFileRoute } from '@tanstack/react-router'
import { DebtsPage } from '@/features/debts/debts-page'

export const Route = createFileRoute('/debts')({
  // The columns are the default, so only the calendar shows up in the URL.
  validateSearch: (search: Record<string, unknown>): { view?: 'calendar' } =>
    search.view === 'calendar' ? { view: 'calendar' } : {},
  component: DebtsRoute,
})

function DebtsRoute() {
  const { view } = Route.useSearch()
  return <DebtsPage view={view ?? 'columns'} />
}
