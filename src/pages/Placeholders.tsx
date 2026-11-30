// Screens that arrive in later phases. Each gets an empty state with some
// personality instead of a blank page.
import { Link } from 'react-router'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'

export function More() {
  return (
    <div>
      <header className="page-header">
        <h1>More</h1>
      </header>
      <div className="card more-list">
        <Link to="/audit">
          <Icon name="pin" />
          Inventory and locations
        </Link>
        <Link to="/wishlist">
          <Icon name="heart" />
          Wishlist
        </Link>
        <Link to="/settings">
          <Icon name="gear" />
          Settings
        </Link>
      </div>
    </div>
  )
}

export function NotFound() {
  return (
    <EmptyState
      icon="disc"
      title="Out of bounds"
      action={
        <Link className="btn btn-primary" to="/">
          Take a drop at home
        </Link>
      }
    >
      This page went OB. Re-tee from the home screen.
    </EmptyState>
  )
}
