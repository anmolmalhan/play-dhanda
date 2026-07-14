import { type Card, CARD_BY_ID, type CardEffect, cardIdsByDeck, DECK_LABEL } from "@/cards"
import {
  BOARD,
  GROUP_BY_ID,
  GROUPS,
  INFRA,
  INFRA_BY_ID,
  JAIL_FINE,
  JAIL_INDEX,
  LAND_START_BONUS,
  MELA_BONUS,
  PASS_START_BONUS,
  START_CASH,
  STATE_BY_ID,
  STATES,
  SUMMIT_BONUS,
} from "@/data"
import type {
  Auction,
  CardKind,
  GameMode,
  GameState,
  PlayerState,
  Region,
  TradeBundle,
} from "@/types"

// Development ladder (PRD section 11). Level 0 = undeveloped .. 6 = Business Empire.
export const DEV_MULTIPLIERS = [1, 3, 6, 10, 16, 20, 25]
export const DEV_NAMES = [
  "Undeveloped",
  "One Dukaan",
  "Two Dukaans",
  "Three Dukaans",
  "Company",
  "Corporate Tower",
  "Business Empire",
]
export const MAX_LEVEL = 6

// Infra landing fee by number of hubs the owner holds (PRD section 13.5).
const INFRA_FEE = [0, 50, 100, 180, 300]

const round5 = (n: number) => Math.round(n / 5) * 5

// Visit charge for a developed state at a given level.
export function revenueAt(baseCharge: number, level: number): number {
  return round5(baseCharge * DEV_MULTIPLIERS[level])
}

export function infraFee(count: number): number {
  return INFRA_FEE[Math.max(0, Math.min(4, count))]
}

export function priceOf(propertyId: string): number {
  return STATE_BY_ID[propertyId]?.price ?? INFRA_BY_ID[propertyId]?.price ?? 0
}

export function mortgageValueOf(propertyId: string): number {
  return STATE_BY_ID[propertyId]?.mortgage ?? round5(INFRA_BY_ID[propertyId]?.price / 2) ?? 0
}

function countInfra(state: GameState, slot: number): number {
  return Object.entries(state.properties).filter(
    ([id, p]) => p.ownerSlot === slot && INFRA_BY_ID[id],
  ).length
}

// The state ids in the same regional group as a given state.
function groupStateIds(propertyId: string): string[] {
  const region = STATE_BY_ID[propertyId]?.region
  return region ? GROUP_BY_ID[region].states : []
}

function ownsFullGroup(state: GameState, slot: number, propertyId: string): boolean {
  const ids = groupStateIds(propertyId)
  if (ids.length === 0) return false
  return ids.every((id) => state.properties[id]?.ownerSlot === slot)
}

function log(state: GameState, text: string): void {
  state.log.push({ id: state.logSeq++, text })
  if (state.log.length > 60) state.log = state.log.slice(-60)
}

// GameState is pure JSON (no Dates/functions/Maps), so a JSON round-trip is a
// safe, runtime-agnostic deep clone. Keeps reducers non-mutating.
const clone = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState

const activePlayers = (state: GameState): PlayerState[] => state.players.filter((p) => !p.bankrupt)

// Fisher-Yates shuffle. Server-only (createGame); fine to use Math.random here.
function shuffled<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// --- setup -----------------------------------------------------------------

export function createGame(
  seats: { slot: number; name: string; color: string; tokenDesign: string }[],
  opts?: { mode?: GameMode; endsAt?: number | null },
): GameState {
  return {
    players: seats.map((s) => ({
      slot: s.slot,
      name: s.name,
      color: s.color,
      tokenDesign: s.tokenDesign,
      cash: START_CASH,
      position: 0,
      inJail: false,
      jailTurns: 0,
      bankrupt: false,
      clearances: 0,
      northeastFirstUsed: false,
      centralTaxUsed: false,
      easternRewarded: false,
      southernReroll: false,
    })),
    properties: {},
    currentSlot: seats[0]?.slot ?? 0,
    phase: "roll",
    dice: null,
    doublesCount: 0,
    extraTurn: false,
    log: [{ id: 0, text: "Game started. Roll to begin!" }],
    logSeq: 1,
    mode: opts?.mode ?? "classic",
    winnerSlot: null,
    pendingPurchase: null,
    decks: {
      mauka: shuffled(cardIdsByDeck("mauka")),
      niti: shuffled(cardIdsByDeck("niti")),
      crazy: shuffled(cardIdsByDeck("crazy")),
    },
    lastCard: null,
    auction: null,
    trade: null,
    endsAt: opts?.endsAt ?? null,
    constructionPaidTo: [],
  }
}

