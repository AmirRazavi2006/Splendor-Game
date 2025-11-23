import React, { useMemo, useState } from 'react'

export type GemColor = 'white' | 'blue' | 'green' | 'red' | 'black' | 'gold'
export const gemOrder: GemColor[] = ['white', 'blue', 'green', 'red', 'black', 'gold']
export type Cost = Partial<Record<GemColor, number>>

export type BotDifficulty = 'easy' | 'normal' | 'hard'

export interface Card {
  id: string
  tier: 1 | 2 | 3
  points: number
  bonus: GemColor
  cost: Cost
}

export interface Noble {
  id: string
  name: string
  points: number
  requirement: Cost
}

export interface Player {
  id: number
  name: string
  tokens: Cost
  bonuses: Cost
  reserved: Card[]
  nobles: Noble[]
  points: number
  isBot?: boolean
  difficulty?: BotDifficulty
}

interface CardRow {
  deck: Card[]
  board: Card[]
}

interface GameState {
  players: Player[]
  currentPlayerIndex: number
  bank: Cost
  cards: {
    tier1: CardRow
    tier2: CardRow
    tier3: CardRow
  }
  nobles: Noble[]
  log: string[]
  winnerId: number | null
  gameId: string | null
}

type TakeMode = 'idle' | 'selectTokens'

const MAX_TOKENS_PER_PLAYER = 10
const TARGET_POINTS = 15

// ---- Helpers ----

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

function addCost(a: Cost, b: Cost): Cost {
  const out: Cost = { ...a }
  for (const c of gemOrder) {
    const av = out[c] ?? 0
    const bv = b[c] ?? 0
    if (av || bv) out[c] = av + bv
  }
  return out
}

function subtractCost(a: Cost, b: Cost): Cost {
  const out: Cost = { ...a }
  for (const c of gemOrder) {
    const av = out[c] ?? 0
    const bv = b[c] ?? 0
    if (bv) out[c] = av - bv
  }
  return out
}

function totalTokens(tokens: Cost): number {
  return gemOrder.reduce((sum, c) => sum + (tokens[c] ?? 0), 0)
}

function canAfford(card: Card, player: Player): { ok: boolean; goldNeeded: number } {
  let goldNeeded = 0
  for (const color of gemOrder) {
    if (color === 'gold') continue
    const cost = card.cost[color] ?? 0
    if (!cost) continue
    const discount = player.bonuses[color] ?? 0
    const tokens = player.tokens[color] ?? 0
    const remaining = Math.max(0, cost - discount)
    if (tokens >= remaining) continue
    const missing = remaining - tokens
    goldNeeded += missing
  }
  const availableGold = player.tokens.gold ?? 0
  return { ok: goldNeeded <= availableGold, goldNeeded }
}

