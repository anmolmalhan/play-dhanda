"use client"

import {
  BOARD,
  type GameState,
  GROUP_BY_ID,
  INFRA_BY_ID,
  STATE_BY_ID,
  TOKEN_EMOJI,
  type TokenDesign,
} from "@packages/dhanda"
import type { CSSProperties } from "react"
import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"

// The 30 spaces run around the BORDER of the board, leaving the middle for the
// dice / turn / event. The loop lets a token travel all the way round and
// "revolve again". Grid perimeter is exactly 30 (2*cols + 2*rows - 4 = 30 =>
// cols + rows = 17): a wide 9x8 on desktop, a taller 7x10 on a phone.
function useGrid() {
  const [g, setG] = useState({ cols: 7, rows: 10 })
  useEffect(() => {
    const apply = () =>
      setG(window.innerWidth >= 860 ? { cols: 9, rows: 8 } : { cols: 7, rows: 10 })
    apply()
    window.addEventListener("resize", apply)
    return () => window.removeEventListener("resize", apply)
  }, [])
  return g
}

// Map board index (0..29) to a 1-indexed { row, col } on the border ring,
// clockwise from the top-left corner: across the top, down the right, back along
// the bottom, up the left.
function ringCoords(i: number, cols: number, rows: number): { row: number; col: number } {
  const top = cols
  const right = rows - 1
  const bottom = cols - 1
  if (i < top) return { row: 1, col: i + 1 }
  i -= top
  if (i < right) return { row: i + 2, col: cols }
  i -= right
  if (i < bottom) return { row: rows, col: cols - 1 - i }
  i -= bottom
  return { row: rows - 1 - i, col: 1 }
}

// Which outer edge a border cell sits on (for the group-colour stripe).
function edgeOf(row: number, col: number, cols: number, rows: number) {
  if (row === 1) return "top"
  if (row === rows) return "bottom"
  if (col === 1) return "left"
  if (col === cols) return "right"
  return "top"
}

function stripeStyle(edge: string, color: string): CSSProperties {
  const base: CSSProperties = { position: "absolute", background: color }
  if (edge === "top") return { ...base, top: 0, left: 0, right: 0, height: 5 }
  if (edge === "bottom") return { ...base, bottom: 0, left: 0, right: 0, height: 5 }
  if (edge === "left") return { ...base, top: 0, bottom: 0, left: 0, width: 5 }
  return { ...base, top: 0, bottom: 0, right: 0, width: 5 }
}

const cornerIcon: Record<string, string> = {
  start: "🏁",
  mela: "🎡",
  jail: "🚨",
  crash: "📉",
  summit: "🏛️",
}
const cardIcon: Record<string, string> = { mauka: "🎁", niti: "📜", crazy: "🌀" }
const deckColor: Record<string, string> = { mauka: "#10b981", niti: "#3b82f6", crazy: "#8b5cf6" }
const infraIcon: Record<string, string> = {
  airport: "✈️",
  railway: "🚉",
  electricity: "⚡",
  seaport: "🚢",
}
const infraLabel: Record<string, string> = {
  delhi: "Delhi",
  kolkata: "Kolkata",
  bengaluru: "Bengaluru",
  mumbai: "Mumbai",
}