// --- group & hub special powers (PRD sections 12-13) -----------------------

const DELHI_INDEX = 5
const KOLKATA_INDEX = 13

function ownsFullGroupById(state: GameState, slot: number, region: Region): boolean {
  return GROUP_BY_ID[region].states.every((id) => state.properties[id]?.ownerSlot === slot)
}

const ownsHub = (state: GameState, slot: number, hubId: string): boolean =>
  state.properties[hubId]?.ownerSlot === slot

const boardIndexOf = (propertyId: string): number =>
  BOARD.findIndex((s) => s.propertyId === propertyId)

// A private die roll for the Bengaluru hub fee. Server-only (reducers run on the
// API), so Math.random is fine here.
const rollDie = () => Math.floor(Math.random() * 6) + 1

// After someone builds, pay the passive construction-income powers to OTHER
// players (Mineral group ₹20 on Company+, Bengaluru ₹20 on Corporate Tower,
// Mumbai ₹20/₹40/₹60 on Dukaan/Company/Empire). Capped at one payment per owner
// per player-turn (PRD section 13.4).
function payConstructionIncome(state: GameState, builderSlot: number, level: number): void {
  for (const o of state.players) {
    if (o.bankrupt || o.slot === builderSlot || state.constructionPaidTo.includes(o.slot)) continue
    let amt = 0
    if (level === 5 && ownsHub(state, o.slot, "bengaluru")) amt += 20
    if (ownsHub(state, o.slot, "mumbai")) {
      if (level >= 1 && level <= 3) amt += 20
      else if (level === 4) amt += 40
      else if (level === 6) amt += 60
    }
    if (amt > 0) {
      o.cash += amt
      state.constructionPaidTo.push(o.slot)
      log(state, `${o.name} earned ₹${amt} from a rival's construction.`)
    }
  }
}

// Eastern Growth: draw a Mauka card the first time the group is completed.
function checkEasternBonus(state: GameState, slot: number): void {
  const p = state.players[slot]
  if (p.bankrupt || p.easternRewarded) return
  if (ownsFullGroupById(state, slot, "eastern")) {
    p.easternRewarded = true
    log(state, `${p.name} completed Eastern Growth and draws a Mauka card.`)
    drawAndApply(state, "mauka")
  }
}

// --- win modes (PRD section 24) --------------------------------------------

export const TARGET_NET_WORTH = 3500

export function ownsAnyFullGroup(state: GameState, slot: number): boolean {
  return GROUPS.some((g) => g.states.every((id) => state.properties[id]?.ownerSlot === slot))
}

export function ownsAnyInfra(state: GameState, slot: number): boolean {
  return INFRA.some((h) => state.properties[h.id]?.ownerSlot === slot)
}

// Business Target: own a complete regional group, own at least one infra hub,
// and reach the net-worth target.
export function meetsTarget(state: GameState, slot: number): boolean {
  const p = state.players[slot]
  if (p.bankrupt) return false
  return (
    ownsAnyFullGroup(state, slot) &&
    ownsAnyInfra(state, slot) &&
    netWorth(state, slot) >= TARGET_NET_WORTH
  )
}

// Timed mode ran out: the highest net worth wins (ties break to the lowest slot).
export function finishByNetWorth(state: GameState): GameState {
  const next = clone(state)
  if (next.winnerSlot !== null) return next
  const active = next.players.filter((p) => !p.bankrupt)
  if (active.length === 0) return next
  let best = active[0]
  for (const p of active) {
    if (netWorth(next, p.slot) > netWorth(next, best.slot)) best = p
  }
  next.winnerSlot = best.slot
  log(
    next,
    `Time is up! ${best.name} wins with the highest net worth (₹${netWorth(next, best.slot)}).`,
  )
  return next
}

// Target mode: called at the start of a player's turn; they win if they still
// hold the target (i.e. maintained it since achieving it).
function checkTargetWin(state: GameState, slot: number): void {
  if (state.mode !== "target" || state.winnerSlot !== null) return
  if (meetsTarget(state, slot)) {
    state.winnerSlot = slot
    log(state, `${state.players[slot].name} reached the Business Target and wins!`)
  }
}

// --- trading (PRD section 20) ----------------------------------------------