function applyPayment(card: Card, player: Player): Player {
  const next = deepClone(player)
  let goldToUse = 0
  for (const color of gemOrder) {
    if (color === 'gold') continue
    const cost = card.cost[color] ?? 0
    if (!cost) continue
    const discount = next.bonuses[color] ?? 0
    let remaining = Math.max(0, cost - discount)
    const have = next.tokens[color] ?? 0
    const spend = Math.min(have, remaining)
    remaining -= spend
    next.tokens[color] = have - spend
    if (remaining > 0) goldToUse += remaining
  }
  if (goldToUse > 0) {
    const haveGold = next.tokens.gold ?? 0
    next.tokens.gold = haveGold - goldToUse
  }
  return next
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

// ---- Data (custom deck, rules-accurate behaviour) ----

let idCounter = 1
function c(tier: 1 | 2 | 3, bonus: GemColor, points: number, cost: Cost): Card {
  return { id: `C${idCounter++}`, tier, bonus, points, cost }
}

const TIER1_CARDS: Card[] = [
  c(1, 'white', 0, { blue: 1, black: 1 }),
  c(1, 'white', 0, { green: 1, red: 1 }),
  c(1, 'white', 0, { blue: 1, green: 1, red: 1 }),
  c(1, 'white', 1, { blue: 2, green: 1, black: 1 }),

  c(1, 'blue', 0, { white: 1, green: 1 }),
  c(1, 'blue', 0, { white: 1, red: 1 }),
  c(1, 'blue', 0, { white: 1, green: 1, black: 1 }),
  c(1, 'blue', 1, { white: 2, green: 1, red: 1 }),

  c(1, 'green', 0, { white: 1, blue: 1 }),
  c(1, 'green', 0, { red: 1, black: 1 }),
  c(1, 'green', 0, { white: 1, blue: 1, red: 1 }),
  c(1, 'green', 1, { blue: 1, red: 2, black: 1 }),

  c(1, 'red', 0, { white: 1, black: 1 }),
  c(1, 'red', 0, { blue: 1, green: 1 }),
  c(1, 'red', 0, { white: 1, green: 1, black: 1 }),
  c(1, 'red', 1, { white: 1, green: 2, black: 1 }),

  c(1, 'black', 0, { white: 1, red: 1 }),
  c(1, 'black', 0, { blue: 1, green: 1 }),
  c(1, 'black', 0, { white: 1, blue: 1, green: 1 }),
  c(1, 'black', 1, { white: 1, blue: 1, red: 2 }),
]

const TIER2_CARDS: Card[] = [
  c(2, 'white', 1, { blue: 2, green: 2, black: 3 }),
  c(2, 'white', 2, { blue: 3, red: 3, black: 2 }),
  c(2, 'blue', 1, { white: 2, red: 2, black: 3 }),
  c(2, 'blue', 2, { white: 3, green: 3, black: 2 }),

  c(2, 'green', 1, { white: 2, blue: 2, red: 3 }),
  c(2, 'green', 2, { blue: 3, red: 2, black: 3 }),
  c(2, 'red', 1, { white: 3, blue: 2, black: 2 }),
  c(2, 'red', 2, { white: 2, green: 3, black: 3 }),

  c(2, 'black', 1, { white: 2, green: 2, red: 3 }),
  c(2, 'black', 2, { white: 3, blue: 2, green: 3 }),
]

const TIER3_CARDS: Card[] = [
  c(3, 'white', 4, { blue: 6, green: 3, red: 3 }),
  c(3, 'blue', 4, { white: 6, green: 3, black: 3 }),
  c(3, 'green', 4, { white: 3, blue: 6, red: 3 }),
  c(3, 'red', 4, { white: 3, blue: 3, black: 6 }),
  c(3, 'black', 4, { green: 6, red: 3, black: 3 }),

  c(3, 'white', 3, { blue: 5, green: 3, red: 3, black: 3 }),
  c(3, 'blue', 3, { white: 5, green: 3, red: 3, black: 3 }),
  c(3, 'green', 3, { white: 3, blue: 5, red: 3, black: 3 }),
  c(3, 'red', 3, { white: 3, blue: 3, green: 5, black: 3 }),
  c(3, 'black', 3, { white: 3, blue: 3, green: 3, red: 5 }),
]

const ALL_NOBLES: Noble[] = [
  { id: 'N1', name: 'Mary Stuart', points: 3, requirement: { green: 4, red: 4 } },
  { id: 'N2', name: 'Niccolò Machiavelli', points: 3, requirement: { white: 4, blue: 4 } },
  { id: 'N3', name: 'Isabella of Castile', points: 3, requirement: { black: 4, white: 4 } },
  { id: 'N4', name: 'Suleiman the Magnificent', points: 3, requirement: { green: 4, blue: 4 } },
  { id: 'N5', name: 'Henry VIII', points: 3, requirement: { black: 4, green: 4 } },
  { id: 'N6', name: 'Charles V', points: 3, requirement: { black: 3, red: 3, white: 3 } },
  { id: 'N7', name: 'Catherine de Medici', points: 3, requirement: { green: 3, red: 3, blue: 3 } },
  { id: 'N8', name: 'Anne of Brittany', points: 3, requirement: { green: 3, white: 3, blue: 3 } },
  { id: 'N9', name: 'Elisabeth of Austria', points: 3, requirement: { white: 3, black: 3, blue: 3 } },
  { id: 'N10', name: 'Francis I', points: 3, requirement: { green: 3, black: 3, red: 3 } },
]

function defaultBankForPlayers(playerCount: number): Cost {
  // Official Splendor token counts:
  // 1–2 players → 4 of each colour
  // 3 players  → 5 of each colour
  // 4 players  → 7 of each colour
  const base =
    playerCount >= 4 ? 7 :
    playerCount === 3 ? 5 :
    4
  return {
    white: base,
    blue: base,
    green: base,
    red: base,
    black: base,
    gold: 5,
  }
}

function initGame(playerCount: number = 2): GameState {
  const clamped = Math.min(4, Math.max(1, playerCount))
  const players: Player[] = []
  for (let i = 0; i < clamped; i++) {
    players.push({
      id: i,
      name: i === 0 ? 'AmirRazavi2006' : `Player ${i + 1}`,
      tokens: {},
      bonuses: {},
      reserved: [],
      nobles: [],
      points: 0,
    })
  }

  const nobleCount = Math.min(players.length + 1, 5)
  const nobles = shuffle(ALL_NOBLES).slice(0, nobleCount)

  const tier1Deck = shuffle(TIER1_CARDS)
  const tier2Deck = shuffle(TIER2_CARDS)
  const tier3Deck = shuffle(TIER3_CARDS)

  const makeRow = (deck: Card[]): CardRow => {
    const copy = [...deck]
    const board = copy.splice(0, Math.min(4, copy.length))
    return { deck: copy, board }
  }

  return {
    players,
    currentPlayerIndex: 0,
    bank: defaultBankForPlayers(clamped),
    cards: {
      tier1: makeRow(tier1Deck),
      tier2: makeRow(tier2Deck),
      tier3: makeRow(tier3Deck),
    },
    nobles,
    log: ['Game started. Player 1 begins.'],
    winnerId: null,
    gameId: null,
  }
}

// Helper that wraps initGame() and then applies human / bot configuration.
function buildGameFromSetup(totalPlayers: number, humanPlayers: number, difficulty: BotDifficulty): GameState {
  const clampedTotal = Math.min(4, Math.max(1, totalPlayers))
  const clampedHumans = Math.min(clampedTotal, Math.max(1, humanPlayers))

  let base = initGame(clampedTotal)

  base.players = base.players.map((p, idx) => {
    const isHuman = idx < clampedHumans
    if (isHuman) {
      return {
        ...p,
        isBot: false,
        difficulty: undefined,
      }
    } else {
      return {
        ...p,
        isBot: true,
        difficulty,
        name: `Bot ${idx + 1}`,
      }
    }
  })
  base.log = [`Game started. ${base.players[0].name} begins.`]
  return base
}

// ---- Backend helpers ----

async function saveGameToServer(state: GameState): Promise<string | null> {
  try {
    const payload = { ...state, log: state.log.slice(0, 20) }
    const targetId = state.gameId
    const url = targetId ? `/api/games/${targetId}` : '/api/games'
    const method = targetId ? 'PUT' : 'POST'
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) return state.gameId
    const data = await res.json()
    return data.id ?? state.gameId ?? targetId ?? null
  } catch {
    return state.gameId
  }
}

async function loadGameFromServer(id: string): Promise<GameState | null> {
  try {
    const res = await fetch(`/api/games/${id}`)
    if (!res.ok) return null
    const data = await res.json()
    return data as GameState
  } catch {
    return null
  }
}

// ---- React UI ----

