import type { GameState, TokenDesign, TradeBundle } from "@packages/dhanda"

import { apiClient, unwrap } from "@/lib/api/client"

// Shape returned by GET /dhanda/rooms/:code/state.
export interface PublicPlayer {
  slot: number
  name: string
  color: string
  tokenDesign: string
}

export interface RoomSnapshot {
  roomCode: string
  status: "waiting" | "active" | "finished"
  mode: string
  youAreSlot: number | null
  isHost: boolean
  players: PublicPlayer[]
  winnerSlot: number | null
  state: GameState | null
}

export interface TradeInput {
  toSlot: number
  give: TradeBundle
  want: TradeBundle
}

export type GameActionType =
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

// --- browser identity store (per room) -------------------------------------

export interface Identity {
  playerToken: string
  slot: number
}

const idKey = (code: string) => `dhanda:${code.toUpperCase()}`

export function saveIdentity(code: string, id: Identity): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(idKey(code), JSON.stringify(id))
}

export function loadIdentity(code: string): Identity | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(idKey(code))
  if (!raw) return null
  try {
    return JSON.parse(raw) as Identity
  } catch {
    return null
  }
}

// --- API calls -------------------------------------------------------------

export async function createRoom(name: string, tokenDesign: TokenDesign) {
  return unwrap(apiClient.dhanda.rooms.$post({ json: { name, tokenDesign } }))
}

export async function joinRoom(code: string, name: string, tokenDesign: TokenDesign) {
  return unwrap(
    apiClient.dhanda.rooms[":code"].join.$post({ param: { code }, json: { name, tokenDesign } }),
  )
}

export async function startGame(
  code: string,
  token: string,
  mode: "classic" | "timed" | "target" = "classic",
  durationMinutes?: number,
) {
  return unwrap(
    apiClient.dhanda.rooms[":code"].start.$post({
      param: { code },
      json: { token, mode, durationMinutes },
    }),
  )
}

export async function getRoomState(code: string, token: string | null) {
  const res = await unwrap(
    apiClient.dhanda.rooms[":code"].state.$get({
      param: { code },
      query: token ? { token } : {},
    }),
  )
  return res as { data: RoomSnapshot | null; error: typeof res.error }
}

export async function sendAction(
  code: string,
  token: string,
  type: GameActionType,
  opts?: { propertyId?: string; amount?: number; trade?: TradeInput },
) {
  return unwrap(
    apiClient.dhanda.rooms[":code"].action.$post({
      param: { code },
      json: {
        token,
        action: { type, propertyId: opts?.propertyId, amount: opts?.amount, trade: opts?.trade },
      },
    }),
  )
}

// Open the realtime poke socket for a room. Returns a WebSocket; the caller
// handles reconnect (connections close when the Function hits its max duration).
export function openRoomSocket(code: string): WebSocket {
  return apiClient.dhanda.ws.$ws({ query: { code } }) as unknown as WebSocket
}
