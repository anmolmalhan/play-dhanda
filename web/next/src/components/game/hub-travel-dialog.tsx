"use client"

import { type GameState, STATE_BY_ID, STATES } from "@packages/dhanda"

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { GameActionType } from "@/lib/dhanda/client"
import { cn } from "@/lib/utils"

// Delhi Airport: fly to any unowned state for ₹50. Kolkata Railways: rail to any
// state you own for ₹70.
export function HubTravelDialog({
  hub,
  onClose,
  state,
  youAreSlot,
  onAct,
}: {
  hub: "delhi" | "kolkata" | null
  onClose: () => void
  state: GameState
  youAreSlot: number | null
  onAct: (type: GameActionType, opts?: { propertyId?: string }) => void
}) {
  const open = hub !== null
  const targets =
    hub === "delhi"
      ? STATES.filter((s) => !state.properties[s.id]).map((s) => s.id)
      : youAreSlot !== null
        ? Object.keys(state.properties).filter(
            (id) => state.properties[id].ownerSlot === youAreSlot && STATE_BY_ID[id],
          )
        : []

  const go = (id: string) => {
    onAct(hub === "delhi" ? "airportTravel" : "railTravel", { propertyId: id })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {hub === "delhi"
              ? "✈️ Fly to any unowned state (₹50)"
              : "🚉 Rail to a state you own (₹70)"}
          </DialogTitle>
        </DialogHeader>
        {targets.length === 0 ? (
          <p className="text-muted-foreground text-sm">No eligible destination.</p>
        ) : (
          <div className="flex max-h-[50vh] flex-wrap gap-1.5 overflow-y-auto">
            {targets.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                className={cn("hover:bg-muted rounded-md border px-2.5 py-1.5 text-sm")}
              >
                {STATE_BY_ID[id].name}
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