// Can `slot` actually hand over this bundle right now? Cash and Clearance Cards
// must be covered; every listed property must be owned by them and undeveloped
// (buildings can't be traded, per PRD section 20).
function canProvide(state: GameState, slot: number, b: TradeBundle): boolean {
  const p = state.players[slot]
  if (b.cash < 0 || b.clearances < 0) return false
  if (p.cash < b.cash || p.clearances < b.clearances) return false
  return b.properties.every((id) => {
    const prop = state.properties[id]
    return prop && prop.ownerSlot === slot && prop.level === 0
  })
}

const bundleEmpty = (b: TradeBundle) =>
  b.cash === 0 && b.clearances === 0 && b.properties.length === 0

export function proposeTrade(
  state: GameState,
  toSlot: number,
  give: TradeBundle,
  want: TradeBundle,
): GameState {
  const next = clone(state)
  const from = next.currentSlot
  if (next.auction || next.trade || next.phase === "decide" || next.winnerSlot !== null) return next
  if (toSlot === from || toSlot < 0 || toSlot >= next.players.length) return next
  if (next.players[toSlot].bankrupt) return next
  if (bundleEmpty(give) && bundleEmpty(want)) return next
  if (!canProvide(next, from, give) || !canProvide(next, toSlot, want)) return next
  next.trade = { fromSlot: from, toSlot, give, want }
  log(next, `${next.players[from].name} proposed a trade to ${next.players[toSlot].name}.`)
  return next
}

export function acceptTrade(state: GameState): GameState {
  const next = clone(state)
  const t = next.trade
  if (!t) return next
  // Re-validate: balances or ownership may have shifted since the proposal.
  if (!canProvide(next, t.fromSlot, t.give) || !canProvide(next, t.toSlot, t.want)) {
    next.trade = null
    log(next, `The trade could not be completed and was cancelled.`)
    return next
  }
  const from = next.players[t.fromSlot]
  const to = next.players[t.toSlot]
  from.cash += t.want.cash - t.give.cash
  to.cash += t.give.cash - t.want.cash
  from.clearances += t.want.clearances - t.give.clearances
  to.clearances += t.give.clearances - t.want.clearances
  for (const id of t.give.properties) next.properties[id].ownerSlot = t.toSlot
  for (const id of t.want.properties) next.properties[id].ownerSlot = t.fromSlot
  log(next, `${from.name} and ${to.name} completed a trade.`)
  next.trade = null
  checkEasternBonus(next, t.fromSlot)
  checkEasternBonus(next, t.toSlot)
  maybeAutoEnd(next)
  return next
}

export function rejectTrade(state: GameState): GameState {
  const next = clone(state)
  const t = next.trade
  if (!t) return next
  log(
    next,
    `The trade between ${next.players[t.fromSlot].name} and ${next.players[t.toSlot].name} was declined.`,
  )
  next.trade = null
  maybeAutoEnd(next)
  return next
}

// --- auctions (PRD section 18) ---------------------------------------------

export const AUCTION_START = 10
export const AUCTION_STEP = 10

// Minimum a player must bid next: the ₹10 start, or ₹10 over the current high.
export function auctionMinBid(a: Auction): number {
  return a.highBidderSlot === null ? AUCTION_START : a.highBid + AUCTION_STEP
}

// Next slot (clockwise from `from`) still eligible to bid: not bankrupt, not
// passed, and not already the high bidder. -1 when only the high bidder (or
// nobody) remains, which means the auction resolves.
function nextBidder(state: GameState, from: number): number {
  const a = state.auction
  if (!a) return -1
  const n = state.players.length
  for (let i = 1; i <= n; i++) {
    const s = (from + i) % n
    const p = state.players[s]
    if (!p.bankrupt && !a.passed.includes(s) && s !== a.highBidderSlot) return s
  }
  return -1
}

function resolveAuction(state: GameState): void {
  const a = state.auction
  if (!a) return
  if (a.highBidderSlot !== null) {
    const w = state.players[a.highBidderSlot]
    w.cash -= a.highBid
    state.properties[a.propertyId] = { ownerSlot: a.highBidderSlot, level: 0, mortgaged: false }
    log(state, `${w.name} won ${nameOf(a.propertyId)} at auction for ₹${a.highBid}.`)
    checkEasternBonus(state, a.highBidderSlot)
  } else {
    log(state, `No bids. ${nameOf(a.propertyId)} stays unowned.`)
  }
  state.auction = null
}

