// "Last backup" badge, used on Home and Settings. Kept apart from the Backup
// page so the first load doesn't pull in the CSV and zip libraries.
import { Link } from 'react-router'
import { useSettings } from '../data/hooks'

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)
}

export function BackupStatus({ compact = false }: { compact?: boolean }) {
  const settings = useSettings()
  const days = daysSince(settings.data?.last_backup_at)
  const stale = days == null || days > 14
  if (settings.isLoading) return null
  if (compact && !stale) return null
  return (
    <Link to="/settings/backup" className={`backup-status ${stale ? 'stale' : ''}`}>
      <strong>
        {days == null ? 'Never backed up' : days === 0 ? 'Backed up today' : `Last backup ${days} day${days === 1 ? '' : 's'} ago`}
      </strong>
      {stale && <span>Tap to save a copy</span>}
    </Link>
  )
}
