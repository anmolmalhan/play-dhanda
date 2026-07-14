import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core"

// A Dhanda game room. The authoritative game state lives in `state` as JSON
// (the GameState shape from @packages/dhanda); it is null until the host starts.
export const dhandaRooms = pgTable("dhanda_rooms", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  roomCode: text("room_code").notNull().unique(),
  status: text("status", { enum: ["waiting", "active", "finished"] })
    .notNull()
    .default("waiting"),
  mode: text("mode").notNull().default("classic"),
  hostToken: text("host_token").notNull(),
  state: jsonb("state"),
  winnerSlot: integer("winner_slot"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// A seat in a room. `playerToken` is the player's secret identity (kept in the
// browser), never shown to other players.
export const dhandaPlayers = pgTable("dhanda_players", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  roomId: text("room_id").notNull(),
  playerSlot: integer("player_slot").notNull(),
  name: text("name").notNull(),
  playerToken: text("player_token").notNull(),
  tokenDesign: text("token_design").notNull(),
  color: text("color").notNull(),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
})
