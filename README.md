# Splendor Digital (Fan-Made)

This is a fan-made digital implementation inspired by the board game **Splendor**.

- 🎮 **1–4 players** (hot-seat local play)
- 💎 Official-rules style token system (3 different tokens OR 2 of the same if ≥ 4 in bank)
- 🃏 Reserving cards & gold jokers
- 👑 Automatic noble scoring
- 🌐 Optional backend with room codes (save/load game state)
- ⚛️ Built with **React + TypeScript + Vite**
- 🔧 Backend: **Node + Express**

> **Note**  
> This project uses **original card data & original art**, not the official Splendor assets.  
> It is for educational and personal use only and is not affiliated with Space Cowboys or Asmodee.

---

## 🚀 Running the project

### 1. Install dependencies

```bash
npm install
```

### 2. Run the frontend (client)

```bash
npm run dev:client
```

Default dev address:

```text
http://localhost:5173
```

### 3. Optional: Run the backend (save/load rooms)

```bash
npm run dev:server
```

Backend address:

```text
http://localhost:5174
```

---

## 🎮 Game modes

- **1 player** – you can play solo to test engines and card combos.
- **2–4 players** – standard tabletop-style hot-seat play.

Token bank sizes (non-gold tokens):

- 1–2 players → 4 of each colour  
- 3 players → 5 of each colour  
- 4 players → 7 of each colour  
- Gold tokens are always 5.

---

## 📁 Project Structure

```text
splendor/
│
├── src/               # Frontend source code
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
│
├── public/
│   ├── img/           # Default tokens, card frames, board
│   └── marvel/        # (Optional) custom user graphics
│
├── server/
│   └── index.js       # Node Express backend
│
├── package.json
├── tsconfig.json
├── README.md
├── LICENSE
└── .gitignore
```

---

## 🌐 Backend API (simple JSON storage)

| Method | Route            | Description             |
|--------|------------------|-------------------------|
| POST   | `/api/games`     | Create new game record  |
| PUT    | `/api/games/:id` | Update existing game    |
| GET    | `/api/games/:id` | Load game by ID         |

Games are stored in memory on the server (they reset when the server restarts).

You can use any **string room code** as the ID, such as `table-1`, `amir-room`, etc.

---

## 👤 Credits

Created by **Amir Razavi** (`AmirRazavi2006` on GitHub).  
Fan-made project inspired by Splendor®.

Licensed under the **MIT License** – see `LICENSE` for details.


---

## 🤖 Bots

In the table setup screen you can:

- Choose **total players (1–4)**.
- Choose how many are **real human players**.
- The remaining seats become **bots** with a shared difficulty (easy / normal / hard).

Bots will automatically:
- Try to buy the best affordable card.
- Otherwise collect useful gems.
- Otherwise reserve a promising card.
- Or pass if nothing makes sense.


---

## 🤖 Bots & difficulty

In the setup menu you can decide:

- Total seats (1–4)
- How many are **real players**
- The shared **bot difficulty**:

- **Easy** – plays more randomly and less efficiently.
- **Normal** – solid, straightforward card-buying and gem-collecting.
- **Hard** – prefers cards that help with nobles and prestige, and collects gems that support long-term goals.

Bots automatically take their turns until it is a human's turn again, or the game ends.
