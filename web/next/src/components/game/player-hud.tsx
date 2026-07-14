"use client"

import {
  auctionMinBid,
  type GameState,
  INFRA_BY_ID,
  JAIL_FINE,
  netWorth,
  priceOf,
  STATE_BY_ID,
  TOKEN_EMOJI,
  type TokenDesign,
} from "@packages/dhanda"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import type { GameActionType, TradeInput } from "@/lib/dhanda/client"
import { cn } from "@/lib/utils"

const nameOf = (id: string) => STATE_BY_ID[id]?.name ?? INFRA_BY_ID[id]?.name ?? id

// Board indices of the two travel hubs on the trimmed 30-space board.
const DELHI_INDEX = 5
const KOLKATA_INDEX = 13

type Act = (
  type: GameActionType,
  opts?: { propertyId?: string; amount?: number; trade?: TradeInput },
) => void

// A slim horizontal roster: avatar, name, cash. Always visible, takes one row so
// the board keeps the rest of the screen. The active player's chip is tinted.
export function PlayerStrip({
  state,
  youAreSlot,
}: {
  state: GameState
  youAreSlot: number | null
}) {
  return (
    <div className="flex shrink-0 flex-wrap gap-1.5">
      {state.players.map((p) => {
        const isCur = p.slot === state.currentSlot && state.winnerSlot === null
        const isWinner = state.winnerSlot === p.slot
        return (
          <div
            key={p.slot}
            className={cn(
              "flex min-w-0 flex-1 basis-[130px] items-center gap-2 rounded-xl border px-2 py-1.5 transition",
              isCur ? "border-transparent" : "border-border",
              p.bankrupt && "opacity-40",
            )}
            style={isCur ? { backgroundColor: `${p.color}22`, borderColor: p.color } : undefined}
          >
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-lg"
              style={{ backgroundColor: `${p.color}22` }}
            >
              {TOKEN_EMOJI[p.tokenDesign as TokenDesign]}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1">
                <span className="truncate text-sm font-bold" style={{ color: p.color }}>
                  {p.name}
                </span>
                {youAreSlot === p.slot && (
                  <span className="text-muted-foreground shrink-0 text-[10px]">you</span>
                )}
                {isWinner && <span>👑</span>}
                {isCur && !isWinner && <span className="shrink-0 text-xs">🎲</span>}
                {p.inJail && <span title="Under investigation">🚨</span>}
                {p.clearances > 0 && (
                  <span title="Clearance Cards" className="shrink-0 text-[10px]">
                    🪪{p.clearances > 1 ? `×${p.clearances}` : ""}
                  </span>
                )}
              </span>
              <span className="block truncate text-base font-black tabular-nums">
                ₹{p.cash.toLocaleString("en-IN")}
              </span>
              <span className="text-muted-foreground block truncate text-[11px] tabular-nums">
                Net ₹{netWorth(state, p.slot).toLocaleString("en-IN")}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

// A floating popup that appears over the board ONLY when there is something to
// act on (your turn, an auction, or a trade). Otherwise it renders nothing, so
// the board keeps the full screen.
export function ActionSheet({
  state,
  youAreSlot,
  onAct,
  onManage,
  onOpenTrade,
  onOpenHub,
}: {
  state: GameState
  youAreSlot: number | null
  onAct: Act
  onManage: (propertyId: string) => void
  onOpenTrade: () => void
  onOpenHub: (hub: "delhi" | "kolkata") => void
}) {
  const otherActive = state.players.filter((p) => !p.bankrupt && p.slot !== youAreSlot).length
  const me = youAreSlot !== null ? state.players[youAreSlot] : null
  const onDelhi = me?.position === DELHI_INDEX
  const onKolkata = me?.position === KOLKATA_INDEX
  const iOwnAState = me
    ? Object.keys(state.properties).some(
        (id) => state.properties[id].ownerSlot === me.slot && STATE_BY_ID[id],
      )
    : false
  const yourTurn =
    youAreSlot !== null && state.currentSlot === youAreSlot && state.winnerSlot === null
  const pending = state.pendingPurchase
  const myProps = me
    ? Object.keys(state.properties).filter((id) => state.properties[id].ownerSlot === me.slot)
    : []

  // Nothing for anyone to decide right now -> don't cover the board.
  if (!state.auction && !state.trade && !yourTurn) return null

  let body: ReactNode

  if (state.auction) {
    body = <AuctionPanel state={state} youAreSlot={youAreSlot} onAct={onAct} />
  } else if (state.trade) {
    body = <TradePanel state={state} youAreSlot={youAreSlot} onAct={onAct} />
  } else if (state.phase === "decide") {
    body = (
      <div className="space-y-2 text-center">
        <p className="text-muted-foreground text-sm">
          You rolled {state.dice?.[0]} + {state.dice?.[1]}. Keep it, or use your free reroll?
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={() => onAct("keepRoll")}>
            Keep
          </Button>
          <Button size="lg" variant="secondary" onClick={() => onAct("reroll")}>
            🎲 Free reroll
          </Button>
        </div>
      </div>
    )
  } else if (state.phase === "roll") {
    body = me?.inJail ? (
      <div className="space-y-2">
        <p className="text-muted-foreground text-center text-sm">
          🚨 You&apos;re under investigation.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="lg"
            variant="secondary"
            disabled={(me?.cash ?? 0) < JAIL_FINE}
            onClick={() => onAct("payJailFine")}
          >
            Pay ₹{JAIL_FINE}
          </Button>
          <Button size="lg" onClick={() => onAct("roll")}>
            Roll for doubles
          </Button>
        </div>
        {(me?.clearances ?? 0) > 0 && (
          <Button
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() => onAct("useClearance")}
          >
            🪪 Use Clearance Card
          </Button>
        )}
      </div>
    ) : (
      <div className="space-y-2">
        <Button size="lg" className="h-14 w-full text-lg" onClick={() => onAct("roll")}>
          🎲 Roll dice
        </Button>
        {otherActive > 0 && (
          <Button size="sm" variant="ghost" className="w-full" onClick={onOpenTrade}>
            🤝 Propose trade
          </Button>
        )}
        <AssetChips ids={myProps} state={state} onManage={onManage} />
      </div>
    )
  } else {
    // action phase: landed, may buy / travel / trade / end turn.
    body = (
      <div className="space-y-2">
        {pending && (
          <div className="grid gap-2">
            <Button
              size="lg"
              disabled={(me?.cash ?? 0) < priceOf(pending)}
              onClick={() => onAct("buy")}
            >
              Buy {nameOf(pending)} (₹{priceOf(pending)})
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onAct("decline")}>
              Decline &amp; auction
            </Button>
          </div>
        )}
        {onDelhi && (
          <Button size="lg" variant="ghost" className="w-full" onClick={() => onOpenHub("delhi")}>
            ✈️ Fly to a state (₹50)
          </Button>
        )}
        {onKolkata && iOwnAState && (
          <Button size="lg" variant="ghost" className="w-full" onClick={() => onOpenHub("kolkata")}>
            🚉 Rail to your state (₹70)
          </Button>
        )}
        {otherActive > 0 && (
          <Button size="sm" variant="ghost" className="w-full" onClick={onOpenTrade}>
            🤝 Propose trade
          </Button>
        )}
        <Button size="lg" variant="outline" className="w-full" onClick={() => onAct("endTurn")}>
          End turn
        </Button>
      </div>
    )
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-2">
      <div className="bg-card/95 pointer-events-auto w-full max-w-xs rounded-2xl border p-3 shadow-2xl backdrop-blur-sm">
        {body}
      </div>
    </div>
  )
}

// Compact chips for the current player's holdings; tap to build / mortgage.
function AssetChips({
  ids,
  state,
  onManage,
}: {
  ids: string[]
  state: GameState
  onManage: (propertyId: string) => void
}) {
  if (ids.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1 border-t pt-2">
      {ids.map((id) => {
        const prop = state.properties[id]
        return (
          <button
            key={id}
            type="button"
            onClick={() => onManage(id)}
            className={cn(
              "hover:bg-muted rounded-md border px-1.5 py-0.5 text-[11px]",
              prop.mortgaged && "line-through opacity-50",
            )}
          >
            {nameOf(id)}
            {STATE_BY_ID[id] && prop.level > 0 && ` L${prop.level}`}
          </button>
        )
      })}
    </div>
  )
}

function AuctionPanel({
  state,
  youAreSlot,
  onAct,
}: {
  state: GameState
  youAreSlot: number | null
  onAct: Act
}) {
  const a = state.auction!
  const me = youAreSlot !== null ? state.players[youAreSlot] : null
  const min = auctionMinBid(a)
  const myBidTurn = youAreSlot !== null && a.turnSlot === youAreSlot && state.winnerSlot === null
  const highName = a.highBidderSlot !== null ? state.players[a.highBidderSlot].name : null
  const bidder = state.players[a.turnSlot]
  const jump = min + 40

  return (
    <div className="space-y-3 text-center">
      <div>
        <p className="text-sm font-bold">🔨 Auction</p>
        <p className="text-lg font-black">{nameOf(a.propertyId)}</p>
        <p className="text-muted-foreground text-sm">
          {highName ? (
            <>
              High bid <span className="font-bold">₹{a.highBid}</span> by{" "}
              <span style={{ color: state.players[a.highBidderSlot!].color }}>{highName}</span>
            </>
          ) : (
            "No bids yet"
          )}
        </p>
      </div>

      {myBidTurn ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="lg"
              disabled={(me?.cash ?? 0) < min}
              onClick={() => onAct("bid", { amount: min })}
            >
              Bid ₹{min}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={(me?.cash ?? 0) < jump}
              onClick={() => onAct("bid", { amount: jump })}
            >
              Bid ₹{jump}
            </Button>
          </div>
          <Button size="lg" variant="outline" className="w-full" onClick={() => onAct("passBid")}>
            Pass
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Waiting for <span style={{ color: bidder?.color }}>{bidder?.name}</span> to bid...
        </p>
      )}
    </div>
  )
}

function bundleText(b: { cash: number; properties: string[]; clearances: number }): string {
  const parts: string[] = []
  if (b.cash > 0) parts.push(`₹${b.cash.toLocaleString("en-IN")}`)
  for (const id of b.properties) parts.push(nameOf(id))
  if (b.clearances > 0) parts.push(`${b.clearances} Clearance Card${b.clearances > 1 ? "s" : ""}`)
  return parts.length ? parts.join(", ") : "nothing"
}

function TradePanel({
  state,
  youAreSlot,
  onAct,
}: {
  state: GameState
  youAreSlot: number | null
  onAct: Act
}) {
  const t = state.trade!
  const from = state.players[t.fromSlot]
  const to = state.players[t.toSlot]
  const iAmRecipient = youAreSlot === t.toSlot
  const iAmProposer = youAreSlot === t.fromSlot

  return (
    <div className="space-y-3 text-center">
      <div>
        <p className="text-sm font-bold">🤝 Trade offer</p>
        <p className="text-sm">
          <span style={{ color: from.color }}>{from.name}</span> →{" "}
          <span style={{ color: to.color }}>{to.name}</span>
        </p>
      </div>
      <div className="space-y-2 text-left text-xs">
        <div className="bg-muted/50 rounded-lg p-2">
          <p className="text-muted-foreground">{to.name} receives</p>
          <p className="font-semibold">{bundleText(t.give)}</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-2">
          <p className="text-muted-foreground">{to.name} gives</p>
          <p className="font-semibold">{bundleText(t.want)}</p>
        </div>
      </div>

      {iAmRecipient ? (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={() => onAct("acceptTrade")}>
            Accept
          </Button>
          <Button size="lg" variant="secondary" onClick={() => onAct("rejectTrade")}>
            Reject
          </Button>
        </div>
      ) : iAmProposer ? (
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">Waiting for {to.name} to respond...</p>
          <Button size="sm" variant="ghost" onClick={() => onAct("rejectTrade")}>
            Cancel offer
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {from.name} is proposing a trade to {to.name}.
        </p>
      )}
    </div>
  )
}
