"use client"

import { MAX_PLAYERS, TOKEN_DESIGNS, TOKEN_EMOJI, type TokenDesign } from "@packages/dhanda"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  type Identity,
  joinRoom,
  type RoomSnapshot,
  saveIdentity,
  startGame,
} from "@/lib/dhanda/client"
import { cn } from "@/lib/utils"

export function WaitingRoom({
  code,
  snapshot,
  identity,
  onJoined,
}: {
  code: string
  snapshot: RoomSnapshot
  identity: Identity | null
  onJoined: (id: Identity) => void
}) {
  const isPlayer = snapshot.youAreSlot !== null && identity !== null
  const [name, setName] = useState("")
  const [token, setToken] = useState<TokenDesign>("scooter")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<"classic" | "timed" | "target">("classic")
  const [minutes, setMinutes] = useState(30)

  async function handleJoin() {
    if (!name.trim()) return setError("Enter your name")
    setBusy(true)
    setError(null)
    const { data, error } = await joinRoom(code, name.trim(), token)
    setBusy(false)
    if (error || !data) return setError(error?.message ?? "Could not join")
    saveIdentity(code, { playerToken: data.playerToken, slot: data.slot })
    onJoined({ playerToken: data.playerToken, slot: data.slot })
  }

  async function handleStart() {
    if (!identity) return
    setBusy(true)
    setError(null)
    const { error } = await startGame(code, identity.playerToken, mode, minutes)
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-lg flex-col items-center justify-center gap-6 p-6">
      <div className="text-center">
        <p className="text-muted-foreground text-sm">Room code</p>
        <p className="text-5xl font-black tracking-[0.3em] text-orange-500">{code}</p>
        <p className="text-muted-foreground mt-1 text-sm">Share this code with your friends.</p>
      </div>

      <div className="w-full rounded-2xl border p-5">
        <p className="mb-3 font-semibold">
          Players ({snapshot.players.length}/{MAX_PLAYERS})
        </p>
        <ul className="space-y-2">
          {snapshot.players.map((p) => (
            <li key={p.slot} className="flex items-center gap-3">
              <span
                className="flex size-9 items-center justify-center rounded-lg text-xl"
                style={{ backgroundColor: `${p.color}22` }}
              >
                {TOKEN_EMOJI[p.tokenDesign as TokenDesign]}
              </span>
              <span className="font-medium">{p.name}</span>
              {snapshot.isHost && p.slot === 0 && (
                <span className="text-muted-foreground text-xs">host</span>
              )}
              <span className="ml-auto size-3 rounded-full" style={{ backgroundColor: p.color }} />
            </li>
          ))}
        </ul>
      </div>

      {error && <p className="text-destructive text-sm">{error}</p>}

      {!isPlayer ? (
        <div className="w-full space-y-3 rounded-2xl border p-5">
          <p className="font-semibold">Join this game</p>
          <div className="space-y-2">
            <Label htmlFor="join-name">Your name</Label>
            <Input
              id="join-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={20}
              placeholder="Your name"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {TOKEN_DESIGNS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setToken(t)}
                className={cn(
                  "flex size-10 items-center justify-center rounded-lg border text-xl",
                  token === t ? "border-primary ring-primary/40 ring-2" : "border-border",
                )}
                aria-label={t}
              >
                {TOKEN_EMOJI[t]}
              </button>
            ))}
          </div>
          <Button
            onClick={handleJoin}
            disabled={busy || snapshot.players.length >= MAX_PLAYERS}
            className="w-full"
          >
            {snapshot.players.length >= MAX_PLAYERS ? "Room full" : "Join game"}
          </Button>
        </div>
      ) : snapshot.isHost ? (
        <div className="w-full space-y-3">
          <div className="rounded-2xl border p-4">
            <p className="mb-2 text-sm font-semibold">Game mode</p>
            <div className="grid gap-2">
              {(
                [
                  { id: "classic", label: "Classic Empire", desc: "Last player standing wins." },
                  {
                    id: "timed",
                    label: "Timed Net-Worth",
                    desc: "Highest net worth when time runs out.",
                  },
                  {
                    id: "target",
                    label: "Business Target",
                    desc: "First to a full group + a hub + ₹3,500.",
                  },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "rounded-xl border p-2.5 text-left",
                    mode === m.id ? "border-primary bg-primary/5" : "hover:bg-muted",
                  )}
                >
                  <p className="text-sm font-semibold">{m.label}</p>
                  <p className="text-muted-foreground text-xs">{m.desc}</p>
                </button>
              ))}
            </div>
            {mode === "timed" && (
              <div className="mt-3">
                <p className="text-muted-foreground mb-1 text-xs">Duration</p>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 15, 30, 60, 90, 120].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setMinutes(min)}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-sm",
                        minutes === min ? "border-primary bg-primary/10" : "hover:bg-muted",
                      )}
                    >
                      {min}m
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <Button
            onClick={handleStart}
            disabled={busy || snapshot.players.length < 2}
            className="w-full"
            size="lg"
          >
            {snapshot.players.length < 2 ? "Waiting for players..." : "Start game"}
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">Waiting for the host to start the game...</p>
      )}
    </main>
  )
}