export function GameBoard({
  state,
  onSelect,
}: {
  state: GameState
  onSelect: (propertyId: string) => void
}) {
  const cur = state.players[state.currentSlot]
  const { cols, rows } = useGrid()

  return (
    <div className="h-full min-h-0 w-full">
      <div
        className="grid h-full w-full gap-1 rounded-2xl p-1.5 shadow-inner"
        style={{
          background: "#b7c3d0",
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
      >
        {/* Center: logo, dice, whose turn, and the drawn card as a speech bubble */}
        <div
          className="flex flex-col items-center justify-center gap-3 p-3 text-center"
          style={{ gridColumn: `2 / ${cols}`, gridRow: `2 / ${rows}`, color: "#1e293b" }}
        >
          {state.lastCard && (
            <div
              className="relative max-w-[18rem] rounded-2xl bg-white px-4 py-3 text-left shadow-lg"
              style={{ borderTop: `4px solid ${deckColor[state.lastCard.deck]}` }}
            >
              <span className="flex items-center gap-1.5 text-sm font-black text-slate-800">
                <span>{cardIcon[state.lastCard.deck]}</span>
                {state.lastCard.title}
              </span>
              <span className="line-clamp-3 text-xs text-slate-500">{state.lastCard.text}</span>
              <span className="absolute -bottom-2 left-8 size-4 rotate-45 bg-white" />
            </div>
          )}
          <span className="text-3xl font-black tracking-tight text-orange-500 drop-shadow-sm">
            Dhanda
          </span>
          <div className="flex items-center gap-2">
            {state.dice ? (
              <>
                <Die value={state.dice[0]} />
                <Die value={state.dice[1]} />
              </>
            ) : (
              <span className="rounded-full bg-white/70 px-3 py-1 text-sm font-semibold text-slate-600">
                🎲 Roll to move
              </span>
            )}
          </div>
          <span
            className="rounded-full px-3 py-1 text-sm font-black text-white shadow-sm"
            style={{ background: cur?.color }}
          >
            {state.winnerSlot !== null ? "Game over" : `${cur?.name}'s turn`}
          </span>
          {state.mode === "timed" && state.endsAt !== null && state.winnerSlot === null && (
            <Countdown endsAt={state.endsAt} />
          )}
          {state.mode === "target" && (
            <span className="text-xs font-semibold text-slate-600">🎯 group + hub + ₹3,500</span>
          )}
        </div>

        {BOARD.map((space) => {
          const { row, col } = ringCoords(space.index, cols, rows)
          const tokens = state.players.filter((p) => !p.bankrupt && p.position === space.index)
          const isProperty = space.type === "state" || space.type === "infra"
          const owned = space.propertyId ? state.properties[space.propertyId] : undefined
          const ownerColor = owned !== undefined ? state.players[owned.ownerSlot]?.color : undefined
          const groupColor =
            space.type === "state" && space.propertyId
              ? GROUP_BY_ID[STATE_BY_ID[space.propertyId].region].color
              : space.type === "infra"
                ? "#475569"
                : undefined
          const price =
            space.type === "state"
              ? STATE_BY_ID[space.propertyId!].price
              : space.type === "infra"
                ? INFRA_BY_ID[space.propertyId!].price
                : space.type === "tax"
                  ? space.tax
                  : undefined
          const edge = edgeOf(row, col, cols, rows)

          return (
            <button
              key={space.index}
              type="button"
              disabled={!isProperty}
              onClick={() => space.propertyId && onSelect(space.propertyId)}
              style={{
                gridRow: row,
                gridColumn: col,
                background: isProperty ? "#ffffff" : "#eef2f7",
                border: owned ? `2px solid ${ownerColor}` : "1px solid #cbd5e1",
              }}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-lg p-1 text-center shadow-sm transition",
                isProperty ? "cursor-pointer hover:brightness-95" : "cursor-default",
              )}
              title={space.name}
            >
              {groupColor && <span style={stripeStyle(edge, groupColor)} />}

              {space.type === "infra" && (
                <span className="text-base leading-none">
                  {infraIcon[INFRA_BY_ID[space.propertyId!].icon]}
                </span>
              )}
              {(space.type === "corner" || space.type === "card" || space.type === "tax") && (
                <span className="text-xl leading-none">
                  {space.type === "corner" && cornerIcon[space.corner!]}
                  {space.type === "card" && cardIcon[space.card!]}
                  {space.type === "tax" && "💸"}
                </span>
              )}

              {price !== undefined && (
                <span
                  className="rounded-full px-1.5 py-px text-[10px] font-black text-white shadow-sm min-[860px]:text-xs"
                  style={{ background: groupColor ?? "#64748b" }}
                >
                  ₹{price}
                </span>
              )}

              <span
                className="line-clamp-2 w-full px-0.5 text-center text-[8px] leading-[1.1] font-bold break-words uppercase min-[860px]:text-[10px]"
                style={{ color: "#334155" }}
              >
                {space.type === "infra" ? infraLabel[space.propertyId!] : space.name}
              </span>

              {owned && (
                <span className="absolute bottom-0.5 left-0.5 flex items-center gap-0.5">
                  {space.type === "state" && owned.level > 0 && (
                    <span className="rounded bg-slate-800 px-1 text-[8px] font-bold text-white">
                      L{owned.level}
                    </span>
                  )}
                  {owned.mortgaged && <span className="text-[9px]">🚫</span>}
                </span>
              )}

              {tokens.length > 0 && (
                <span className="absolute top-0.5 right-0.5 flex flex-wrap justify-end gap-0.5">
                  {tokens.map((p) => (
                    <span
                      key={p.slot}
                      className="flex size-4 items-center justify-center rounded-full text-[10px] ring-2 ring-white"
                      style={{ backgroundColor: p.color }}
                      title={p.name}
                    >
                      {TOKEN_EMOJI[p.tokenDesign as TokenDesign]}
                    </span>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = Math.max(0, endsAt - now)
  const m = Math.floor(ms / 60000)
  const sec = Math.floor((ms % 60000) / 1000)
  return (
    <span
      className={cn(
        "rounded-full bg-white/70 px-3 py-1 text-sm font-bold tabular-nums",
        ms < 60000 ? "text-red-600" : "text-slate-700",
      )}
    >
      ⏱ {m}:{String(sec).padStart(2, "0")}
    </span>
  )
}

function Die({ value }: { value: number }) {
  return (
    <span className="flex size-9 items-center justify-center rounded-lg bg-white text-xl font-black text-slate-800 shadow-md">
      {value}
    </span>
  )
}
