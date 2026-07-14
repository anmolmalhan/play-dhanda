"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { GameBoard } from "@/components/game/game-board"
import { HubTravelDialog } from "@/components/game/hub-travel-dialog"
import { ActionSheet, PlayerStrip } from "@/components/game/player-hud"
import { PropertyDialog } from "@/components/game/property-dialog"
import { TradeDialog } from "@/components/game/trade-dialog"
import { WaitingRoom } from "@/components/game/waiting-room"
import {
  type GameActionType,
  getRoomState,
  type Identity,
  loadIdentity,
  openRoomSocket,
  type RoomSnapshot,
  sendAction,
  type TradeInput,
} from "@/lib/dhanda/client"

export function RoomClient({ code }: { code: string }) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null)
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [tradeOpen, setTradeOpen] = useState(false)
  const [hubOpen, setHubOpen] = useState<"delhi" | "kolkata" | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const identityRef = useRef<Identity | null>(null)
  identityRef.current = identity

  const refresh = useCallback(async () => {
    const token = identityRef.current?.playerToken ?? null
    const { data } = await getRoomState(code, token)
    if (data) setSnapshot(data)
    setLoaded(true)
  }, [code])

  const refreshRef = useRef(refresh)
  refreshRef.current = refresh

  // Load this browser's identity for the room, then do a first fetch.
  useEffect(() => {
    setIdentity(loadIdentity(code))
  }, [code])

  // Fetch on mount and again the moment identity loads from localStorage, so
  // the host/returning player isn't shown the join form on first paint.
  useEffect(() => {
    void refresh()
  }, [refresh, identity])

  // Realtime poke socket with reconnect + polling fallback.
  useEffect(() => {
    let ws: WebSocket | null = null
    let closed = false
    let delay = 1000
    let timer: ReturnType<typeof setTimeout> | undefined

    const connect = () => {
      try {
        ws = openRoomSocket(code)
      } catch {
        return
      }
      ws.addEventListener("open", () => {
        delay = 1000
      })
      ws.addEventListener("message", () => void refreshRef.current())
      ws.addEventListener("close", () => {
        if (closed) return
        timer = setTimeout(connect, delay)
        delay = Math.min(delay * 2, 15000)
      })
      ws.addEventListener("error", () => {
        try {
          ws?.close()
        } catch {
          // ignore
        }
      })
    }
    connect()

    // Polling backup in case the socket is unavailable (no keys, cold instance).
    const poll = setInterval(() => void refreshRef.current(), 3000)

    return () => {
      closed = true
      clearTimeout(timer)
      clearInterval(poll)
      try {
        ws?.close()
      } catch {
        // ignore
      }
    }
  }, [code])

  const act = useCallback(
    async (
      type: GameActionType,
      opts?: { propertyId?: string; amount?: number; trade?: TradeInput },
    ) => {
      const token = identityRef.current?.playerToken
      if (!token) return
      setNotice(null)
      const { data, error } = await sendAction(code, token, type, opts)
      if (error) {
        setNotice(error.message)
        return
      }
      if (data?.state) {
        setSnapshot((prev) =>
          prev ? { ...prev, state: data.state, winnerSlot: data.state.winnerSlot } : prev,
        )
      }
      void refresh()
    },
    [code, refresh],
  )

  const onJoined = useCallback(
    (id: Identity) => {
      setIdentity(id)
      identityRef.current = id
      void refresh()
    },
    [refresh],
  )

  if (!loaded || !snapshot) {
    return (
      <main className="flex min-h-svh items-center justify-center">
        <p className="text-muted-foreground">Loading room {code}...</p>
      </main>
    )
  }

  if (snapshot.status === "waiting" || !snapshot.state) {
    return <WaitingRoom code={code} snapshot={snapshot} identity={identity} onJoined={onJoined} />
  }

  const state = snapshot.state

  return (
    <main className="flex h-[100svh] flex-col overflow-hidden p-2 sm:p-3">
      <div className="flex shrink-0 items-center justify-between pb-2">
        <h1 className="text-xl font-black tracking-tight sm:text-2xl">
          <span className="text-orange-500">Dhanda</span>
          <span className="text-muted-foreground ml-2 text-xs font-medium sm:text-sm">
            Room {code}
          </span>
        </h1>
        {snapshot.winnerSlot !== null && (
          <span className="rounded-full bg-orange-500 px-3 py-1 text-sm font-bold text-white">
            {state.players[snapshot.winnerSlot]?.name} wins!
          </span>
        )}
      </div>

      {notice && (
        <p className="mb-2 shrink-0 rounded-md bg-amber-100 px-3 py-1.5 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {notice}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {/* The board owns the screen; the action popup floats over its lower edge. */}
        <div className="relative min-h-0 w-full flex-1">
          <GameBoard state={state} onSelect={setSelected} />
          <ActionSheet
            state={state}
            youAreSlot={snapshot.youAreSlot}
            onAct={act}
            onManage={setSelected}
            onOpenTrade={() => setTradeOpen(true)}
            onOpenHub={setHubOpen}
          />
        </div>
        {/* Slim roster - one row, so the board keeps the rest of the height. */}
        <PlayerStrip state={state} youAreSlot={snapshot.youAreSlot} />
      </div>

      <PropertyDialog
        propertyId={selected}
        state={state}
        youAreSlot={snapshot.youAreSlot}
        onAct={act}
        onClose={() => setSelected(null)}
      />

      <TradeDialog
        open={tradeOpen}
        onClose={() => setTradeOpen(false)}
        state={state}
        youAreSlot={snapshot.youAreSlot}
        onAct={act}
      />

      <HubTravelDialog
        hub={hubOpen}
        onClose={() => setHubOpen(null)}
        state={state}
        youAreSlot={snapshot.youAreSlot}
        onAct={act}
      />
    </main>
  )
}
