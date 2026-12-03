// Starter mold catalog for autocomplete.
//
// Source: flight numbers as published by each manufacturer (product pages and
// stamps), hand-curated for this app in November 2026. This is a small
// starter list of common molds, not an official database. Manufacturers
// sometimes revise numbers, so treat these as a starting point: anything he
// enters on a disc, or saves as a custom mold, wins over this list.
import type { DiscType } from '../types'

export interface CatalogMold {
  manufacturer: string
  mold: string
  type: DiscType
  flight: [speed: number, glide: number, turn: number, fade: number]
}

const m = (manufacturer: string, mold: string, type: DiscType, s: number, g: number, t: number, f: number): CatalogMold => ({
  manufacturer,
  mold,
  type,
  flight: [s, g, t, f],
})

export const CATALOG: CatalogMold[] = [
  // Innova
  m('Innova', 'Destroyer', 'distance', 12, 5, -1, 3),
  m('Innova', 'Wraith', 'distance', 11, 5, -1, 3),
  m('Innova', 'Shryke', 'distance', 13, 6, -2, 2),
  m('Innova', 'Boss', 'distance', 13, 5, -1, 3),
  m('Innova', 'Tern', 'distance', 12, 6, -2, 2),
  m('Innova', 'Corvette', 'distance', 14, 6, -1, 2),
  m('Innova', 'Firestorm', 'distance', 14, 4, 0, 4),
  m('Innova', 'Katana', 'distance', 13, 5, -3, 1),
  m('Innova', 'Mamba', 'distance', 11, 6, -5, 1),
  m('Innova', 'Beast', 'distance', 10, 5, -2, 2),
  m('Innova', 'Valkyrie', 'distance', 9, 4, -2, 2),
  m('Innova', 'Thunderbird', 'fairway', 9, 5, 0, 2),
  m('Innova', 'Firebird', 'fairway', 9, 3, 0, 4),
  m('Innova', 'Sidewinder', 'fairway', 9, 5, -3, 1),
  m('Innova', 'Roadrunner', 'fairway', 9, 5, -4, 1),
  m('Innova', 'Teebird', 'fairway', 7, 5, 0, 2),
  m('Innova', 'Teebird3', 'fairway', 7, 5, 0, 2),
  m('Innova', 'Leopard', 'fairway', 6, 5, -2, 1),
  m('Innova', 'Leopard3', 'fairway', 7, 5, -2, 1),
  m('Innova', 'Eagle', 'fairway', 7, 4, -1, 3),
  m('Innova', 'TL3', 'fairway', 8, 4, 0, 1),
  m('Innova', 'Roc3', 'midrange', 5, 4, 0, 3),
  m('Innova', 'Roc', 'midrange', 4, 4, 0, 3),
  m('Innova', 'Mako3', 'midrange', 5, 5, 0, 0),
  m('Innova', 'Gator3', 'midrange', 5, 2, 0, 3),
  m('Innova', 'Toro', 'midrange', 4, 4, 0, 3),
  m('Innova', 'Aviar', 'putter', 2, 3, 0, 1),
  m('Innova', 'Pig', 'putter', 3, 1, 0, 3.5),
  m('Innova', 'Rhyno', 'putter', 2, 1, 0, 3),

  // Discraft
  m('Discraft', 'Zeus', 'distance', 12, 5, -1, 3),
  m('Discraft', 'Force', 'distance', 12, 5, 0, 3),
  m('Discraft', 'Nuke', 'distance', 13, 5, -1, 3),
  m('Discraft', 'Hades', 'distance', 12, 6, -3, 2),
  m('Discraft', 'Crank', 'distance', 13, 5, -2, 1),
  m('Discraft', 'Thrasher', 'distance', 12, 5, -3, 2),
  m('Discraft', 'Undertaker', 'distance', 9, 5, -1, 2),
  m('Discraft', 'Anax', 'distance', 10, 6, 0, 3),
  m('Discraft', 'Raptor', 'fairway', 9, 4, 0, 3),
  m('Discraft', 'Heat', 'fairway', 9, 6, -3, 1),
  m('Discraft', 'Passion', 'fairway', 8, 5, -1, 1),
  m('Discraft', 'Stalker', 'fairway', 7, 5, -1, 2),
  m('Discraft', 'Athena', 'fairway', 7, 5, 0, 2),
  m('Discraft', 'Buzzz', 'midrange', 5, 4, -1, 1),
  m('Discraft', 'Buzzz SS', 'midrange', 5, 4, -2, 1),
  m('Discraft', 'Wasp', 'midrange', 5, 3, 0, 2),
  m('Discraft', 'Meteor', 'midrange', 4, 5, -3, 1),
  m('Discraft', 'Comet', 'midrange', 4, 5, -2, 1),
  m('Discraft', 'Zone', 'putter', 4, 3, 0, 3),
  m('Discraft', 'Luna', 'putter', 3, 3, 0, 3),
  m('Discraft', 'Challenger', 'putter', 2, 3, 0, 2),
  m('Discraft', 'Fierce', 'putter', 3, 4, -2, 0),

  // MVP / Axiom / Streamline
  m('MVP', 'Octane', 'distance', 13, 5, -1, 2),
  m('MVP', 'Dimension', 'distance', 14, 5, 0, 3),
  m('MVP', 'Signal', 'distance', 11, 5, -3, 1),
  m('MVP', 'Wave', 'distance', 11, 5, -2, 2),
  m('MVP', 'Inertia', 'distance', 9, 5, -2, 2),
  m('MVP', 'Volt', 'fairway', 8, 5, -0.5, 2),
  m('MVP', 'Reactor', 'midrange', 5, 5, -0.5, 1.5),
  m('MVP', 'Hex', 'midrange', 5, 5, -1, 1),
  m('MVP', 'Atom', 'putter', 3, 3, -1, 1),
  m('MVP', 'Particle', 'putter', 3, 3, 0, 1),
  m('MVP', 'Ion', 'putter', 2.5, 3, 0, 1.5),
  m('Axiom', 'Tantrum', 'distance', 14.5, 5, -1.5, 3),
  m('Axiom', 'Insanity', 'distance', 9, 5, -2, 1.5),
  m('Axiom', 'Crave', 'fairway', 6.5, 5, -1, 1),
  m('Axiom', 'Envy', 'putter', 3, 3, 0, 2),
  m('Streamline', 'Drift', 'fairway', 7, 5, -2, 1),
  m('Streamline', 'Pilot', 'putter', 2, 5, -1, 1),

  // Kastaplast
  m('Kastaplast', 'Grace', 'distance', 11, 6, -2, 2),
  m('Kastaplast', 'Falk', 'fairway', 9, 6, -2, 1),
  m('Kastaplast', 'Stal', 'fairway', 9, 4, 0, 2),
  m('Kastaplast', 'Kaxe', 'midrange', 6, 4, 0, 3),
  m('Kastaplast', 'Svea', 'midrange', 5, 6, -1, 0),
  m('Kastaplast', 'Reko', 'putter', 3, 3, 0, 1),
  m('Kastaplast', 'Berg', 'putter', 1, 1, 0, 2),

  // Discmania
  m('Discmania', 'DD3', 'distance', 12, 5, -1, 2),
  m('Discmania', 'PD', 'distance', 10, 4, 0, 3),
  m('Discmania', 'FD', 'fairway', 7, 6, -1, 1),
  m('Discmania', 'Instinct', 'fairway', 7, 5, 0, 2),
  m('Discmania', 'MD3', 'midrange', 5, 5, 0, 1),
  m('Discmania', 'P2', 'putter', 2, 3, 0, 1),

  // Dynamic Discs
  m('Dynamic Discs', 'Sheriff', 'distance', 13, 5, -1, 2),
  m('Dynamic Discs', 'Raider', 'distance', 13, 5, -0.5, 3),
  m('Dynamic Discs', 'Trespass', 'distance', 12, 5, -0.5, 3),
  m('Dynamic Discs', 'Enforcer', 'distance', 12, 4, 0.5, 4),
  m('Dynamic Discs', 'Escape', 'fairway', 9, 5, -1, 2),
  m('Dynamic Discs', 'Felon', 'fairway', 9, 3, 0.5, 4),
  m('Dynamic Discs', 'Truth', 'midrange', 5, 5, 0, 2),
  m('Dynamic Discs', 'EMAC Truth', 'midrange', 5, 5, 0, 2),
  m('Dynamic Discs', 'Judge', 'putter', 2, 4, 0, 1),
  m('Dynamic Discs', 'Warden', 'putter', 2, 4, 0, 1),
  m('Dynamic Discs', 'Deputy', 'putter', 3, 4, -1.5, 0),

  // Latitude 64
  m('Latitude 64', 'Raketen', 'distance', 15, 4, 0.5, 4),
  m('Latitude 64', 'Ballista Pro', 'distance', 14, 4, 0, 3),
  m('Latitude 64', 'Saint', 'fairway', 9, 7, -1, 2),
  m('Latitude 64', 'Diamond', 'fairway', 8, 6, -3, 1),
  m('Latitude 64', 'River', 'fairway', 7, 7, -1, 1),
  m('Latitude 64', 'Explorer', 'fairway', 7, 5, 0, 2),
  m('Latitude 64', 'Compass', 'midrange', 5, 5, 0, 1),
  m('Latitude 64', 'Fuse', 'midrange', 5, 6, -1, 0),
  m('Latitude 64', 'Pure', 'putter', 3, 3, -1, 1),
  m('Latitude 64', 'Mercy', 'putter', 2, 3, 0, 1),

  // Westside
  m('Westside Discs', 'King', 'distance', 14, 5, -1, 2),
  m('Westside Discs', 'Queen', 'distance', 14, 5, -2, 2),
  m('Westside Discs', 'Hatchet', 'fairway', 9, 6, -2, 1),
  m('Westside Discs', 'Stag', 'fairway', 8, 4, -1, 2),
  m('Westside Discs', 'Warship', 'midrange', 5, 6, 0, 1),
  m('Westside Discs', 'Harp', 'putter', 4, 3, 0, 3),

  // Prodigy
  m('Prodigy', 'D2', 'distance', 12, 5, -1, 3),
  m('Prodigy', 'F7', 'fairway', 7, 5, -3, 1),
  m('Prodigy', 'M4', 'midrange', 5, 5, -1, 1),
  m('Prodigy', 'PA-3', 'putter', 3, 3, 0, 1),

  // Gateway
  m('Gateway', 'Wizard', 'putter', 2, 3, 0, 2),
]
