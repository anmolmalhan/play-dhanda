// Shared Dhanda types. Kept framework-free so both the Hono API (authoritative
// engine) and the Next.js web (rendering) can import them without drift.

export type Region = "northeast" | "eastern" | "northern" | "central" | "southern" | "national"

export type SpaceType = "state" | "infra" | "corner" | "tax" | "card"

// Which of the four (well, five in this board) special non-property spaces.
export type CornerKind = "start" | "mela" | "jail" | "crash" | "summit"

export type CardKind = "mauka" | "niti" | "crazy"

export type InfraIcon = "airport" | "railway" | "electricity" | "seaport"

// One of the 48 spaces in board order (index 0..47).
export interface BoardSpace {
  index: number
  name: string
  type: SpaceType
  // Present for `state` and `infra` spaces: key into STATES / INFRA.
  propertyId?: string
  // Present for `corner` spaces.
  corner?: CornerKind
  // Present for `card` spaces.
  card?: CardKind
  // Present for `tax` spaces: rupees paid to the bank.
  tax?: number
}

export interface StateData {
  id: string
  name: string
  region: Region
  price: number
  baseCharge: number
  upgradeCost: number
  mortgage: number
  // Educational fields (PRD section 32), shown on the property card.
  capital: string
  industry: string
  famous: string
}

export interface InfraData {
  id: string
  name: string
  price: number
  icon: InfraIcon
}

export interface GroupData {
  id: Region
  name: string
  color: string
  states: string[]
}

// --- Live game state -------------------------------------------------------

// A property (state or infra) once someone owns it. Keyed by propertyId in
// GameState.properties. Unowned properties simply have no entry.
export interface OwnedProperty {
  ownerSlot: number
  // States: 0 undeveloped .. 6 Business Empire. Infra: always 0.
  level: number
  mortgaged: boolean
}

export interface PlayerState {
  slot: number
  name: string
  color: string
  tokenDesign: string
  cash: number
  position: number
  inJail: boolean
  jailTurns: number
  bankrupt: boolean
  // Retainable Clearance Cards held (used to leave Government Investigation free).
  clearances: number
  // Group-power bookkeeping (PRD section 12):
  // Northeast Frontier: first development in that group is half price (once).
  northeastFirstUsed: boolean
  // Central Market: one tax payment reduced per lap; reset on passing start.
  centralTaxUsed: boolean
  // Eastern Growth: draw a Mauka card once, when the group is first completed.
  easternRewarded: boolean
  // Southern Innovation: an unused free reroll for the current lap (PRD 12).
  southernReroll: boolean
}

export interface LogEntry {
  id: number
  text: string
}

// roll: current player must roll. decide: they rolled and hold a Southern
// Innovation free reroll, so they may Keep or Reroll before moving. action: the
// move is committed and they may buy / build / mortgage / end. Ends via endTurn.
export type TurnPhase = "roll" | "decide" | "action"

// classic: last solvent player wins. timed: highest net worth when the clock
// runs out. target: first to own a full group + a hub + reach the net-worth
// target, held until their next turn (PRD section 24).
export type GameMode = "classic" | "timed" | "target"

// A live auction (PRD section 18). Players bid in turn; whoever is left once
// everyone else has passed wins at the high bid. Overlays the current turn:
// while `auction` is set, only the player at `turnSlot` may act (bid/pass), and
// when it resolves control returns to the normal turn owner.
export interface Auction {
  propertyId: string
  highBid: number
  highBidderSlot: number | null
  passed: number[]
  turnSlot: number
}

// One side of a trade: cash, property ids (states/hubs, undeveloped only), and
// Clearance Cards.
export interface TradeBundle {
  cash: number
  properties: string[]
  clearances: number
}

// A pending trade proposal (PRD section 20). `give` is what fromSlot hands over
// (toSlot receives); `want` is what fromSlot asks for (toSlot hands over).
export interface TradeOffer {
  fromSlot: number
  toSlot: number
  give: TradeBundle
  want: TradeBundle
}

export interface GameState {
  players: PlayerState[]
  properties: Record<string, OwnedProperty>
  currentSlot: number
  phase: TurnPhase
  dice: [number, number] | null
  doublesCount: number
  // True when the current roll grants another turn (doubles, not sent to jail).
  extraTurn: boolean
  log: LogEntry[]
  logSeq: number
  mode: GameMode
  winnerSlot: number | null
  // propertyId the current player landed on and may buy this turn (unowned).
  pendingPurchase: string | null
  // Draw piles (ordered card ids) for each deck; drawn cards recycle to the bottom.
  decks: Record<CardKind, string[]>
  // The most recently drawn card, shown to all players until the next roll.
  lastCard: { deck: CardKind; title: string; text: string; playerName: string } | null
  // Active auction, or null. When set it takes over input from the normal turn.
  auction: Auction | null
  // Pending trade proposal awaiting the other player's response, or null.
  trade: TradeOffer | null
  // Timed mode only: epoch ms when the clock runs out. Null otherwise.
  endsAt: number | null
  // Owners already paid construction income this player-turn (Mineral group /
  // Bengaluru / Mumbai hub powers cap at one payment per turn). Reset each turn.
  constructionPaidTo: number[]
}

export type ActionType =
  | "roll"
  | "keepRoll"
  | "reroll"
  | "buy"
  | "decline"
  | "bid"
  | "passBid"
  | "proposeTrade"
  | "acceptTrade"
  | "rejectTrade"
  | "build"
  | "sell"
  | "mortgage"
  | "unmortgage"
  | "payJailFine"
  | "useClearance"
  | "airportTravel"
  | "railTravel"
  | "endTurn"

export interface GameAction {
  type: ActionType
  // For build / sell / mortgage / unmortgage.
  propertyId?: string
  // For bid.
  amount?: number
  // For proposeTrade.
  trade?: { toSlot: number; give: TradeBundle; want: TradeBundle }
}
