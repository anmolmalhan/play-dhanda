import { sValidator } from "@hono/standard-validator"
import { db, dhandaPlayers, dhandaRooms } from "@packages/db"
import {
  acceptTrade,
  airportTravel,
  applyRoll,
  bid,
  build,
  buy,
  createGame,
  decline,
  endTurn,
  finishByNetWorth,
  type GameState,
  keepRoll,
  MAX_PLAYERS,
  passBid,
  proposeTrade,
  railTravel,
  rejectTrade,
  reroll,
  mortgage,
  payJailFine,
  PLAYER_COLORS,
  sell,
  TOKEN_DESIGNS,
  unmortgage,
  useClearance,
} from "@packages/dhanda"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import { broadcast } from "@/lib/dhanda-rt"
import { ApiError, validationErrorResponses } from "@/lib/error"

// One shared "data envelope" OpenAPI response; the exact shape is validated by
// TypeScript at the call sites, not here.
const dataResponse = {
  200: {
    description: "OK",
    content: { "application/json": { schema: resolver(z.object({ data: z.unknown() })) } },
  },
}

const doc = (description: string) =>
  describeRoute({ tags: ["Dhanda"], description, responses: { ...dataResponse } })

const docV = (description: string) =>
  describeRoute({
    tags: ["Dhanda"],
    description,
    responses: { ...dataResponse, ...validationErrorResponses },
  })

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
function makeRoomCode(len = 4): string {
  let code = ""
  for (let i = 0; i < len; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return code
}

const seatSchema = z.object({
  name: z.string().trim().min(1).max(20).meta({ example: "Neeraj" }),
  tokenDesign: z.enum(TOKEN_DESIGNS).meta({ example: "auto-rickshaw" }),
})

const tradeBundleSchema = z.object({
  cash: z.number().int().min(0),
  properties: z.array(z.string()).max(28),
  clearances: z.number().int().min(0),
})

const actionSchema = z.object({
  token: z.string().min(1),
  action: z.object({
    type: z.enum([
      "roll",
      "keepRoll",
      "reroll",
      "buy",
      "decline",
      "bid",
      "passBid",
      "proposeTrade",
      "acceptTrade",
      "rejectTrade",
      "build",
      "sell",
      "mortgage",
      "unmortgage",
      "payJailFine",
      "useClearance",
      "airportTravel",
      "railTravel",
      "endTurn",
    ]),
    propertyId: z.string().optional(),
    amount: z.number().int().positive().optional(),
    trade: z
      .object({
        toSlot: z.number().int().min(0),
        give: tradeBundleSchema,
        want: tradeBundleSchema,
      })
      .optional(),
  }),
})

// ---- helpers --------------------------------------------------------------

async function loadRoomOrThrow(code: string) {
  const [room] = await db
    .select()
    .from(dhandaRooms)
    .where(eq(dhandaRooms.roomCode, code.toUpperCase()))
    .limit(1)
  if (!room) throw new ApiError(404, "NOT_FOUND", "That room code doesn't exist")
  return room
}

async function loadPlayers(roomId: string) {
  return db
    .select()
    .from(dhandaPlayers)
    .where(eq(dhandaPlayers.roomId, roomId))
    .orderBy(dhandaPlayers.playerSlot)
}

type Players = Awaited<ReturnType<typeof loadPlayers>>

function requirePlayer(players: Players, token: string) {
  const me = players.find((p) => p.playerToken === token)
  if (!me) throw new ApiError(403, "FORBIDDEN", "You are not a player in this room")
  return me
}

// Never leak other players' secret tokens to the client.
const publicPlayers = (players: Players) =>
  players.map((p) => ({
    slot: p.playerSlot,
    name: p.name,
    color: p.color,
    tokenDesign: p.tokenDesign,
  }))

const roll6 = () => Math.floor(Math.random() * 6) + 1

async function persist(roomId: string, code: string, state: GameState) {
  await db
    .update(dhandaRooms)
    .set({
      state,
      winnerSlot: state.winnerSlot,
      status: state.winnerSlot !== null ? "finished" : "active",
      updatedAt: new Date(),
    })
    .where(eq(dhandaRooms.id, roomId))
  broadcast(code)
}

// ---- router ---------------------------------------------------------------

export const dhandaRouter = new Hono()
  // Create a room. The creator becomes the host (seat 0).
  .post(
    "/rooms",
    docV("Create a Dhanda room"),
    sValidator("json", seatSchema, throwOnInvalid),
    async (c) => {
      const { name, tokenDesign } = c.req.valid("json")

      let code = makeRoomCode()
      for (let i = 0; i < 5; i++) {
        const [existing] = await db
          .select({ id: dhandaRooms.id })
          .from(dhandaRooms)
          .where(eq(dhandaRooms.roomCode, code))
          .limit(1)
        if (!existing) break
        code = makeRoomCode()
      }

      const hostToken = crypto.randomUUID()
      const [room] = await db
        .insert(dhandaRooms)
        .values({ roomCode: code, hostToken, status: "waiting" })
        .returning()
      await db.insert(dhandaPlayers).values({
        roomId: room.id,
        playerSlot: 0,
        name,
        playerToken: hostToken,
        tokenDesign,
        color: PLAYER_COLORS[0],
      })

      return c.json({ data: { roomCode: code, playerToken: hostToken, slot: 0 } })
    },
  )

  // Join a waiting room.
  .post(
    "/rooms/:code/join",
    docV("Join a Dhanda room"),
    sValidator("json", seatSchema, throwOnInvalid),
    async (c) => {
      const code = c.req.param("code")
      const { name, tokenDesign } = c.req.valid("json")
      const room = await loadRoomOrThrow(code)
      if (room.status !== "waiting")
        throw new ApiError(400, "BAD_REQUEST", "This game has already started")

      const players = await loadPlayers(room.id)
      if (players.length >= MAX_PLAYERS) throw new ApiError(400, "BAD_REQUEST", "This room is full")

      const slot = players.length
      const playerToken = crypto.randomUUID()
      await db.insert(dhandaPlayers).values({
        roomId: room.id,
        playerSlot: slot,
        name,
        playerToken,
        tokenDesign,
        color: PLAYER_COLORS[slot],
      })
      broadcast(code)

      return c.json({ data: { roomCode: room.roomCode, playerToken, slot } })
    },
  )

  // Host starts the game once at least two players have joined.
  .post(
    "/rooms/:code/start",
    docV("Start the game"),
    sValidator(
      "json",
      z.object({
        token: z.string(),
        mode: z.enum(["classic", "timed", "target"]).optional(),
        durationMinutes: z.number().int().positive().max(240).optional(),
      }),
      throwOnInvalid,
    ),
    async (c) => {
      const code = c.req.param("code")
      const { token, mode = "classic", durationMinutes = 60 } = c.req.valid("json")
      const room = await loadRoomOrThrow(code)
      if (token !== room.hostToken)
        throw new ApiError(403, "FORBIDDEN", "Only the host can start the game")
      if (room.status !== "waiting")
        throw new ApiError(400, "BAD_REQUEST", "The game already started")

      const players = await loadPlayers(room.id)
      if (players.length < 2)
        throw new ApiError(400, "BAD_REQUEST", "Need at least two players to start")

      const endsAt = mode === "timed" ? Date.now() + durationMinutes * 60_000 : null
      const state = createGame(
        players.map((p) => ({
          slot: p.playerSlot,
          name: p.name,
          color: p.color,
          tokenDesign: p.tokenDesign,
        })),
        { mode, endsAt },
      )
      await db
        .update(dhandaRooms)
        .set({ state, mode, status: "active", updatedAt: new Date() })
        .where(eq(dhandaRooms.id, room.id))
      broadcast(code)

      return c.json({ data: { ok: true } })
    },
  )

  // Full room + game snapshot for one player.
  .get(
    "/rooms/:code/state",
    doc("Get the current room and game state"),
    sValidator("query", z.object({ token: z.string().optional() })),
    async (c) => {
      const code = c.req.param("code")
      const { token } = c.req.valid("query")
      const room = await loadRoomOrThrow(code)
      const players = await loadPlayers(room.id)
      const me = token ? players.find((p) => p.playerToken === token) : undefined

      let state = (room.state as GameState | null) ?? null
      let status = room.status
      let winnerSlot = room.winnerSlot
      // Settle an idle timed game whose clock ran out, so it ends even if no one
      // is taking a turn. Clients poll /state, so this fires within a few seconds.
      if (
        state &&
        status === "active" &&
        state.mode === "timed" &&
        state.winnerSlot === null &&
        state.endsAt !== null &&
        Date.now() >= state.endsAt
      ) {
        state = finishByNetWorth(state)
        status = "finished"
        winnerSlot = state.winnerSlot
        await persist(room.id, code, state)
      }

      return c.json({
        data: {
          roomCode: room.roomCode,
          status,
          mode: room.mode,
          youAreSlot: me ? me.playerSlot : null,
          isHost: me ? me.playerToken === room.hostToken : false,
          players: publicPlayers(players),
          winnerSlot,
          state,
        },
      })
    },
  )

  // Apply a game action. The server is authoritative: it verifies the turn,
  // rolls dice server-side, runs the engine, persists and pokes.
  .post(
    "/rooms/:code/action",
    docV("Apply a game action"),
    sValidator("json", actionSchema, throwOnInvalid),
    async (c) => {
      const code = c.req.param("code")
      const { token, action } = c.req.valid("json")
      const room = await loadRoomOrThrow(code)
      if (room.status !== "active" || !room.state) {
        throw new ApiError(400, "BAD_REQUEST", "The game is not in progress")
      }
      const players = await loadPlayers(room.id)
      const me = requirePlayer(players, token)

      const gs = room.state as GameState
      if (gs.winnerSlot !== null) throw new ApiError(400, "BAD_REQUEST", "The game is over")

      const isBidAction = action.type === "bid" || action.type === "passBid"
      const isTradeResponse = action.type === "acceptTrade" || action.type === "rejectTrade"
      if (isBidAction) {
        // During an auction, only the player whose bid turn it is may act.
        if (!gs.auction) throw new ApiError(400, "BAD_REQUEST", "No auction in progress")
        if (gs.auction.turnSlot !== me.playerSlot)
          throw new ApiError(403, "FORBIDDEN", "It is not your bid")
      } else if (isTradeResponse) {
        // Either party may reject/cancel; only the recipient may accept.
        if (!gs.trade) throw new ApiError(400, "BAD_REQUEST", "No trade to respond to")
        const canRespond =
          action.type === "acceptTrade"
            ? gs.trade.toSlot === me.playerSlot
            : gs.trade.toSlot === me.playerSlot || gs.trade.fromSlot === me.playerSlot
        if (!canRespond) throw new ApiError(403, "FORBIDDEN", "This trade is not yours to answer")
      } else {
        // Normal actions are blocked while an auction or trade is pending.
        if (gs.auction) throw new ApiError(400, "BAD_REQUEST", "An auction is in progress")
        if (gs.trade) throw new ApiError(400, "BAD_REQUEST", "Resolve the pending trade first")
        if (gs.currentSlot !== me.playerSlot)
          throw new ApiError(403, "FORBIDDEN", "It is not your turn")
      }

      let next: GameState
      switch (action.type) {
        case "roll":
          next = applyRoll(gs, roll6(), roll6())
          break
        case "keepRoll":
          next = keepRoll(gs)
          break
        case "reroll":
          next = reroll(gs, roll6(), roll6())
          break
        case "buy":
          next = buy(gs)
          break
        case "decline":
          next = decline(gs)
          break
        case "bid":
          if (typeof action.amount !== "number")
            throw new ApiError(400, "BAD_REQUEST", "Missing bid amount")
          next = bid(gs, action.amount)
          break
        case "passBid":
          next = passBid(gs)
          break
        case "proposeTrade":
          if (!action.trade) throw new ApiError(400, "BAD_REQUEST", "Missing trade offer")
          next = proposeTrade(gs, action.trade.toSlot, action.trade.give, action.trade.want)
          if (!next.trade)
            throw new ApiError(400, "BAD_REQUEST", "That trade offer is not valid right now")
          break
        case "acceptTrade":
          next = acceptTrade(gs)
          break
        case "rejectTrade":
          next = rejectTrade(gs)
          break
        case "build":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = build(gs, action.propertyId)
          break
        case "sell":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = sell(gs, action.propertyId)
          break
        case "mortgage":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = mortgage(gs, action.propertyId)
          break
        case "unmortgage":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = unmortgage(gs, action.propertyId)
          break
        case "payJailFine":
          next = payJailFine(gs)
          break
        case "useClearance":
          next = useClearance(gs)
          break
        case "airportTravel":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = airportTravel(gs, action.propertyId)
          break
        case "railTravel":
          if (!action.propertyId) throw new ApiError(400, "BAD_REQUEST", "Missing propertyId")
          next = railTravel(gs, action.propertyId)
          break
        case "endTurn":
          next = endTurn(gs)
          break
        default:
          throw new ApiError(400, "BAD_REQUEST", "Unknown action")
      }

      // Timed mode: if the clock ran out, settle by net worth.
      if (
        next.mode === "timed" &&
        next.winnerSlot === null &&
        next.endsAt !== null &&
        Date.now() >= next.endsAt
      ) {
        next = finishByNetWorth(next)
      }

      await persist(room.id, code, next)
      return c.json({ data: { state: next, youAreSlot: me.playerSlot } })
    },
  )

// Shared validator failure handler -> uniform 400 envelope.
function throwOnInvalid(result: { success: boolean; error?: unknown }): void {
  if (!result.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid request", { issues: result.error })
  }
}
