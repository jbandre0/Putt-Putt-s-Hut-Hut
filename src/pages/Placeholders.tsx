// Screens that arrive in later phases. Each gets an empty state with some
// personality instead of a blank page.
import { Link } from 'react-router'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'

export function Bags() {
  return (
    <div>
      <header className="page-header">
        <h1>Bags</h1>
      </header>
      <EmptyState icon="bag" title="No bags packed yet">
        Tournament bag, practice bag, the bag of shame. Bag building and the flight chart land in Phase 2.
      </EmptyState>
    </div>
  )
}

export function Business() {
  return (
    <div>
      <header className="page-header">
        <h1>Business</h1>
      </header>
      <EmptyState icon="chart" title="The register is quiet">
        Nothing bought or sold yet. Buys, sales, profit and The Rundown land in Phase 3.
      </EmptyState>
    </div>
  )
}

export function Wishlist() {
  return (
    <div>
      <header className="page-header">
        <h1>Wishlist</h1>
      </header>
      <EmptyState icon="heart" title="Wanting nothing? Impossible.">
        The hunt list arrives with the business tools in Phase 3.
      </EmptyState>
    </div>
  )
}

export function More() {
  return (
    <div>
      <header className="page-header">
        <h1>More</h1>
      </header>
      <div className="card more-list">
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