function advanceOrResolve(state: GameState): void {
  const a = state.auction!
  const nb = nextBidder(state, a.turnSlot)
  if (nb < 0) resolveAuction(state)
  else a.turnSlot = nb
}

export function bid(state: GameState, amount: number): GameState {
  const next = clone(state)
  const a = next.auction
  if (!a) return next
  const bidder = next.players[a.turnSlot]
  const min = auctionMinBid(a)
  if (amount < min || amount % AUCTION_STEP !== 0 || amount > bidder.cash) return next
  a.highBid = amount
  a.highBidderSlot = a.turnSlot
  log(next, `${bidder.name} bid ₹${amount} for ${nameOf(a.propertyId)}.`)
  advanceOrResolve(next)
  maybeAutoEnd(next)
  return next
}

export function passBid(state: GameState): GameState {
  const next = clone(state)
  const a = next.auction
  if (!a) return next
  log(next, `${next.players[a.turnSlot].name} passed on ${nameOf(a.propertyId)}.`)
  a.passed.push(a.turnSlot)
  advanceOrResolve(next)
  maybeAutoEnd(next)
  return next
}

// --- payments & bankruptcy -------------------------------------------------

// Move `amount` from `fromSlot` to `toSlot` (null = the bank). If the payer
// cannot cover it, they pay what they can and go bankrupt; their assets pass to
// the creditor (or back to the bank if paying the bank).
function pay(state: GameState, fromSlot: number, amount: number, toSlot: number | null): void {
  const from = state.players[fromSlot]
  if (from.cash >= amount) {
    from.cash -= amount
    if (toSlot !== null) state.players[toSlot].cash += amount
    return
  }
  // Insufficient funds -> bankruptcy.
  const avail = from.cash
  if (toSlot !== null) state.players[toSlot].cash += avail
  for (const [id, p] of Object.entries(state.properties)) {
    if (p.ownerSlot === fromSlot) {
      if (toSlot !== null) state.properties[id] = { ...p, ownerSlot: toSlot }
      else delete state.properties[id]
    }
  }
  from.cash = 0
  from.bankrupt = true
  from.inJail = false
  log(state, `${from.name} is bankrupt and out of the game.`)
  checkWinner(state)
}

export function netWorth(state: GameState, slot: number): number {
  const p = state.players[slot]
  let total = p.cash
  for (const [id, prop] of Object.entries(state.properties)) {
    if (prop.ownerSlot !== slot) continue
    total += prop.mortgaged ? mortgageValueOf(id) : priceOf(id)
    const st = STATE_BY_ID[id]
    if (st) total += Math.round((prop.level * st.upgradeCost) / 2)
  }
  return total
}

function checkWinner(state: GameState): void {
  if (state.winnerSlot !== null) return
  const active = activePlayers(state)
  if (state.players.length > 1 && active.length === 1) {
    state.winnerSlot = active[0].slot
    log(state, `${active[0].name} wins the game! (Classic Empire)`)
  }
}

// --- movement & landing ----------------------------------------------------

// Move `steps` (negative = backward). Collects the Shubh Aarambh bonus only when
// moving forward past it. `drawCards` is false for card-triggered moves so a card
// never chains into drawing another card.
function move(state: GameState, steps: number, drawCards: boolean): void {
  const cur = state.players[state.currentSlot]
  const raw = cur.position + steps
  const crossedStart = steps > 0 && raw >= BOARD.length
  cur.position = ((raw % BOARD.length) + BOARD.length) % BOARD.length
  if (crossedStart) {
    cur.cash += PASS_START_BONUS
    log(state, `${cur.name} passed Shubh Aarambh and collected ₹${PASS_START_BONUS}.`)
    // Northern Enterprise: extra ₹40 on each lap (PRD section 12).
    if (ownsFullGroupById(state, state.currentSlot, "northern")) {
      cur.cash += 40
      log(state, `${cur.name} earned an extra ₹40 (Northern Enterprise).`)
    }
    // Central Market's tax rebate refreshes each lap.
    cur.centralTaxUsed = false
    // Southern Innovation grants a fresh free reroll each lap.
    if (ownsFullGroupById(state, state.currentSlot, "southern")) cur.southernReroll = true
  }
  resolveLanding(state, drawCards)
}

// Steps to advance forward to a target index (wrapping, so it may pass start).
const forwardSteps = (from: number, to: number) => (to - from + BOARD.length) % BOARD.length

