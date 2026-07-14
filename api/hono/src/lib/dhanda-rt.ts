// In-process realtime registry for Dhanda rooms.
//
// A WebSocket connection is pinned to the Function/Bun instance that accepted
// it. When a mutation happens on that instance we "poke" the sockets it holds
// for that room; each client then refetches its own /state. This works for
// local dev, self-hosted/Docker (single Bun process), and single-instance
// Vercel Fluid. Cross-instance fan-out (multiple Vercel instances) can later be
// added by publishing the same poke through Redis pub/sub, without changing any
// caller: only broadcast() and the subscribe path would learn about Redis.

type Poker = { send: (data: string) => void }

const rooms = new Map<string, Set<Poker>>()
const POKE = JSON.stringify({ type: "changed" })

const key = (code: string) => code.toUpperCase()

export function subscribe(code: string, ws: Poker): void {
  const k = key(code)
  let set = rooms.get(k)
  if (!set) {
    set = new Set()
    rooms.set(k, set)
  }
  set.add(ws)
}

export function unsubscribe(code: string, ws: Poker): void {
  const set = rooms.get(key(code))
  if (!set) return
  set.delete(ws)
  if (set.size === 0) rooms.delete(key(code))
}

// Tell every socket in the room "something changed, refetch your state".
export function broadcast(code: string): void {
  const set = rooms.get(key(code))
  if (!set) return
  for (const ws of set) {
    try {
      ws.send(POKE)
    } catch {
      // Best-effort: a dead socket is cleaned up on its own close event.
    }
  }
}
