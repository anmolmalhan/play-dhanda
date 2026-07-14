"use client"

import { TOKEN_DESIGNS, TOKEN_EMOJI, type TokenDesign } from "@packages/dhanda"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createRoom, joinRoom, saveIdentity } from "@/lib/dhanda/client"
import { cn } from "@/lib/utils"

function TokenPicker({
  value,
  onChange,
}: {
  value: TokenDesign
  onChange: (t: TokenDesign) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {TOKEN_DESIGNS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          className={cn(
            "flex size-11 items-center justify-center rounded-lg border text-2xl transition",
            value === t
              ? "border-primary ring-primary/40 ring-2"
              : "border-border hover:border-primary/50",
          )}
          aria-label={t}
        >
          {TOKEN_EMOJI[t]}
        </button>
      ))}
    </div>
  )
}

export default function DhandaLobby() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [token, setToken] = useState<TokenDesign>("auto-rickshaw")
  const [joinCode, setJoinCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate() {
    if (!name.trim()) return setError("Enter your name first")
    setBusy(true)
    setError(null)
    const { data, error } = await createRoom(name.trim(), token)
    setBusy(false)
    if (error || !data) return setError(error?.message ?? "Could not create the game")
    saveIdentity(data.roomCode, { playerToken: data.playerToken, slot: data.slot })
    router.push(`/dhanda/${data.roomCode}`)
  }

  async function handleJoin() {
    if (!name.trim()) return setError("Enter your name first")
    if (!joinCode.trim()) return setError("Enter a room code")
    setBusy(true)
    setError(null)
    const code = joinCode.trim().toUpperCase()
    const { data, error } = await joinRoom(code, name.trim(), token)
    setBusy(false)
    if (error || !data) return setError(error?.message ?? "Could not join the game")
    saveIdentity(data.roomCode, { playerToken: data.playerToken, slot: data.slot })
    router.push(`/dhanda/${data.roomCode}`)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col items-center justify-center gap-8 p-6">
      <header className="text-center">
        <h1 className="text-5xl font-black tracking-tight">
          <span className="text-orange-500">Dhanda</span>
        </h1>
        <p className="text-muted-foreground mt-2 text-lg">India Ka Business Game</p>
      </header>

      <div className="w-full space-y-5 rounded-2xl border p-6 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="name">Your name</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Neeraj"
            maxLength={20}
          />
        </div>

        <div className="space-y-2">
          <Label>Pick your token</Label>
          <TokenPicker value={token} onChange={setToken} />
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border p-4">
            <p className="font-semibold">Start a new game</p>
            <p className="text-muted-foreground text-sm">Create a room and invite 1-5 friends.</p>
            <Button onClick={handleCreate} disabled={busy} className="w-full">
              Create game
            </Button>
          </div>

          <div className="space-y-2 rounded-xl border p-4">
            <p className="font-semibold">Join a game</p>
            <Input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Room code"
              maxLength={4}
              className="uppercase"
            />
            <Button onClick={handleJoin} disabled={busy} variant="secondary" className="w-full">
              Join game
            </Button>
          </div>
        </div>
      </div>
    </main>
  )
}