function resolveLanding(state: GameState, drawCards: boolean): void {
  const cur = state.players[state.currentSlot]
  const space = BOARD[cur.position]
  state.pendingPurchase = null

  if (space.type === "state" || space.type === "infra") {
    const id = space.propertyId!
    const owned = state.properties[id]
    if (!owned) {
      state.pendingPurchase = id
      log(state, `${cur.name} landed on ${space.name} (unowned).`)
    } else if (owned.ownerSlot === state.currentSlot) {
      log(state, `${cur.name} landed on their own ${space.name}.`)
    } else if (owned.mortgaged) {
      log(state, `${cur.name} landed on ${space.name} (mortgaged, no charge).`)
    } else {
      const owner = state.players[owned.ownerSlot]
      // Bengaluru Electricity Grid charges the roll of a die x ₹15 (PRD 13.3).
      const fee =
        space.type === "infra"
          ? id === "bengaluru"
            ? rollDie() * 15
            : infraFee(countInfra(state, owned.ownerSlot))
          : revenueAt(STATE_BY_ID[id].baseCharge, owned.level)
      log(state, `${cur.name} paid ₹${fee} to ${owner.name} for ${space.name}.`)
      pay(state, state.currentSlot, fee, owned.ownerSlot)
    }
    return
  }

  if (space.type === "tax") {
    let tax = space.tax!
    // Central Market: one tax payment per lap is ₹50 lighter (PRD section 12).
    if (!cur.centralTaxUsed && ownsFullGroupById(state, state.currentSlot, "central")) {
      tax = Math.max(0, tax - 50)
      cur.centralTaxUsed = true
      log(state, `${cur.name} used a Central Market rebate (-₹50).`)
    }
    log(state, `${cur.name} paid ₹${tax} ${space.name}.`)
    pay(state, state.currentSlot, tax, null)
    return
  }

  if (space.type === "card") {
    if (drawCards) drawAndApply(state, space.card!)
    else log(state, `${cur.name} landed on ${space.name}.`)
    return
  }

  // corner
  switch (space.corner) {
    case "start":
      cur.cash += LAND_START_BONUS
      log(state, `${cur.name} landed on Shubh Aarambh and collected an extra ₹${LAND_START_BONUS}.`)
      break
    case "mela":
      cur.cash += MELA_BONUS
      log(state, `${cur.name} visited the Business Mela and collected ₹${MELA_BONUS}.`)
      break
    case "jail":
      log(state, `${cur.name} is just visiting Government Investigation.`)
      break
    case "crash":
      if (cur.cash > 1000) {
        pay(state, state.currentSlot, 100, null)
        log(state, `Market Crash! ${cur.name} paid ₹100.`)
      } else if (cur.cash < 300) {
        cur.cash += 50
        log(state, `Market Crash relief: ${cur.name} received ₹50.`)
      } else {
        log(state, `Market Crash! ${cur.name} was unaffected.`)
      }
      break
    case "summit":
      cur.cash += SUMMIT_BONUS
      log(state, `${cur.name} reached the National Business Summit and earned ₹${SUMMIT_BONUS}.`)
      break
  }
}

// --- cards ------------------------------------------------------------------

function goToJail(state: GameState, reason: string): void {
  const cur = state.players[state.currentSlot]
  cur.position = JAIL_INDEX
  cur.inJail = true
  cur.jailTurns = 0
  state.pendingPurchase = null
  state.extraTurn = false
  log(state, `${cur.name} ${reason} and is sent to Government Investigation.`)
}

// Draw the top card of a deck, announce it, apply its effect, recycle to bottom.
function drawAndApply(state: GameState, deck: CardKind): void {
  const pile = state.decks[deck]
  const id = pile.shift()
  if (!id) return
  pile.push(id)
  const card = CARD_BY_ID[id] as Card
  const cur = state.players[state.currentSlot]
  state.lastCard = { deck, title: card.title, text: card.text, playerName: cur.name }
  log(state, `${cur.name} drew ${DECK_LABEL[deck]}: ${card.title}.`)
  applyEffect(state, card.effect)
}

