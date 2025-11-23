const express = require('express')
const cors = require('cors')

const app = express()
const PORT = process.env.PORT || 5174

app.use(cors())
app.use(express.json())

// In-memory store (reset when server restarts)
/** @type {Record<string, any>} */
const games = {}

function makeId() {
  return Math.random().toString(36).slice(2, 10)
}

app.get('/', (_req, res) => {
  res.json({ ok: true, message: 'Splendor backend running' })
})

app.post('/api/games', (req, res) => {
  const id = makeId()
  games[id] = { ...req.body, gameId: id }
  res.json({ id })
})

app.put('/api/games/:id', (req, res) => {
  const { id } = req.params
  if (!games[id]) {
    games[id] = { ...req.body, gameId: id }
  } else {
    games[id] = { ...req.body, gameId: id }
  }
  res.json({ id })
})

app.get('/api/games/:id', (req, res) => {
  const { id } = req.params
  const game = games[id]
  if (!game) return res.status(404).json({ error: 'Not found' })
  res.json(game)
})

app.listen(PORT, () => {
  console.log(`Splendor backend listening on http://localhost:${PORT}`)
})
