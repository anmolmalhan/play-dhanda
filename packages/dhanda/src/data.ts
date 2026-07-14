import type { BoardSpace, GroupData, InfraData, Region, StateData } from "@/types"

// A trimmed 32-space board: 18 states across 6 regional groups of 3, the 4 metro
// hubs, 4 corners, 2 taxes and 4 event-card spaces. Fewer, bigger blocks read
// far better on mobile than the original 48. Prices/facts follow PRD section 10.

const s = (
  id: string,
  name: string,
  region: Region,
  price: number,
  baseCharge: number,
  upgradeCost: number,
  capital: string,
  industry: string,
  famous: string,
): StateData => ({
  id,
  name,
  region,
  price,
  baseCharge,
  upgradeCost,
  mortgage: Math.round(price / 2),
  capital,
  industry,
  famous,
})

export const STATES: StateData[] = [
  // Northeast Frontier
  s("mizoram", "Mizoram", "northeast", 60, 4, 50, "Aizawl", "Bamboo & handloom", "Bamboo crafts"),
  s("nagaland", "Nagaland", "northeast", 70, 5, 50, "Kohima", "Handicrafts", "Hornbill Festival"),
  s(
    "arunachal",
    "Arunachal Pradesh",
    "northeast",
    90,
    7,
    50,
    "Itanagar",
    "Hydropower & forestry",
    "Tawang Monastery",
  ),
  // Eastern Growth
  s(
    "meghalaya",
    "Meghalaya",
    "eastern",
    110,
    9,
    60,
    "Shillong",
    "Coal & tourism",
    "Living root bridges",
  ),
  s("sikkim", "Sikkim", "eastern", 120, 10, 60, "Gangtok", "Organic farming", "Cardamom"),
  s("assam", "Assam", "eastern", 130, 11, 60, "Dispur", "Tea & oil", "Assam tea"),
  // Northern Enterprise
  s(
    "himachal",
    "Himachal Pradesh",
    "northern",
    180,
    16,
    80,
    "Shimla",
    "Apples & tourism",
    "Apple orchards",
  ),
  s("punjab", "Punjab", "northern", 200, 20, 80, "Chandigarh", "Agriculture", "Wheat & textiles"),
  s(
    "haryana",
    "Haryana",
    "northern",
    210,
    22,
    80,
    "Chandigarh",
    "Automobiles",
    "Auto manufacturing",
  ),
  // Central Market
  s(
    "mp",
    "Madhya Pradesh",
    "central",
    220,
    24,
    100,
    "Bhopal",
    "Soybean & minerals",
    "Khajuraho temples",
  ),
  s(
    "rajasthan",
    "Rajasthan",
    "central",
    310,
    36,
    120,
    "Jaipur",
    "Tourism & textiles",
    "Forts & palaces",
  ),
  s("goa", "Goa", "central", 330, 40, 140, "Panaji", "Tourism", "Beaches"),
  // Southern Innovation
  s("telangana", "Telangana", "southern", 240, 28, 100, "Hyderabad", "IT & pharma", "HITEC City"),
  s(
    "kerala",
    "Kerala",
    "southern",
    250,
    30,
    100,
    "Thiruvananthapuram",
    "Spices & tourism",
    "Backwaters",
  ),
  s(
    "tamilnadu",
    "Tamil Nadu",
    "southern",
    350,
    44,
    140,
    "Chennai",
    "Automobiles & IT",
    "Textiles & autos",
  ),
  // National Industrial Leaders
  s(
    "westbengal",
    "West Bengal",
    "national",
    290,
    34,
    120,
    "Kolkata",
    "Jute & tea",
    "Darjeeling tea",
  ),
  s(
    "gujarat",
    "Gujarat",
    "national",
    390,
    52,
    160,
    "Gandhinagar",
    "Petrochemicals & textiles",
    "Diamond polishing",
  ),
  s(
    "maharashtra",
    "Maharashtra",
    "national",
    420,
    58,
    180,
    "Mumbai",
    "Finance & film",
    "Bollywood & finance",
  ),
]

export const STATE_BY_ID: Record<string, StateData> = Object.fromEntries(
  STATES.map((x) => [x.id, x]),
)

// Player token designs (PRD section 28) and per-seat colours.
export const TOKEN_DESIGNS = [
  "auto-rickshaw",
  "scooter",
  "truck",
  "chai",
  "briefcase",
  "smartphone",
] as const
export type TokenDesign = (typeof TOKEN_DESIGNS)[number]