export const App: React.FC = () => {
  // Setup: total players (1-4), number of humans, and bot difficulty
  const [playerCount, setPlayerCount] = useState<number>(2)
  const [humanPlayers, setHumanPlayers] = useState<number>(2)
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal')
  const [setupMode, setSetupMode] = useState<boolean>(true)

  const [game, setGame] = useState<GameState>(() => initGame(2))
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [takeMode, setTakeMode] = useState<TakeMode>('idle')
  const [takeSelection, setTakeSelection] = useState<Cost>({})
  const [isSaving, setIsSaving] = useState(false)
  const [roomCode, setRoomCode] = useState<string>('')

  const current = game.players[game.currentPlayerIndex]

  const selectedCard: Card | null = useMemo(() => {
    if (!selectedCardId) return null
    for (const tier of ['tier1', 'tier2', 'tier3'] as const) {
      const row = game.cards[tier]
      const found = row.board.find((c) => c.id === selectedCardId)
      if (found) return found
      for (const p of game.players) {
        const reserved = p.reserved.find((c) => c.id === selectedCardId)
        if (reserved) return reserved
      }
    }
    return null
  }, [selectedCardId, game])

  const canBuySelected = selectedCard ? canAfford(selectedCard, current).ok : false

  function appendLog(state: GameState, msg: string) {
    state.log = [msg, ...state.log].slice(0, 20)
  }

  function nextPlayerIndex(state: GameState): number {
    return (state.currentPlayerIndex + 1) % state.players.length
  }

  function refillFromDeck(row: CardRow): CardRow {
    if (row.board.length >= 4 || row.deck.length === 0) return row
    const board = [...row.board]
    const deck = [...row.deck]
    while (board.length < 4 && deck.length > 0) {
      board.push(deck.shift()!)
    }
    return { deck, board }
  }

  function handleSelectCard(card: Card) {
    setSelectedCardId((prev) => (prev === card.id ? null : card.id))
  }

  function resetTakeSelection() {
    setTakeSelection({})
    setTakeMode('idle')
  }

  // --- Take tokens ---

  function isValidTakeSelection(selection: Cost, bank: Cost): boolean {
    let total = 0
    let colorsWithTwo = 0
    for (const color of gemOrder) {
      if (color === 'gold') continue
      const count = selection[color] ?? 0
      if (!count) continue
      if (count > (bank[color] ?? 0)) return false
      if (count === 2) colorsWithTwo++
      if (count > 2) return false
      total += count
    }
    if (total === 0) return false
    if (colorsWithTwo > 1) return false

    if (colorsWithTwo === 1) {
      if (total !== 2) return false
      for (const color of gemOrder) {
        if (color === 'gold') continue
        const count = selection[color] ?? 0
        if (count === 2 && (bank[color] ?? 0) < 4) return false
      }
      return true
    }

    // otherwise up to 3 different
    if (total < 1 || total > 3) return false
    return true
  }

  function handleTokenStackClick(color: GemColor) {
    if (takeMode !== 'selectTokens') return
    if (color === 'gold') return
    const available = game.bank[color] ?? 0
    if (available <= 0) return

    setTakeSelection((prev) => {
      const copy: Cost = { ...prev }
      const currentCount = copy[color] ?? 0
      const totalSelected = gemOrder.reduce(
        (sum, c) => (c === 'gold' ? sum : sum + (copy[c] ?? 0)),
        0,
      )
      const hasTwoColor = gemOrder.find((c) => c !== 'gold' && (copy[c] ?? 0) === 2)

      if (totalSelected === 0) {
        copy[color] = 1
        return copy
      }

      if (hasTwoColor && hasTwoColor !== color) {
        return copy
      }

      if (hasTwoColor === color) {
        copy[color] = 1
        return copy
      }

      if (currentCount === 0) {
        if (totalSelected >= 3) return copy
        copy[color] = 1
        return copy
      }

      if (currentCount === 1) {
        if (totalSelected > 1) return copy
        if (available - currentCount <= 0) return copy
        copy[color] = 2
        return copy
      }

      return copy
    })
  }

  function applyTakeSelection(state: GameState, selection: Cost) {
    const player = state.players[state.currentPlayerIndex]
    const newTokens = addCost(player.tokens, selection)
    state.bank = subtractCost(state.bank, selection)

    let total = totalTokens(newTokens)
    if (total > MAX_TOKENS_PER_PLAYER) {
      let toReturn = total - MAX_TOKENS_PER_PLAYER
      const newTokensCopy: Cost = { ...newTokens }
      const bankCopy: Cost = { ...state.bank }

      for (const color of gemOrder) {
        if (color === 'gold') continue
        let takenHere = selection[color] ?? 0
        let availableToReturn = newTokensCopy[color] ?? 0
        while (takenHere > 0 && availableToReturn > 0 && toReturn > 0) {
          newTokensCopy[color] = (newTokensCopy[color] ?? 0) - 1
          bankCopy[color] = (bankCopy[color] ?? 0) + 1
          takenHere -= 1
          availableToReturn -= 1
          toReturn -= 1
        }
        if (toReturn <= 0) break
      }

      state.bank = bankCopy
      player.tokens = newTokensCopy
    } else {
      player.tokens = newTokens
    }
  }

  function handleConfirmTake() {
    if (!isValidTakeSelection(takeSelection, game.bank)) return
    const selection = takeSelection
    setGame((prev) => {
      const next = deepClone(prev)
      applyTakeSelection(next, selection)
      const p = next.players[next.currentPlayerIndex]
      appendLog(next, `${p.name} collects gems (${formatCost(selection)})`)
      next.currentPlayerIndex = nextPlayerIndex(next)
      next.winnerId = checkWinner(next)
      runBots(next)
      return next
    })
    resetTakeSelection()
  }

  function handleStartTakeMode() {
    if (game.winnerId !== null) return
    setTakeMode('selectTokens')
    setTakeSelection({})
  }

  function handleCancelTake() {
    resetTakeSelection()
  }

  // --- Buy & reserve ---

  function removeBoardCard(state: GameState, card: Card) {
    const tierKey = card.tier === 1 ? 'tier1' : card.tier === 2 ? 'tier2' : 'tier3'
    const row = state.cards[tierKey]
    const board = row.board.filter((c) => c.id !== card.id)
    state.cards[tierKey] = refillFromDeck({ deck: row.deck, board })
  }

  function grantNobles(state: GameState, player: Player) {
    const ownedIds = new Set(player.nobles.map((n) => n.id))
    const available = state.nobles.filter((n) => !ownedIds.has(n.id))
    const reachable: Noble[] = []

    outer: for (const noble of available) {
      for (const color of gemOrder) {
        if (color === 'gold') continue
        const need = noble.requirement[color] ?? 0
        if (!need) continue
        if ((player.bonuses[color] ?? 0) < need) {
          continue outer
        }
      }
      reachable.push(noble)
    }

    if (reachable.length === 0) return

    const noble = reachable[0]
    player.nobles.push(noble)
    player.points += noble.points
    state.nobles = state.nobles.filter((n) => n.id !== noble.id)
    appendLog(state, `${player.name} gains a visit from ${noble.name} (+${noble.points} pts)`)
  }

  function checkWinner(state: GameState): number | null {
    const anyReached = state.players.some((p) => p.points >= TARGET_POINTS)
    if (!anyReached) return null

    let best: Player | null = null
    for (const p of state.players) {
      if (!best) {
        best = p
      } else if (p.points > best.points) {
        best = p
      } else if (p.points === best.points) {
        const cardsP = Object.values(p.bonuses ?? {}).reduce((a, b) => a + b, 0)
        const cardsB = Object.values(best.bonuses ?? {}).reduce((a, b) => a + b, 0)
        if (cardsP < cardsB) best = p
      }
    }
    return best ? best.id : null
  }

  // ---- Bot logic ----

  function runBots(state: GameState): GameState {
    let safety = 50
    while (safety-- > 0) {
      if (state.winnerId !== null) break
      const current = state.players[state.currentPlayerIndex]
      if (!current.isBot) break
      performBotTurn(state)
    }
    return state
  }

  function pickAffordableCardForBot(state: GameState, player: Player): Card | null {
    const difficulty: BotDifficulty = player.difficulty ?? 'normal'
    const candidates: Card[] = []

    // Board cards
    for (const tierKey of ['tier1', 'tier2', 'tier3'] as const) {
      for (const card of state.cards[tierKey].board) {
        if (canAfford(card, player).ok) candidates.push(card)
      }
    }
    // Reserved cards
    for (const card of player.reserved) {
      if (canAfford(card, player).ok) candidates.push(card)
    }

    if (candidates.length === 0) return null

    if (difficulty === 'easy') {
      // Easy: pick a random affordable card
      const idx = Math.floor(Math.random() * candidates.length)
      return candidates[idx]
    }

    const nobles = state.nobles
    function cardScore(card: Card): number {
      let score = card.points * 3 + card.tier
      if (difficulty === 'hard') {
        // Hard: extra weight if bonus colour helps with any noble
        const bonusColor = card.bonus
        for (const noble of nobles) {
          const need = noble.requirement[bonusColor] ?? 0
          if (need > 0) {
            score += 4
            break
          }
        }
      }
      return score
    }

    candidates.sort((a, b) => cardScore(b) - cardScore(a))
    return candidates[0]
  }

  function collectGemsForBot(state: GameState, player: Player): Cost | null {
    const difficulty: BotDifficulty = player.difficulty ?? 'normal'
    const bank = state.bank

    if (difficulty === 'easy') {
      // Easy: mostly random valid picks
      const colours = gemOrder.filter((c) => c !== 'gold' && (bank[c] ?? 0) > 0)
      if (colours.length === 0) return null
      // Try up to 10 random attempts to find a valid selection
      for (let attempt = 0; attempt < 10; attempt++) {
        const pick: Cost = {}
        const howMany = Math.min(3, colours.length, 1 + Math.floor(Math.random() * 3))
        const shuffled = [...colours].sort(() => Math.random() - 0.5)
        for (let i = 0; i < howMany; i++) {
          const c = shuffled[i]
          pick[c] = (pick[c] ?? 0) + 1
        }
        if (isValidTakeSelection(pick, bank)) return pick
      }
      return null
    }

    const selection: Cost = {}
    const deficits: Partial<Record<GemColor, number>> = {}

    // Compute deficits from visible cards
    for (const tierKey of ['tier1', 'tier2', 'tier3'] as const) {
      for (const card of state.cards[tierKey].board) {
        for (const color of gemOrder) {
          if (color === 'gold') continue
          const cost = card.cost[color] ?? 0
          if (!cost) continue
          const discount = player.bonuses[color] ?? 0
          const haveTokens = player.tokens[color] ?? 0
          const remaining = Math.max(0, cost - discount - haveTokens)
          if (remaining > 0) {
            deficits[color] = (deficits[color] ?? 0) + remaining
          }
        }
      }
    }

    // Hard: also include nobles in deficits
    if (difficulty === 'hard') {
      for (const noble of state.nobles) {
        for (const color of gemOrder) {
          if (color === 'gold') continue
          const need = noble.requirement[color] ?? 0
          if (!need) continue
          const haveBonus = player.bonuses[color] ?? 0
          const remaining = Math.max(0, need - haveBonus)
          if (remaining > 0) {
            deficits[color] = (deficits[color] ?? 0) + remaining
          }
        }
      }
    }

    const colorsByNeed = gemOrder
      .filter((c) => c !== 'gold')
      .sort((a, b) => (deficits[b] ?? 0) - (deficits[a] ?? 0))

    // Try 2-of-a-kind first if it makes sense
    for (const color of colorsByNeed) {
      const available = bank[color] ?? 0
      if (available >= 4 && (deficits[color] ?? 0) >= 2) {
        selection[color] = 2
        if (isValidTakeSelection(selection, bank)) return selection
        delete selection[color]
      }
    }

    // Otherwise choose up to 3 different colours based on need
    for (const color of colorsByNeed) {
      if ((bank[color] ?? 0) <= 0) continue
      selection[color] = (selection[color] ?? 0) + 1
      if (!isValidTakeSelection(selection, bank)) {
        selection[color] = (selection[color] ?? 0) - 1
        if (selection[color] === 0) delete selection[color]
      }
      const total = Object.values(selection).reduce((a, b) => a + (b ?? 0), 0)
      if (total >= 3) break
    }

    if (!isValidTakeSelection(selection, bank)) return null
    return selection
  }

  function performBotTurn(state: GameState) {
    const player = state.players[state.currentPlayerIndex]
    const label = `${player.name}${player.difficulty ? ' (' + player.difficulty + ')' : ''}`

    // 1) Try to buy the best affordable card
    const cardToBuy = pickAffordableCardForBot(state, player)
    if (cardToBuy) {
      const fromReserved = player.reserved.some((c) => c.id === cardToBuy.id)
      const affordable = canAfford(cardToBuy, player)
      if (affordable.ok) {
        const afterPay = applyPayment(cardToBuy, player)
        state.players[state.currentPlayerIndex] = afterPay

        if (fromReserved) {
          afterPay.reserved = afterPay.reserved.filter((c) => c.id !== cardToBuy.id)
        } else {
          removeBoardCard(state, cardToBuy)
        }

        afterPay.bonuses[cardToBuy.bonus] = (afterPay.bonuses[cardToBuy.bonus] ?? 0) + 1
        afterPay.points += cardToBuy.points

        grantNobles(state, afterPay)
        appendLog(
          state,
          `${label} buys a tier ${cardToBuy.tier} card (+${cardToBuy.points} pts, +1 ${cardToBuy.bonus})`,
        )

        state.winnerId = checkWinner(state)
        if (state.winnerId === null) {
          state.currentPlayerIndex = nextPlayerIndex(state)
        }
        return
      }
    }

    // 2) Try to collect gems intelligently
    const gemSelection = collectGemsForBot(state, player)
    if (gemSelection) {
      applyTakeSelection(state, gemSelection)
      appendLog(state, `${label} collects gems (${formatCost(gemSelection)})`)
      state.winnerId = checkWinner(state)
      if (state.winnerId === null) {
        state.currentPlayerIndex = nextPlayerIndex(state)
      }
      return
    }

    // 3) Try to reserve a promising card from the board if slots left
    if (player.reserved.length < 3) {
      let bestCard: Card | null = null
      for (const tierKey of ['tier1', 'tier2', 'tier3'] as const) {
        for (const card of state.cards[tierKey].board) {
          if (!bestCard) bestCard = card
          else if (card.points > bestCard.points) bestCard = card
        }
      }
      if (bestCard) {
        removeBoardCard(state, bestCard)
        if ((state.bank.gold ?? 0) > 0) {
          state.bank.gold = (state.bank.gold ?? 0) - 1
          player.tokens.gold = (player.tokens.gold ?? 0) + 1
        }
        player.reserved.push(bestCard)
        appendLog(state, `${label} reserves a card and takes 1 gold (if available)`)
        state.winnerId = checkWinner(state)
        if (state.winnerId === null) {
          state.currentPlayerIndex = nextPlayerIndex(state)
        }
        return
      }
    }

    // 4) Otherwise, pass
    appendLog(state, `${label} passes`)
    state.winnerId = checkWinner(state)
    if (state.winnerId === null) {
      state.currentPlayerIndex = nextPlayerIndex(state)
    }
  }

  function handleBuy() {
    if (!selectedCard || game.winnerId !== null) return

    const fromReserved = current.reserved.some((c) => c.id === selectedCard.id)
    const onBoard = ['tier1', 'tier2', 'tier3'].some((tierKey) =>
      game.cards[tierKey as keyof GameState['cards']].board.some(
        (c) => c.id === selectedCard.id,
      ),
    )
    if (!fromReserved && !onBoard) return

    if (!canAfford(selectedCard, current).ok) return

    setGame((prev) => {
      const next = deepClone(prev)
      const p = next.players[next.currentPlayerIndex]

      const affordable = canAfford(selectedCard, p)
      if (!affordable.ok) return prev

      const afterPay = applyPayment(selectedCard, p)
      next.players[next.currentPlayerIndex] = afterPay

      if (fromReserved) {
        afterPay.reserved = afterPay.reserved.filter((c) => c.id !== selectedCard.id)
      } else {
        removeBoardCard(next, selectedCard)
      }

      afterPay.bonuses[selectedCard.bonus] =
        (afterPay.bonuses[selectedCard.bonus] ?? 0) + 1
      afterPay.points += selectedCard.points

      grantNobles(next, afterPay)
      appendLog(
        next,
        `${afterPay.name} buys a tier ${selectedCard.tier} card (+${selectedCard.points} pts, +1 ${selectedCard.bonus})`,
      )

      next.winnerId = checkWinner(next)
      if (next.winnerId === null) {
        next.currentPlayerIndex = nextPlayerIndex(next)
        runBots(next)
      }
      return next
    })

    setSelectedCardId(null)
    resetTakeSelection()
  }

  function handleReserveBoardCard() {
    if (!selectedCard || game.winnerId !== null) return
    if (current.reserved.length >= 3) return

    const isOnBoard = ['tier1', 'tier2', 'tier3'].some((tierKey) =>
      game.cards[tierKey as keyof GameState['cards']].board.some(
        (c) => c.id === selectedCard.id,
      ),
    )
    if (!isOnBoard) return

    setGame((prev) => {
      const next = deepClone(prev)
      const p = next.players[next.currentPlayerIndex]

      if (p.reserved.length >= 3) return prev

      removeBoardCard(next, selectedCard)
      if ((next.bank.gold ?? 0) > 0) {
        next.bank.gold = (next.bank.gold ?? 0) - 1
        p.tokens.gold = (p.tokens.gold ?? 0) + 1
      }

      p.reserved.push(selectedCard)
      appendLog(next, `${p.name} reserves a card and takes 1 gold (if available)`)
      next.currentPlayerIndex = nextPlayerIndex(next)
      next.winnerId = checkWinner(next)
      runBots(next)
      return next
    })

    setSelectedCardId(null)
    resetTakeSelection()
  }

  function handleEndTurn() {
    if (game.winnerId !== null) return
    setGame((prev) => {
      const next = deepClone(prev)
      const p = next.players[next.currentPlayerIndex]
      appendLog(next, `${p.name} passes`)
      next.currentPlayerIndex = nextPlayerIndex(next)
      next.winnerId = checkWinner(next)
      runBots(next)
      return next
    })
    resetTakeSelection()
  }

  function handleReset() {
    setSetupMode(true)
    setSelectedCardId(null)
    resetTakeSelection()
  }

  async function handleSaveToBackend() {
    setIsSaving(true)
    const id = await saveGameToServer(game)
    setIsSaving(false)
    if (id && id !== game.gameId) {
      setGame((prev) => ({ ...prev, gameId: id }))
      window.localStorage.setItem('splendor-save-id', id)
      alert(`Game saved with id: ${id}`)
    } else if (id) {
      alert(`Game updated on server.`)
    } else {
      alert('Could not reach backend, but local game still works.')
    }
  }

  function handleAttachRoom() {
    const code = roomCode.trim()
    if (!code) return
    setGame((prev) => ({ ...prev, gameId: code }))
    window.localStorage.setItem('splendor-save-id', code)
  }

  async function handleLoadFromBackend() {
    const id =
      game.gameId ?? window.localStorage.getItem('splendor-save-id') ??
      window.prompt('Enter game id to load:') ??
      null
    if (!id) return
    const loaded = await loadGameFromServer(id)
    if (!loaded) {
      alert('Could not load game. Check if server is running or id is correct.')
      return
    }
    setGame(loaded)
    setSelectedCardId(null)
    resetTakeSelection()
  }

  const winner = game.winnerId != null ? game.players.find((p) => p.id === game.winnerId) : null

  return (
    <div className="app-root">
      <div className="app-shell">
        <header className="app-header">
          <div className="brand">
            <div className="brand-logo">
              <div className="brand-logo-inner">SP</div>
            </div>
            <div>
              <div className="brand-text-title">
                Splendor-style Table
                <span className="brand-tag">fan-made</span>
              </div>
              <div className="brand-subtitle">
                2–4 player digital implementation with official rules and custom visuals.
              </div>
            </div>
          </div>
          <div className="header-right">
            <div className="pill">First to {TARGET_POINTS} points wins</div>
            <div className="pill">
              Setup: {playerCount} players · {humanPlayers} human
              {humanPlayers !== 1 ? 's' : ''},{' '}
              {Math.max(0, playerCount - humanPlayers)} bot
              {playerCount - humanPlayers !== 1 ? 's' : ''} ({botDifficulty})
            </div>
            <button className="primary-cta" onClick={handleReset}>
              <span>⭮</span>
              <span>New game</span>
            </button>
          </div>
        </header>

        <main className="main-layout">
{setupMode && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(15,23,42,0.96)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 20,
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxWidth: 480,
                  borderRadius: 18,
                  border: '1px solid rgba(148,163,184,0.8)',
                  background: 'radial-gradient(circle at top, #020617, #020617)',
                  padding: 16,
                  boxShadow: '0 18px 40px rgba(15,23,42,0.9)',
                }}
              >
                <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>Table setup</div>
                    <div style={{ fontSize: 12, color: '#9ca3af' }}>
                      Choose number of real players and bots, then start.
                    </div>
                  </div>
                  <div className="pill">1–4 seats</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="actions-row" style={{ marginTop: 0 }}>
                    <span style={{ fontSize: 12 }}>Total players:</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {[1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          className="action-btn"
                          style={{
                            padding: '4px 8px',
                            borderRadius: 999,
                            borderColor: n === playerCount ? 'rgba(34,197,94,0.9)' : 'rgba(148,163,184,0.6)',
                            background:
                              n === playerCount
                                ? 'radial-gradient(circle at top, rgba(22,163,74,0.85), rgba(15,23,42,0.98))'
                                : 'rgba(15,23,42,0.98)',
                          }}
                          onClick={() => {
                            setPlayerCount(n)
                            if (humanPlayers > n) setHumanPlayers(n)
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="actions-row" style={{ marginTop: 0 }}>
                    <span style={{ fontSize: 12 }}>Human players:</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {Array.from({ length: playerCount }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          className="action-btn"
                          style={{
                            padding: '4px 8px',
                            borderRadius: 999,
                            borderColor: n === humanPlayers ? 'rgba(34,197,94,0.9)' : 'rgba(148,163,184,0.6)',
                            background:
                              n === humanPlayers
                                ? 'radial-gradient(circle at top, rgba(22,163,74,0.85), rgba(15,23,42,0.98))'
                                : 'rgba(15,23,42,0.98)',
                          }}
                          onClick={() => setHumanPlayers(n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="actions-row" style={{ marginTop: 0 }}>
                    <span style={{ fontSize: 12 }}>Bot difficulty:</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((d) => (
                        <button
                          key={d}
                          className="action-btn"
                          style={{
                            padding: '4px 8px',
                            borderRadius: 999,
                            borderColor: d === botDifficulty ? 'rgba(34,197,94,0.9)' : 'rgba(148,163,184,0.6)',
                            background:
                              d === botDifficulty
                                ? 'radial-gradient(circle at top, rgba(22,163,74,0.85), rgba(15,23,42,0.98))'
                                : 'rgba(15,23,42,0.98)',
                          }}
                          onClick={() => setBotDifficulty(d)}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 11, color: '#9ca3af' }}>
                    First seat will be <strong>AmirRazavi2006</strong>. Remaining seats become bots if not human.
                  </div>
                  <button
                    className="primary-cta"
                    onClick={() => {
                      const nextGame = buildGameFromSetup(playerCount, humanPlayers, botDifficulty)
                      setGame(nextGame)
                      setSelectedCardId(null)
                      resetTakeSelection()
                      setSetupMode(false)
                    }}
                  >
                    <span>▶</span>
                    <span>Start game</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* Board */}
          <section className="board">
            <div className="board-inner">
              <div className="board-header">
                <div className="board-title">Central board</div>
                <div className="board-badge">
                  {game.nobles.length} nobles ·{' '}
                  {game.cards.tier1.deck.length +
                    game.cards.tier1.board.length +
                    game.cards.tier2.deck.length +
                    game.cards.tier2.board.length +
                    game.cards.tier3.deck.length +
                    game.cards.tier3.board.length}{' '}
                  cards in play
                </div>
              </div>

              {/* Nobles */}
              <div className="nobles-row">
                {game.nobles.map((noble) => (
                  <div key={noble.id} className="noble-card">
                    <div className="noble-header">
                      <div>
                        <div className="noble-title">{noble.name}</div>
                        <div className="helper-text">Bonus visit condition</div>
                      </div>
                      <div className="noble-points">{noble.points}</div>
                    </div>
                    <div className="noble-cost-row">
                      {gemOrder
                        .filter((c) => c !== 'gold')
                        .map((color) => {
                          const count = noble.requirement[color] ?? 0
                          if (!count) return null
                          return (
                            <div key={color} className="noble-cost">
                              <span className={`token token-sm ${color}`} />
                              <span>{count}</span>
                            </div>
                          )
                        })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Card tiers */}
              <div className="tiers">
                <TierRow
                  label="Tier III"
                  hint="High-prestige late game cards"
                  row={game.cards.tier3}
                  selectedCardId={selectedCardId}
                  onSelect={handleSelectCard}
                />
                <TierRow
                  label="Tier II"
                  hint="Strong engine and mid-prestige"
                  row={game.cards.tier2}
                  selectedCardId={selectedCardId}
                  onSelect={handleSelectCard}
                />
                <TierRow
                  label="Tier I"
                  hint="Cheap starters and discounts"
                  row={game.cards.tier1}
                  selectedCardId={selectedCardId}
                  onSelect={handleSelectCard}
                />
              </div>

              {/* Token bank */}
              <div className="token-bank">
                <div>
                  <div className="token-bank-label">Gem bank</div>
                  <div className="token-stack-row">
                    {gemOrder.map((color) => {
                      const count = game.bank[color] ?? 0
                      const selectedCount = takeSelection[color] ?? 0
                      const clickable =
                        takeMode === 'selectTokens' && color !== 'gold' && count > 0
                      return (
                        <div
                          key={color}
                          className={
                            'token-stack' +
                            (clickable ? ' clickable' : '') +
                            (selectedCount ? ' selected' : '')
                          }
                          onClick={() => handleTokenStackClick(color)}
                        >
                          <span className={`token ${color}`} />
                          <span className="token-count">
                            {color === 'gold' ? 'Gold' : color}:{' '}
                            {count}
                            {selectedCount ? ` (+${selectedCount})` : ''}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className="token-bank-hint">
                  {takeMode === 'selectTokens' ? (
                    <>
                      Click stacks to pick either{' '}
                      <strong>3 different</strong> or{' '}
                      <strong>2 of one colour (if ≥ 4)</strong>. Currently:{' '}
                      {formatCost(takeSelection) || 'no gems selected yet'}.
                    </>
                  ) : (
                    <>
                      On your turn choose exactly one action: collect gems, buy a card,
                      reserve, or pass. You may hold at most{' '}
                      <strong>{MAX_TOKENS_PER_PLAYER}</strong> tokens.
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Side panel */}
          <section className="side-panel">
            <div className="current-player-card">
              <div className="current-player-header">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Current player</div>
                  <div className="helper-text">{current.name}</div>
                </div>
                <span className="badge-current">Your turn</span>
              </div>
              <div className="current-metrics">
                <div className="metric-chip">
                  <span>Score</span>
                  <span>{current.points}</span>
                </div>
                <div className="metric-chip">
                  <span>Tokens</span>
                  <span>{totalTokens(current.tokens)}</span>
                </div>
                <div className="metric-chip">
                  <span>Bonuses</span>
                  <span>
                    {gemOrder
                      .filter((c) => c !== 'gold')
                      .map((c) => current.bonuses[c] ?? 0)
                      .reduce((a, b) => a + b, 0)}
                  </span>
                </div>
              </div>
              <div className="helper-text" style={{ marginTop: 6 }}>
                Reserved cards: {current.reserved.length} / 3 · Nobles:{' '}
                {current.nobles.length}
              </div>
            </div>

            <div className="actions-card">
              <div className="actions-header">
                <div>
                  <div className="actions-title">Actions</div>
                  <div className="actions-sub">Pick one action per turn</div>
                </div>
                {winner && (
                  <div className="score-pill">
                    Winner: {winner.name} ({winner.points} pts)
                  </div>
                )}
              </div>

              <div className="actions-row">
                <button
                  className="action-btn primary"
                  onClick={takeMode === 'selectTokens' ? handleConfirmTake : handleStartTakeMode}
                  disabled={!!winner}
                >
                  {takeMode === 'selectTokens' ? 'Confirm gems' : 'Collect gems'}
                </button>
                <button
                  className="action-btn"
                  onClick={handleReserveBoardCard}
                  disabled={!selectedCard || !!winner || current.reserved.length >= 3}
                >
                  Reserve selected
                </button>
              </div>
              <div className="actions-row">
                <button
                  className="action-btn"
                  onClick={handleBuy}
                  disabled={!selectedCard || !canBuySelected || !!winner}
                >
                  Buy selected
                </button>
                <button
                  className="action-btn"
                  onClick={takeMode === 'selectTokens' ? handleCancelTake : handleEndTurn}
                  disabled={!!winner}
                >
                  {takeMode === 'selectTokens' ? 'Cancel select' : 'End turn'}
                </button>
              </div>
              <div className="actions-row">
                <button
                  className="action-btn"
                  onClick={handleSaveToBackend}
                  disabled={isSaving}
                >
                  {isSaving ? 'Saving…' : 'Save to backend'}
                </button>
                <button className="action-btn" onClick={handleLoadFromBackend}>
                  Load from backend
                </button>
              </div>
              <div className="actions-row" style={{ marginTop: 4 }}>
                <input
                  style={{ flex: 1, borderRadius: 999, border: '1px solid rgba(148,163,184,0.6)', background: 'rgba(15,23,42,0.95)', color: '#e5e7eb', padding: '4px 8px', fontSize: 11 }}
                  placeholder="Room code (e.g. table-1)"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value)}
                />
                <button className="action-btn" style={{ flex: '0 0 auto', width: 90 }} onClick={handleAttachRoom}>
                  Set room
                </button>
              </div>

              <div className="helper-text" style={{ marginTop: 6 }}>
                Backend saves are optional and work only if you also run the Node server
                (see README). Local play works fine without it.
              </div>
            </div>

            <div className="players-card">
              <div className="actions-header">
                <div>
                  <div className="actions-title">Players & log</div>
                  <div className="actions-sub">Engine overview</div>
                </div>
              </div>
              <div className="players-list">
                {game.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="player-row"
                    style={{
                      outline:
                        idx === game.currentPlayerIndex
                          ? '1px solid rgba(34, 197, 94, 0.85)'
                          : 'none',
                    }}
                  >
                    <div className="player-main">
                      <div className="avatar">{idx + 1}</div>
                      <div>
                        <div className="player-name">{p.name}</div>
                        <div className="player-meta">
                          {p.isBot ? 'BOT' : 'Human'}
                          {p.isBot && p.difficulty ? ` (${p.difficulty})` : ''} · T:
                          {totalTokens(p.tokens)} · B:
                          {gemOrder
                            .filter((c) => c !== 'gold')
                            .map((c) => p.bonuses[c] ?? 0)
                            .reduce((a, b) => a + b, 0)}{' '}
                          · N:{p.nobles.length}
                        </div>
                      </div>
                    </div>
                    <div className="player-score">{p.points}</div>
                  </div>
                ))}
              </div>
              <div className="log">
                {game.log.map((entry, i) => (
                  <div key={i} className="log-entry">
                    {entry}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>

        <footer className="app-footer">
          <span>
            Fan-made prototype inspired by Splendor® · uses custom art and card data (no
            official assets).
          </span>
          <span>Frontend: React + Vite · Backend: Node + Express</span>
        </footer>
      </div>
    </div>
  )
}

interface TierRowProps {
  label: string
  hint: string
  row: CardRow
  selectedCardId: string | null
  onSelect: (card: Card) => void
}

const TierRow: React.FC<TierRowProps> = ({ label, hint, row, selectedCardId, onSelect }) => {
  return (
    <div className="tier-row">
      <div className="tier-label-card">
        <div className="tier-label-title">{label}</div>
        <div className="tier-label-sub">{hint}</div>
        <div className="helper-text">
          Deck: {row.deck.length} · Board: {row.board.length}
        </div>
      </div>
      <div className="card-row">
        {row.board.map((card) => (
          <div
            key={card.id}
            className={
              'dev-card dev-card-tier-' +
              card.tier +
              (selectedCardId === card.id ? ' selected' : '')
            }
            onClick={() => onSelect(card)}
          >
            <div className="dev-card-header">
              <div className="dev-bonus-pill">
                <span className={`token token-sm ${card.bonus}`} />
                <span>+1 bonus</span>
              </div>
              {card.points > 0 && <div className="dev-points">{card.points}</div>}
            </div>
            <div className="dev-body">
              <div className="cost-pills">
                {gemOrder
                  .filter((c) => c !== 'gold')
                  .map((color) => {
                    const amount = card.cost[color] ?? 0
                    if (!amount) return null
                    return (
                      <span key={color} className="cost-pill">
                        <span className={`token token-sm ${color}`} />
                        <span>{amount}</span>
                      </span>
                    )
                  })}
              </div>
              <div className="dev-meta">
                Tier {card.tier} · Prestige {card.points}
              </div>
            </div>
          </div>
        ))}
        {row.board.length === 0 && (
          <div className="helper-text" style={{ padding: 8 }}>
            Deck exhausted.
          </div>
        )}
      </div>
    </div>
  )
}

function formatCost(cost: Cost): string {
  const parts: string[] = []
  for (const color of gemOrder) {
    const amount = cost[color] ?? 0
    if (amount) parts.push(`${amount} ${color}`)
  }
  return parts.join(', ')
}