function applyEffect(state: GameState, effect: CardEffect): void {
  const slot = state.currentSlot
  const cur = state.players[slot]
  switch (effect.kind) {
    case "cash":
      if (effect.amount >= 0) cur.cash += effect.amount
      else pay(state, slot, -effect.amount, null)
      break
    case "collectEach":
      for (const p of activePlayers(state)) {
        if (p.slot !== slot) pay(state, p.slot, effect.amount, slot)
      }
      break
    case "payEach":
      for (const p of activePlayers(state)) {
        if (p.slot !== slot) pay(state, slot, effect.amount, p.slot)
      }
      break
    case "moveTo":
      move(state, forwardSteps(cur.position, effect.index), false)
      break
    case "moveBy":
      move(state, effect.steps, false)
      break
    case "toStart":
      move(state, forwardSteps(cur.position, 0), false)
      break
    case "toJail":
      goToJail(state, "receives a notice")
      break
    case "clearance":
      cur.clearances += 1
      break
  }
}

// --- actions ---------------------------------------------------------------

// Commit a (non-jail) roll: score doubles, move, resolve landing, set up the
// extra turn, and land in the action phase. Mutates `next`.
function commitRoll(next: GameState, d1: number, d2: number): void {
  const cur = next.players[next.currentSlot]
  const isDoubles = d1 === d2
  const sum = d1 + d2
  next.dice = [d1, d2]
  next.doublesCount = isDoubles ? next.doublesCount + 1 : 0
  log(next, `${cur.name} rolled ${d1} + ${d2} = ${sum}${isDoubles ? " (doubles!)" : ""}.`)
  if (next.doublesCount >= 3) {
    goToJail(next, "rolled three doubles")
    next.phase = "action"
    maybeAutoEnd(next)
    return
  }
  move(next, sum, true)
  next.extraTurn = isDoubles && !cur.bankrupt && next.winnerSlot === null
  next.phase = "action"
  maybeAutoEnd(next)
}

export function applyRoll(state: GameState, d1: number, d2: number): GameState {
  const next = clone(state)
  if (next.winnerSlot !== null || next.phase !== "roll") return next
  const cur = next.players[next.currentSlot]
  next.dice = [d1, d2]
  next.extraTurn = false
  next.lastCard = null

  if (cur.inJail) {
    const isDoubles = d1 === d2
    const sum = d1 + d2
    if (isDoubles) {
      cur.inJail = false
      cur.jailTurns = 0
      log(next, `${cur.name} rolled doubles and cleared the investigation.`)
      move(next, sum, true)
    } else {
      cur.jailTurns += 1
      if (cur.jailTurns >= 3) {
        log(next, `${cur.name} paid ₹${JAIL_FINE} after three turns and is released.`)
        pay(next, next.currentSlot, JAIL_FINE, null)
        cur.inJail = false
        cur.jailTurns = 0
        move(next, sum, true)
      } else {
        log(
          next,
          `${cur.name} failed to roll doubles (turn ${cur.jailTurns}/3 under investigation).`,
        )
      }
    }
    next.phase = "action"
    maybeAutoEnd(next)
    return next
  }

  // Southern Innovation: hold the roll so the player may Keep or Reroll it once.
  if (cur.southernReroll) {
    next.phase = "decide"
    log(next, `${cur.name} rolled ${d1} + ${d2} and may keep it or use a free reroll.`)
    return next
  }

  commitRoll(next, d1, d2)
  return next
}

// Keep the held dice (Southern reroll unused) and commit the move.
export function keepRoll(state: GameState): GameState {
  const next = clone(state)
  if (next.phase !== "decide" || !next.dice) return next
  commitRoll(next, next.dice[0], next.dice[1])
  return next
}

// Spend the free reroll on fresh dice (rolled by the caller) and commit.
export function reroll(state: GameState, d1: number, d2: number): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  if (next.phase !== "decide" || !cur.southernReroll) return next
  cur.southernReroll = false
  log(next, `${cur.name} used a free reroll (Southern Innovation).`)
  commitRoll(next, d1, d2)
  return next
}

export function buy(state: GameState): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  const id = next.pendingPurchase
  if (!id || next.phase !== "action") return next
  const price = priceOf(id)
  if (cur.cash < price) return next
  cur.cash -= price
  next.properties[id] = { ownerSlot: next.currentSlot, level: 0, mortgaged: false }
  next.pendingPurchase = null
  log(next, `${cur.name} bought ${nameOf(id)} for ₹${price}.`)
  checkEasternBonus(next, next.currentSlot)
  maybeAutoEnd(next)
  return next
}

export function decline(state: GameState): GameState {
  const next = clone(state)
  const id = next.pendingPurchase
  if (!id || next.auction) return next
  next.pendingPurchase = null
  log(next, `${next.players[next.currentSlot].name} declined ${nameOf(id)}. It goes to auction.`)
  next.auction = {
    propertyId: id,
    highBid: 0,
    highBidderSlot: null,
    passed: [],
    turnSlot: next.currentSlot,
  }
  // If the only active player is the decliner and they never bid, it will simply
  // resolve unowned once they pass. Nothing to resolve up front here.
  return next
}

