"use client"

import {
  DEV_NAMES,
  type GameState,
  GROUP_BY_ID,
  infraFee,
  INFRA_BY_ID,
  MAX_LEVEL,
  mortgageValueOf,
  revenueAt,
  STATE_BY_ID,
} from "@packages/dhanda"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { GameActionType } from "@/lib/dhanda/client"

export function PropertyDialog({
  propertyId,
  state,
  youAreSlot,
  onAct,
  onClose,
}: {
  propertyId: string | null
  state: GameState
  youAreSlot: number | null
  onAct: (type: GameActionType, opts?: { propertyId?: string; amount?: number }) => void
  onClose: () => void
}) {
  const open = propertyId !== null
  const st = propertyId ? STATE_BY_ID[propertyId] : undefined
  const infra = propertyId ? INFRA_BY_ID[propertyId] : undefined
  const owned = propertyId ? state.properties[propertyId] : undefined
  const yourTurn =
    youAreSlot !== null && state.currentSlot === youAreSlot && state.winnerSlot === null
  const isMine = owned !== undefined && owned.ownerSlot === youAreSlot
  const ownerName = owned !== undefined ? state.players[owned.ownerSlot]?.name : null
  const group = st ? GROUP_BY_ID[st.region] : undefined

  const run = (type: GameActionType) => {
    if (propertyId) onAct(type, { propertyId })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        {st && (
          <>
            <DialogHeader>
              <span
                className="mb-1 inline-block h-1.5 w-16 rounded-full"
                style={{ backgroundColor: group?.color }}
              />
              <DialogTitle className="flex items-center justify-between">
                {st.name}
                <span className="text-muted-foreground text-xs font-normal">{group?.name}</span>
              </DialogTitle>
            </DialogHeader>

            <div className="grid grid-cols-3 gap-2 text-sm">
              <Stat label="Price" value={`₹${st.price}`} />
              <Stat label="Upgrade" value={`₹${st.upgradeCost}`} />
              <Stat label="Mortgage" value={`₹${st.mortgage}`} />
            </div>

            <div className="rounded-lg border">
              {Array.from({ length: MAX_LEVEL + 1 }).map((_, lvl) => (
                <div
                  key={lvl}
                  className={`flex items-center justify-between px-3 py-1 text-xs ${
                    owned?.level === lvl ? "bg-muted font-semibold" : ""
                  }`}
                >
                  <span>{DEV_NAMES[lvl]}</span>
                  <span className="tabular-nums">₹{revenueAt(st.baseCharge, lvl)}</span>
                </div>
              ))}
            </div>

            <div className="text-muted-foreground space-y-0.5 text-xs">
              <p>🏛️ Capital: {st.capital}</p>
              <p>🏭 Industry: {st.industry}</p>
              <p>⭐ Known for: {st.famous}</p>
            </div>
          </>
        )}

        {infra && (
          <>
            <DialogHeader>
              <DialogTitle>{infra.name}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Stat label="Price" value={`₹${infra.price}`} />
              <Stat label="Mortgage" value={`₹${mortgageValueOf(infra.id)}`} />
            </div>
            <div className="rounded-lg border">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-center justify-between px-3 py-1 text-xs">
                  <span>
                    {n} hub{n > 1 ? "s" : ""} owned
                  </span>
                  <span className="tabular-nums">₹{infraFee(n)}</span>
                </div>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              Landing fee scales with how many infrastructure hubs the owner holds.
            </p>
          </>
        )}

        <p className="text-sm">
          {owned ? (
            <>
              Owned by <span className="font-semibold">{isMine ? "you" : ownerName}</span>
              {owned.mortgaged && " (mortgaged)"}
            </>
          ) : (
            <span className="text-muted-foreground">Unowned</span>
          )}
        </p>

        {isMine && yourTurn && (
          <div className="flex flex-wrap gap-2">
            {st && !owned?.mortgaged && (owned?.level ?? 0) < MAX_LEVEL && (
              <Button size="sm" onClick={() => run("build")}>
                Build (₹{st.upgradeCost})
              </Button>
            )}
            {st && (owned?.level ?? 0) > 0 && (
              <Button size="sm" variant="secondary" onClick={() => run("sell")}>
                Sell development
              </Button>
            )}
            {!owned?.mortgaged ? (
              <Button size="sm" variant="outline" onClick={() => run("mortgage")}>
                Mortgage
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => run("unmortgage")}>
                Clear mortgage
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/50 rounded-lg p-2 text-center">
      <p className="text-muted-foreground text-[10px]">{label}</p>
      <p className="font-bold">{value}</p>
    </div>
  )
}
