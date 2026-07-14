import type { CardKind } from "@/types"

// A card's mechanical effect. Kept small and bounded so Crazy Dhanda cards can
// respect the PRD safety limits (section 15.2): no single event removes more
// than ~200 from one player, nothing permanently steals property, nothing
// removes a player. Movement effects resolve the destination but never chain
// into drawing another card.
export type CardEffect =
  | { kind: "cash"; amount: number } // +/- with the bank
  | { kind: "collectEach"; amount: number } // each other active player pays the drawer
  | { kind: "payEach"; amount: number } // the drawer pays each other active player
  | { kind: "moveTo"; index: number } // advance to a board index (collect start if passed)
  | { kind: "moveBy"; steps: number } // move relative (negative = backward, no start bonus)
  | { kind: "toStart" } // advance to Shubh Aarambh
  | { kind: "toJail" } // go to Government Investigation
  | { kind: "clearance" } // gain a retainable Clearance Card

export interface Card {
  id: string
  deck: CardKind
  title: string
  text: string
  effect: CardEffect
}

// Board indices referenced by movement cards (see BOARD in data.ts).
const DELHI = 5
const KOLKATA = 13
const BENGALURU = 20
const MUMBAI = 27

// --- Mauka: opportunities, funding, discounts, travel (PRD 14.1) ------------
const MAUKA: Card[] = [
  {
    id: "mauka-angel",
    deck: "mauka",
    title: "Angel Investor",
    text: "An investor backs your venture. Collect ₹200.",
    effect: { kind: "cash", amount: 200 },
  },
  {
    id: "mauka-grant",
    deck: "mauka",
    title: "Startup Grant",
    text: "Your pitch wins a grant. Collect ₹150.",
    effect: { kind: "cash", amount: 150 },
  },
  {
    id: "mauka-loanwaiver",
    deck: "mauka",
    title: "Loan Waiver",
    text: "A loan is written off. Collect ₹130.",
    effect: { kind: "cash", amount: 130 },
  },
  {
    id: "mauka-export",
    deck: "mauka",
    title: "Export Order",
    text: "A big export order lands. Collect ₹110.",
    effect: { kind: "cash", amount: 110 },
  },
  {
    id: "mauka-dividend",
    deck: "mauka",
    title: "Dividend Payout",
    text: "Your investments pay off. Collect ₹100.",
    effect: { kind: "cash", amount: 100 },
  },
  {
    id: "mauka-consult",
    deck: "mauka",
    title: "Consulting Fee",
    text: "You advise a rival firm. Collect ₹90.",
    effect: { kind: "cash", amount: 90 },
  },
  {
    id: "mauka-mentor",
    deck: "mauka",
    title: "Mentor Bonus",
    text: "A mentor rewards your progress. Collect ₹80.",
    effect: { kind: "cash", amount: 80 },
  },
  {
    id: "mauka-refund",
    deck: "mauka",
    title: "GST Refund",
    text: "The refund finally arrives. Collect ₹75.",
    effect: { kind: "cash", amount: 75 },
  },
  {
    id: "mauka-cashback",
    deck: "mauka",
    title: "UPI Cashback",
    text: "Cashback on business spends. Collect ₹40.",
    effect: { kind: "cash", amount: 40 },
  },
  {
    id: "mauka-festival",
    deck: "mauka",
    title: "Festival Bonus",
    text: "Festival sales boom. Collect ₹20 from every other player.",
    effect: { kind: "collectEach", amount: 20 },
  },
  {
    id: "mauka-clearance",
    deck: "mauka",
    title: "Clearance Card",
    text: "Keep this. Use it to leave Government Investigation for free.",
    effect: { kind: "clearance" },
  },
  {
    id: "mauka-fasttrack",
    deck: "mauka",
    title: "Fast-track Approval",
    text: "Skip the queue. Advance to Shubh Aarambh.",
    effect: { kind: "toStart" },
  },
  {
    id: "mauka-flight",
    deck: "mauka",
    title: "Free Flight",
    text: "Fly out on business. Advance to Delhi Airport.",
    effect: { kind: "moveTo", index: DELHI },
  },
  {
    id: "mauka-disinvest",
    deck: "mauka",
    title: "Lucrative Exit",
    text: "You sell a stake at a premium. Collect ₹160.",
    effect: { kind: "cash", amount: 160 },
  },
  {
    id: "mauka-award",
    deck: "mauka",
    title: "Business Award",
    text: "Recognition brings prize money. Collect ₹60.",
    effect: { kind: "cash", amount: 60 },
  },
]

