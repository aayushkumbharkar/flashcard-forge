# ⚡ FlashcardForge

A beautiful, persistent flashcard app with **spaced repetition study mode** — study smarter, not harder.

![FlashcardForge](https://img.shields.io/badge/Node.js-Express-green) ![SQLite](https://img.shields.io/badge/Storage-SQLite-blue) ![License](https://img.shields.io/badge/license-MIT-purple)

---

## 🚀 How to Run

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or newer

### Steps

```bash
# 1. Clone / enter the project directory
cd "Persistent mini-app"

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Then open **http://localhost:3000** in your browser.

That's it. No database setup, no environment variables, no Docker. The SQLite database is created automatically at `data/flashcards.db` on first run.

### Running on a Different Port

```bash
PORT=8080 npm start   # Linux/Mac
$env:PORT=8080; npm start   # Windows PowerShell
```

---

## ✨ Features

| Feature | Description |
|--------|-------------|
| **Decks** | Create color-coded flashcard decks with names and descriptions |
| **Cards** | Add, edit, and delete front/back flashcards within any deck |
| **Study Mode** | Flip cards, rate difficulty — **spaced repetition schedules your next review** |
| **Persistence** | SQLite database survives restarts, no data loss |
| **Statistics** | Per-deck stats: Total, Due, New, Learning, Mastered, Reviews Today |
| **Keyboard Shortcuts** | `Space`/`Enter` to flip, `1`/`2`/`3` to rate, `Esc` to exit |

---

## 🗂 Project Structure

```
.
├── server.js          # Express backend + SQLite (SM-2 algorithm)
├── package.json
├── data/
│   └── flashcards.db  # Auto-created SQLite database
└── public/
    ├── index.html     # Single-page app
    ├── styles.css     # Premium dark UI
    └── app.js         # Frontend logic
```

---

## 🧠 Spaced Repetition (SM-2)

After flipping a card, rate yourself:

| Rating | Key | Effect |
|--------|-----|--------|
| 😰 Again | `1` | Card resets, review tomorrow |
| 🤔 Hard | `2` | Short interval (1–3 days) |
| 😎 Easy | `3` | Grows interval exponentially |

The algorithm tracks each card's `ease_factor`, `interval`, and `repetitions` in SQLite. Cards only appear in study sessions when they are **due** — so you review them at the optimal moment for memory retention.