export function build(state: GameState, propertyId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  const st = STATE_BY_ID[propertyId]
  const prop = next.properties[propertyId]
  if (next.phase === "decide") return next
  if (!st || !prop || prop.ownerSlot !== next.currentSlot) return next
  if (!ownsFullGroup(next, next.currentSlot, propertyId)) return next
  if (prop.level >= MAX_LEVEL) return next
  // Even build: cannot exceed the minimum level in the group by more than nothing.
  const ids = groupStateIds(propertyId)
  if (ids.some((id) => next.properties[id]?.mortgaged)) return next
  const minLevel = Math.min(...ids.map((id) => next.properties[id]?.level ?? 0))
  if (prop.level > minLevel) return next

  // Development discounts (PRD section 12).
  const resultLevel = prop.level + 1
  let cost = st.upgradeCost
  const neDiscount = st.region === "northeast" && !cur.northeastFirstUsed
  if (neDiscount) {
    cost = round5(cost / 2) // Northeast Frontier: first development half price
  } else if (st.region === "national" && resultLevel >= 5) {
    cost = round5(cost * 0.9) // National Industrial Leaders: Towers/Empires 10% off
  }
  if (cur.cash < cost) return next
  cur.cash -= cost
  prop.level += 1
  if (neDiscount) cur.northeastFirstUsed = true
  log(next, `${cur.name} built ${DEV_NAMES[prop.level]} on ${st.name} for ₹${cost}.`)
  // Passive construction-income powers pay out to other players.
  payConstructionIncome(next, next.currentSlot, prop.level)
  return next
}

export function sell(state: GameState, propertyId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  const st = STATE_BY_ID[propertyId]
  const prop = next.properties[propertyId]
  if (next.phase === "decide") return next
  if (!st || !prop || prop.ownerSlot !== next.currentSlot || prop.level <= 0) return next
  // Even sell: only from the highest level in the group.
  const ids = groupStateIds(propertyId)
  const maxLevel = Math.max(...ids.map((id) => next.properties[id]?.level ?? 0))
  if (prop.level < maxLevel) return next
  const refund = round5(st.upgradeCost / 2)
  prop.level -= 1
  cur.cash += refund
  log(next, `${cur.name} sold a development on ${st.name} for ₹${refund}.`)
  return next
}

export function mortgage(state: GameState, propertyId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  const prop = next.properties[propertyId]
  if (next.phase === "decide") return next
  if (!prop || prop.ownerSlot !== next.currentSlot || prop.mortgaged) return next
  // States: the whole group must be development-free first (PRD 21.2).
  if (STATE_BY_ID[propertyId]) {
    const ids = groupStateIds(propertyId)
    if (ids.some((id) => (next.properties[id]?.level ?? 0) > 0)) return next
  }
  const value = mortgageValueOf(propertyId)
  prop.mortgaged = true
  cur.cash += value
  log(next, `${cur.name} mortgaged ${nameOf(propertyId)} for ₹${value}.`)
  return next
}

export function unmortgage(state: GameState, propertyId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  const prop = next.properties[propertyId]
  if (next.phase === "decide") return next
  if (!prop || prop.ownerSlot !== next.currentSlot || !prop.mortgaged) return next
  const cost = round5(mortgageValueOf(propertyId) * 1.1)
  if (cur.cash < cost) return next
  cur.cash -= cost
  prop.mortgaged = false
  log(next, `${cur.name} cleared the mortgage on ${nameOf(propertyId)} for ₹${cost}.`)
  return next
}

export function payJailFine(state: GameState): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  if (!cur.inJail || next.phase !== "roll") return next
  pay(next, next.currentSlot, JAIL_FINE, null)
  cur.inJail = false
  cur.jailTurns = 0
  log(next, `${cur.name} paid ₹${JAIL_FINE} to clear the investigation. Roll to move.`)
  return next
}

export function useClearance(state: GameState): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  if (!cur.inJail || cur.clearances <= 0 || next.phase !== "roll") return next
  cur.clearances -= 1
  cur.inJail = false
  cur.jailTurns = 0
  log(next, `${cur.name} used a Clearance Card to leave Government Investigation. Roll to move.`)
  return next
}

