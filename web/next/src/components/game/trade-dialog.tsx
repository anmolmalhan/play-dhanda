"use client"

import { type GameState, INFRA_BY_ID, STATE_BY_ID } from "@packages/dhanda"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { GameActionType, TradeInput } from "@/lib/dhanda/client"
import { cn } from "@/lib/utils"

const nameOf = (id: string) => STATE_BY_ID[id]?.name ?? INFRA_BY_ID[id]?.name ?? id

// Only undeveloped properties can be traded (PRD section 20).
const tradableOf = (state: GameState, slot: number) =>
  Object.keys(state.properties).filter(
    (id) => state.properties[id].ownerSlot === slot && state.properties[id].level === 0,
  )

function PropChips({
  ids,
  selected,
  onToggle,
}: {
  ids: string[]
  selected: Set<string>
  onToggle: (id: string) => void
}) {
  if (ids.length === 0) return <p className="text-muted-foreground text-xs">No tradable property</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onToggle(id)}
          className={cn(
            "rounded-md border px-2 py-1 text-xs",
            selected.has(id) ? "border-primary bg-primary/10" : "hover:bg-muted",
          )}
        >
          {nameOf(id)}
        </button>
      ))}
    </div>
  )
}

export function TradeDialog({
  open,
  onClose,
  state,
  youAreSlot,
  onAct,
}: {
  open: boolean
  onClose: () => void
  state: GameState
  youAreSlot: number | null
  onAct: (type: GameActionType, opts?: { trade?: TradeInput }) => void
}) {
  const me = youAreSlot !== null ? state.players[youAreSlot] : null
  const others = state.players.filter((p) => !p.bankrupt && p.slot !== youAreSlot)

  const [partner, setPartner] = useState<number>(others[0]?.slot ?? -1)
  const [give, setGive] = useState<Set<string>>(new Set())
  const [want, setWant] = useState<Set<string>>(new Set())
  const [giveCash, setGiveCash] = useState(0)
  const [wantCash, setWantCash] = useState(0)
  const [giveClear, setGiveClear] = useState(0)
  const [wantClear, setWantClear] = useState(0)

  // Reset the form whenever the dialog opens.
  useEffect(() => {
    if (!open) return
    setPartner(others[0]?.slot ?? -1)
    setGive(new Set())
    setWant(new Set())
    setGiveCash(0)
    setWantCash(0)
    setGiveClear(0)
    setWantClear(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!me) return null
  const partnerPlayer = partner >= 0 ? state.players[partner] : null

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setter(next)
  }

  const empty =
    give.size === 0 &&
    want.size === 0 &&
    giveCash === 0 &&
    wantCash === 0 &&
    giveClear === 0 &&
    wantClear === 0

  const send = () => {
    if (partner < 0 || empty) return
    onAct("proposeTrade", {
      trade: {
        toSlot: partner,
        give: { cash: giveCash, properties: [...give], clearances: giveClear },
        want: { cash: wantCash, properties: [...want], clearances: wantClear },
      },
    })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Propose a trade</DialogTitle>
        </DialogHeader>

        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Trade with</p>
          <div className="flex flex-wrap gap-1.5">
            {others.map((p) => (
              <button
                key={p.slot}
                type="button"
                onClick={() => {
                  setPartner(p.slot)
                  setWant(new Set())
                  setWantCash(0)
                  setWantClear(0)
                }}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-sm font-medium",
                  partner === p.slot ? "border-primary bg-primary/10" : "hover:bg-muted",
                )}
                style={{ color: p.color }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* You give */}
          <div className="space-y-2 rounded-xl border p-2.5">
            <p className="text-sm font-semibold">You give</p>
            <PropChips
              ids={tradableOf(state, me.slot)}
              selected={give}
              onToggle={(id) => toggle(give, setGive, id)}
            />
            <label className="block text-xs">
              Cash (max ₹{me.cash})
              <Input
                type="number"
                min={0}
                max={me.cash}
                value={giveCash || ""}
                onChange={(e) => setGiveCash(clamp(e.target.value, me.cash))}
                className="mt-1 h-8"
              />
            </label>
            {me.clearances > 0 && (
              <label className="block text-xs">
                Clearance Cards (max {me.clearances})
                <Input
                  type="number"
                  min={0}
                  max={me.clearances}
                  value={giveClear || ""}
                  onChange={(e) => setGiveClear(clamp(e.target.value, me.clearances))}
                  className="mt-1 h-8"
                />
              </label>
            )}
          </div>

          {/* You get */}
          <div className="space-y-2 rounded-xl border p-2.5">
            <p className="text-sm font-semibold">You get</p>
            {partnerPlayer ? (
              <>
                <PropChips
                  ids={tradableOf(state, partnerPlayer.slot)}
                  selected={want}
                  onToggle={(id) => toggle(want, setWant, id)}
                />
                <label className="block text-xs">
                  Cash (max ₹{partnerPlayer.cash})
                  <Input
                    type="number"
                    min={0}
                    max={partnerPlayer.cash}
                    value={wantCash || ""}
                    onChange={(e) => setWantCash(clamp(e.target.value, partnerPlayer.cash))}
                    className="mt-1 h-8"
                  />
                </label>
                {partnerPlayer.clearances > 0 && (
                  <label className="block text-xs">
                    Clearance Cards (max {partnerPlayer.clearances})
                    <Input
                      type="number"
                      min={0}
                      max={partnerPlayer.clearances}
                      value={wantClear || ""}
                      onChange={(e) =>
                        setWantClear(clamp(e.target.value, partnerPlayer.clearances))
                      }
                      className="mt-1 h-8"
                    />
                  </label>
                )}
              </>
            ) : (
              <p className="text-muted-foreground text-xs">Pick a player</p>
            )}
          </div>
        </div>

        <Button onClick={send} disabled={empty || partner < 0} className="w-full">
          Send offer
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function clamp(value: string, max: number): number {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(n, max)
}