export const TOKEN_EMOJI: Record<TokenDesign, string> = {
  "auto-rickshaw": "🛺",
  scooter: "🛵",
  truck: "🚚",
  chai: "🍵",
  briefcase: "💼",
  smartphone: "📱",
}

export const PLAYER_COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7", "#f97316"]

export const MAX_PLAYERS = 6

export const START_CASH = 1500
export const PASS_START_BONUS = 200
export const LAND_START_BONUS = 50
export const JAIL_INDEX = 16
export const JAIL_FINE = 50
export const SUMMIT_BONUS = 100
export const MELA_BONUS = 50

export const INFRA: InfraData[] = [
  { id: "delhi", name: "Delhi Airport", price: 250, icon: "airport" },
  { id: "kolkata", name: "Kolkata Railways", price: 250, icon: "railway" },
  { id: "bengaluru", name: "Bengaluru Electricity Grid", price: 250, icon: "electricity" },
  { id: "mumbai", name: "Mumbai Seaport", price: 250, icon: "seaport" },
]

export const INFRA_BY_ID: Record<string, InfraData> = Object.fromEntries(
  INFRA.map((x) => [x.id, x]),
)

export const GROUPS: GroupData[] = [
  {
    id: "northeast",
    name: "Northeast Frontier",
    color: "#8b5cf6",
    states: ["mizoram", "nagaland", "arunachal"],
  },
  {
    id: "eastern",
    name: "Eastern Growth",
    color: "#06b6d4",
    states: ["meghalaya", "sikkim", "assam"],
  },
  {
    id: "northern",
    name: "Northern Enterprise",
    color: "#f59e0b",
    states: ["himachal", "punjab", "haryana"],
  },
  { id: "central", name: "Central Market", color: "#ef4444", states: ["mp", "rajasthan", "goa"] },
  {
    id: "southern",
    name: "Southern Innovation",
    color: "#10b981",
    states: ["telangana", "kerala", "tamilnadu"],
  },
  {
    id: "national",
    name: "National Industrial Leaders",
    color: "#ec4899",
    states: ["westbengal", "gujarat", "maharashtra"],
  },
]

export const GROUP_BY_ID: Record<Region, GroupData> = Object.fromEntries(
  GROUPS.map((g) => [g.id, g]),
) as Record<Region, GroupData>

export const groupColor = (id: string): string =>
  STATE_BY_ID[id]?.region ? GROUP_BY_ID[STATE_BY_ID[id].region].color : "#94a3b8"

const state = (index: number, propertyId: string): BoardSpace => ({
  index,
  name: STATE_BY_ID[propertyId].name,
  type: "state",
  propertyId,
})
const infra = (index: number, propertyId: string): BoardSpace => ({
  index,
  name: INFRA_BY_ID[propertyId].name,
  type: "infra",
  propertyId,
})

// The 30 spaces in loop order, ascending in value. 30 = 5x6 on a phone / 6x5 on
// desktop, which keeps the cells comfortably square.
export const BOARD: BoardSpace[] = [
  { index: 0, name: "Shubh Aarambh", type: "corner", corner: "start" },
  state(1, "mizoram"),
  { index: 2, name: "Mauka", type: "card", card: "mauka" },
  state(3, "nagaland"),
  state(4, "arunachal"),
  infra(5, "delhi"),
  state(6, "meghalaya"),
  { index: 7, name: "Crazy Dhanda", type: "card", card: "crazy" },
  state(8, "sikkim"),
  state(9, "assam"),
  state(10, "himachal"),
  { index: 11, name: "Business Tax", type: "tax", tax: 150 },
  state(12, "punjab"),
  infra(13, "kolkata"),
  state(14, "haryana"),
  { index: 15, name: "Niti", type: "card", card: "niti" },
  { index: 16, name: "Government Investigation", type: "corner", corner: "jail" },
  state(17, "mp"),
  state(18, "rajasthan"),
  state(19, "goa"),
  infra(20, "bengaluru"),
  state(21, "telangana"),
  state(22, "kerala"),
  { index: 23, name: "Market Crash", type: "corner", corner: "crash" },
  state(24, "tamilnadu"),
  { index: 25, name: "Luxury Tax", type: "tax", tax: 100 },
  state(26, "westbengal"),
  infra(27, "mumbai"),
  state(28, "gujarat"),
  state(29, "maharashtra"),
]