// Delhi Airport power (PRD 13.1): while standing on it, pay ₹50 to fly to any
// unowned state (and get the chance to buy it). Fee goes to the hub owner.
export function airportTravel(state: GameState, targetId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  if (cur.position !== DELHI_INDEX || next.phase !== "action" || next.auction || next.trade) {
    return next
  }
  if (!STATE_BY_ID[targetId] || next.properties[targetId] || cur.cash < 50) return next
  const owner = next.properties["delhi"]?.ownerSlot
  pay(next, next.currentSlot, 50, owner !== undefined && owner !== next.currentSlot ? owner : null)
  log(next, `${cur.name} flew from Delhi Airport to ${STATE_BY_ID[targetId].name} (₹50).`)
  cur.position = boardIndexOf(targetId)
  next.pendingPurchase = null
  resolveLanding(next, false)
  maybeAutoEnd(next)
  return next
}

// Kolkata Railways power (PRD 13.2): while standing on it, pay ₹70 to travel to
// any state you already own. Fee goes to the hub owner.
export function railTravel(state: GameState, targetId: string): GameState {
  const next = clone(state)
  const cur = next.players[next.currentSlot]
  if (cur.position !== KOLKATA_INDEX || next.phase !== "action" || next.auction || next.trade) {
    return next
  }
  const prop = next.properties[targetId]
  if (!prop || prop.ownerSlot !== next.currentSlot || !STATE_BY_ID[targetId] || cur.cash < 70) {
    return next
  }
  const owner = next.properties["kolkata"]?.ownerSlot
  pay(next, next.currentSlot, 70, owner !== undefined && owner !== next.currentSlot ? owner : null)
  log(next, `${cur.name} took the railway to ${STATE_BY_ID[targetId].name} (₹70).`)
  cur.position = boardIndexOf(targetId)
  next.pendingPurchase = null
  resolveLanding(next, false)
  maybeAutoEnd(next)
  return next
}

// Advance play to the next non-bankrupt player and reset per-turn state.
function advanceTurn(next: GameState): void {
  next.doublesCount = 0
  next.extraTurn = false
  next.pendingPurchase = null
  next.dice = null
  next.phase = "roll"
  next.constructionPaidTo = []
  let idx = next.currentSlot
  for (let i = 0; i < next.players.length; i++) {
    idx = (idx + 1) % next.players.length
    if (!next.players[idx].bankrupt) break
  }
  next.currentSlot = idx
  // Business Target win is checked at the start of a player's turn, so it must
  // have been held since they achieved it (PRD section 24.3).
  checkTargetWin(next, idx)
}

// Is the current player standing on a hub whose active power they could still
// use? If so, the turn should NOT auto-end (they may want to travel).
function onUsableHub(state: GameState, slot: number): boolean {
  const p = state.players[slot]
  if (p.position === DELHI_INDEX) return p.cash >= 50 && STATES.some((s) => !state.properties[s.id])
  if (p.position === KOLKATA_INDEX) {
    return (
      p.cash >= 70 &&
      Object.keys(state.properties).some(
        (id) => state.properties[id].ownerSlot === slot && STATE_BY_ID[id],
      )
    )
  }
  return false
}

// After a move/decision resolves, end the turn automatically when nothing is
// left for the player to decide (no purchase, no auction/trade, no usable hub).
// Doubles roll again automatically; a jailed/finished player just advances.
function maybeAutoEnd(next: GameState): void {
  if (next.phase !== "action" || next.winnerSlot !== null) return
  if (next.pendingPurchase || next.auction || next.trade) return
  if (onUsableHub(next, next.currentSlot)) return
  const cur = next.players[next.currentSlot]
  if (next.extraTurn && !cur.inJail) {
    next.extraTurn = false
    next.phase = "roll"
    next.dice = null
    log(next, `${cur.name} rolled doubles and takes another turn.`)
    return
  }
  advanceTurn(next)
}

export function endTurn(state: GameState): GameState {
  const next = clone(state)
  if (next.winnerSlot !== null) return next
  const cur = next.players[next.currentSlot]
  if (next.extraTurn && !cur.bankrupt && !cur.inJail) {
    next.extraTurn = false
    next.phase = "roll"
    next.dice = null
    next.pendingPurchase = null
    log(next, `${cur.name} rolled doubles and takes another turn.`)
    return next
  }
  advanceTurn(next)
  return next
}

function nameOf(id: string): string {
  return STATE_BY_ID[id]?.name ?? INFRA_BY_ID[id]?.name ?? id
}
