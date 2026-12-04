import { useQuery } from '@tanstack/react-query'
import { useReady } from '../data/DataProvider'
import { photoUrlQuery } from '../data/photoQuery'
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
  const { data: url, isError } = useQuery(photoUrlQuery(adapter, p))
  // Offline, a full photo never opened online isn't on the phone, but its
  // small version is: better a soft picture than none.
  if (isError && !thumb) return <StoredPhoto path={path} thumb alt={alt} className={className} />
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