// --- Niti: government policy, taxes, grants, regulation (PRD 14.2) ----------
const NITI: Card[] = [
  {
    id: "niti-disinvest",
    deck: "niti",
    title: "Disinvestment Windfall",
    text: "A policy windfall lands. Collect ₹160.",
    effect: { kind: "cash", amount: 160 },
  },
  {
    id: "niti-msme",
    deck: "niti",
    title: "MSME Grant",
    text: "Small-business grant approved. Collect ₹150.",
    effect: { kind: "cash", amount: 150 },
  },
  {
    id: "niti-startupindia",
    deck: "niti",
    title: "Startup India Scheme",
    text: "You qualify for the scheme. Collect ₹130.",
    effect: { kind: "cash", amount: 130 },
  },
  {
    id: "niti-psu",
    deck: "niti",
    title: "PSU Dividend",
    text: "A public holding pays out. Collect ₹110.",
    effect: { kind: "cash", amount: 110 },
  },
  {
    id: "niti-subsidy",
    deck: "niti",
    title: "Government Subsidy",
    text: "Subsidy credited. Collect ₹100.",
    effect: { kind: "cash", amount: 100 },
  },
  {
    id: "niti-rebate",
    deck: "niti",
    title: "Green Energy Rebate",
    text: "Go green, get paid. Collect ₹70.",
    effect: { kind: "cash", amount: 70 },
  },
  {
    id: "niti-cess",
    deck: "niti",
    title: "Education Cess",
    text: "A cess is levied. Pay ₹30.",
    effect: { kind: "cash", amount: -30 },
  },
  {
    id: "niti-toll",
    deck: "niti",
    title: "Highway Toll",
    text: "Toll charges add up. Pay ₹40.",
    effect: { kind: "cash", amount: -40 },
  },
  {
    id: "niti-license",
    deck: "niti",
    title: "License Renewal",
    text: "Renew your trade license. Pay ₹50.",
    effect: { kind: "cash", amount: -50 },
  },
  {
    id: "niti-infra",
    deck: "niti",
    title: "Infrastructure Cess",
    text: "Infra cess deducted. Pay ₹60.",
    effect: { kind: "cash", amount: -60 },
  },
  {
    id: "niti-gst",
    deck: "niti",
    title: "GST Hike",
    text: "Rates go up this quarter. Pay ₹80.",
    effect: { kind: "cash", amount: -80 },
  },
  {
    id: "niti-fine",
    deck: "niti",
    title: "Regulatory Fine",
    text: "A compliance slip costs you. Pay ₹90.",
    effect: { kind: "cash", amount: -90 },
  },
  {
    id: "niti-incometax",
    deck: "niti",
    title: "Income Tax Assessment",
    text: "The assessment lands. Pay ₹100.",
    effect: { kind: "cash", amount: -100 },
  },
  {
    id: "niti-audit",
    deck: "niti",
    title: "Tax Audit",
    text: "The audit finds dues. Pay ₹120.",
    effect: { kind: "cash", amount: -120 },
  },
  {
    id: "niti-relief",
    deck: "niti",
    title: "Relief Package",
    text: "A relief package is announced. Collect ₹90.",
    effect: { kind: "cash", amount: 90 },
  },
]

