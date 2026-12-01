import { useQuery } from '@tanstack/react-query'
import { useReady } from '../data/DataProvider'
import type { Disc } from '../domain/types'
import { thumbPath } from '../lib/images'

/** Loads a stored photo through the adapter (signed URL for Supabase). */
export function StoredPhoto({
  path,
  thumb = false,
  alt,
  className,
}: {
  path: string
  thumb?: boolean
  alt: string
  className?: string
}) {
  const { adapter } = useReady()
  const p = thumb ? thumbPath(path) : path
  const { data: url, isError } = useQuery({
    queryKey: ['photo-url', adapter.householdId, p],
    queryFn: () => adapter.photos.url(p),
    staleTime: 50 * 60 * 1000, // signed URLs last 60 minutes
    gcTime: 55 * 60 * 1000,
    retry: 1,
  })
  if (isError) return <div className={`photo-missing ${className ?? ''}`}>Photo unavailable</div>
  if (!url) return <div className={`photo-loading ${className ?? ''}`} aria-hidden />
  return <img src={url} alt={alt} className={className} loading="lazy" decoding="async" />
}

/** Cover photo if there is one, otherwise a disc drawn in its color. */
export function DiscVisual({ disc, size = 'thumb' }: { disc: Disc; size?: 'thumb' | 'full' }) {
  const cover = disc.photo_paths[0]
  if (cover) {
    return <StoredPhoto path={cover} thumb={size === 'thumb'} alt={disc.mold ?? 'Disc photo'} className="disc-photo" />
  }
  return (
    <div className="disc-art" aria-hidden>
      <span className="swatch" style={{ ['--swatch' as string]: disc.color_hex ?? '#8a8a8a' }} />
    </div>
  )
}
