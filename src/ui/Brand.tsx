import { Link } from 'react-router'
import { APP } from '../config'

const badge = `${import.meta.env.BASE_URL}brand/badge.webp`

export function BrandBadge({ size = 44 }: { size?: number }) {
  return <img src={badge} width={size} height={size} alt="" decoding="async" />
}

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label={`${APP.name} home`}>
      <BrandBadge />
      <span className="wordmark">
        Putt Putt's
        <br />
        Hut Hut
      </span>
    </Link>
  )
}