// --- Crazy Dhanda: humorous, temporary, capped chaos (PRD 15) --------------
const CRAZY: Card[] = [
  {
    id: "crazy-unicorn",
    deck: "crazy",
    title: "Startup Unicorn",
    text: "Your startup 10x-es. Collect ₹200.",
    effect: { kind: "cash", amount: 200 },
  },
  {
    id: "crazy-influencer",
    deck: "crazy",
    title: "Influencer Promotion",
    text: "A reel goes viral. Collect ₹150.",
    effect: { kind: "cash", amount: 150 },
  },
  {
    id: "crazy-emergencyloan",
    deck: "crazy",
    title: "Emergency Loan",
    text: "A friend spots you cash. Collect ₹100.",
    effect: { kind: "cash", amount: 100 },
  },
  {
    id: "crazy-mysterybox",
    deck: "crazy",
    title: "Mystery Box",
    text: "You open a mystery box. Collect ₹90.",
    effect: { kind: "cash", amount: 90 },
  },
  {
    id: "crazy-samosa",
    deck: "crazy",
    title: "Free Samosas",
    text: "The team is happy and productive. Collect ₹25.",
    effect: { kind: "cash", amount: 25 },
  },
  {
    id: "crazy-chai",
    deck: "crazy",
    title: "Chai Break",
    text: "You run the chai stall today. Collect ₹20 from every other player.",
    effect: { kind: "collectEach", amount: 20 },
  },
  {
    id: "crazy-sabka",
    deck: "crazy",
    title: "Sabka Dhanda",
    text: "Everyone chips in. Collect ₹30 from every other player.",
    effect: { kind: "collectEach", amount: 30 },
  },
  {
    id: "crazy-wedding",
    deck: "crazy",
    title: "Big Fat Indian Wedding",
    text: "You are invited to everyone's wedding. Pay ₹40 to each other player.",
    effect: { kind: "payEach", amount: 40 },
  },
  {
    id: "crazy-festival",
    deck: "crazy",
    title: "Festival Holiday",
    text: "A surprise holiday, but sales still trickle in. Collect ₹50.",
    effect: { kind: "cash", amount: 50 },
  },
  {
    id: "crazy-powercut",
    deck: "crazy",
    title: "Power Cut",
    text: "Production halts for a day. Pay ₹50.",
    effect: { kind: "cash", amount: -50 },
  },
  {
    id: "crazy-fakenews",
    deck: "crazy",
    title: "Fake News",
    text: "A rumour dents your brand. Pay ₹80.",
    effect: { kind: "cash", amount: -80 },
  },
  {
    id: "crazy-startupfail",
    deck: "crazy",
    title: "Startup Failure",
    text: "One bet does not pan out. Pay ₹120.",
    effect: { kind: "cash", amount: -120 },
  },
  {
    id: "crazy-autorickshaw",
    deck: "crazy",
    title: "Lucky Auto-Rickshaw",
    text: "You catch a lucky ride home. Advance to Shubh Aarambh.",
    effect: { kind: "toStart" },
  },
  {
    id: "crazy-metro",
    deck: "crazy",
    title: "Free Metro Ride",
    text: "Zip ahead 3 spaces.",
    effect: { kind: "moveBy", steps: 3 },
  },
  {
    id: "crazy-trafficjam",
    deck: "crazy",
    title: "Traffic Jam",
    text: "Stuck in traffic. Go back 3 spaces.",
    effect: { kind: "moveBy", steps: -3 },
  },
  {
    id: "crazy-flightcancel",
    deck: "crazy",
    title: "Flight Cancelled",
    text: "Your flight is cancelled. Go back 2 spaces.",
    effect: { kind: "moveBy", steps: -2 },
  },
  {
    id: "crazy-railwaydelay",
    deck: "crazy",
    title: "Railway Delay",
    text: "Rerouted by rail. Move to Kolkata Railways.",
    effect: { kind: "moveTo", index: KOLKATA },
  },
  {
    id: "crazy-portstrike",
    deck: "crazy",
    title: "Port Strike",
    text: "Cargo diverted to the coast. Move to Mumbai Seaport.",
    effect: { kind: "moveTo", index: MUMBAI },
  },
  {
    id: "crazy-guru",
    deck: "crazy",
    title: "Business Guru",
    text: "You seek advice at the grid. Move to Bengaluru Electricity Grid.",
    effect: { kind: "moveTo", index: BENGALURU },
  },
  {
    id: "crazy-guru-jail",
    deck: "crazy",
    title: "Tax Notice",
    text: "A surprise notice arrives. Go to Government Investigation.",
    effect: { kind: "toJail" },
  },
]

export const CARDS: Card[] = [...MAUKA, ...NITI, ...CRAZY]
export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]))
export const cardIdsByDeck = (deck: CardKind): string[] =>
  CARDS.filter((c) => c.deck === deck).map((c) => c.id)

export const DECK_LABEL: Record<CardKind, string> = {
  mauka: "Mauka",
  niti: "Niti",
  crazy: "Crazy Dhanda",
}
