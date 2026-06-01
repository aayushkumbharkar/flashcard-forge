# ANSWERS.md

---

## 1. How to Run

**Prerequisites:** Node.js v18+

```bash
npm install
npm start
```

Open **http://localhost:3000** in your browser. The SQLite database is created automatically at `data/flashcards.db` — no configuration needed. Full instructions in [README.md](./README.md).

---

## 2. Stack Choice

**Stack: Node.js + Express + SQLite (`better-sqlite3`) + Vanilla HTML/CSS/JS**

**Why this stack:**

- **Node.js + Express** — minimal, widely understood, and zero friction to run on a fresh machine with `npm install && npm start`. No compilation step, no virtual environments.
- **SQLite via `better-sqlite3`** — file-based, so there's no database server to install or configure. The database is a single file (`data/flashcards.db`) that persists exactly like the brief asks. `better-sqlite3` uses synchronous APIs which simplifies server code dramatically for this scale.
- **Vanilla JS frontend** — serving HTML/CSS/JS from Express avoids a separate dev server, build tool, or framework version mismatch. The app works immediately in any browser.

**What would have been a worse choice:**

- **Python + Flask + SQLAlchemy** — not worse in principle, but adds friction: Python version management, virtual environments (`venv`), and `pip install` failures are common on fresh Windows machines. The assessors would need to deal with PATH issues.
- **React/Next.js** — severe overkill. This is a small CRUD app. Adding a build pipeline, JSX compilation, and dozens of transitive dependencies for a three-view app would obscure the actual logic and slow down the assessor running it.
- **localStorage instead of SQLite** — this would technically work for persistence within a single browser, but fails the "fresh machine" test (data is browser-origin-specific and doesn't survive clearing browser data). It also makes it impossible to serve the same data to multiple browser tabs.

---

## 3. One Real Edge Case

**Edge case: SM-2 ease factor clamped to a minimum of 1.3**

**File:** [`server.js`](./server.js), line ~145:

```js
ease_factor = Math.max(1.3, ease_factor + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
```

**What it handles:**

The SM-2 spaced repetition algorithm updates each card's `ease_factor` — a multiplier that controls how fast the review interval grows. Every time you rate a card "Again" (forgotten), the formula decreases the ease factor. Without the `Math.max(1.3, ...)` clamp, a card you fail repeatedly could reach an ease factor of 1.0 or below, meaning its interval would *never grow* (multiply by ≤1), or worse, *shrink* — creating a card that's permanently reviewed every day and never escapes the "learning" phase even if you eventually learn it.

**Without this handling:**

A card failed 10+ times in a row would compute `ease_factor ≈ 0.8`. After one success, the next interval would be `6 * 0.8 = 4` days, then `4 * 0.8 = 3` days — the interval *regresses* despite correct recall. The user would see the card forever, undermining the entire point of spaced repetition.

The SM-2 paper itself specifies this minimum as 1.3 (130% growth per successful review). By enforcing it, even persistently difficult cards can eventually be pushed to longer intervals once the user starts consistently recalling them.

---

## 4. AI Usage

### Where AI was used:

**Tool:** Antigravity (Google DeepMind AI coding assistant)

1. **Scaffolding the full app structure** — Asked it to build the Express backend, SQLite schema, and the three-view SPA (Decks, Cards, Study). It generated the initial structure including the SM-2 algorithm implementation in `server.js`.

2. **SM-2 algorithm quality mapping** — It mapped a 3-button rating system (Again/Hard/Easy) to SM-2's internal 0–5 scale: `{ 0: 0, 1: 3, 2: 5 }`. I verified this against the original SM-2 paper — the mapping is intentionally asymmetric (Easy=5, Hard=3, Again=0) because the algorithm penalizes scores below 3 differently.

3. **CSS glassmorphism dark theme** — It generated the base design system with CSS variables, background orbs, and card flip animations.

**What I changed and why:**

The AI initially implemented the study session so that a card would show the rating buttons *immediately* on load, before the user flips it. This made no sense UX-wise — you shouldn't rate a card before you've seen the answer. I changed the `rating-panel` to be `display:none` by default (in `index.html`) and only show it *after* `flipCard()` is called, with a 350ms delay to let the CSS flip animation complete before the buttons appear:

```js
// app.js — added after flip
setTimeout(() => {
  document.getElementById('rating-panel').style.display = 'block';
}, 350);
```

Without this, the rating buttons would flash on screen before the flip animation, breaking the UX flow.

---

## 5. Honest Gap

**The gap: No bulk import / export**

Right now, if you want to add 50 cards to a Spanish vocabulary deck, you have to click "Add Card" 50 times. There's no CSV import, no paste-from-spreadsheet, no Anki `.apkg` import. This is the biggest friction point for any real user starting a serious study deck.

**What I'd do with another day:**

Add a "Bulk Import" button that accepts CSV with `front,back` columns (or a textarea where you paste tab-separated pairs). The backend would already handle it cleanly — a single endpoint that takes an array of `{ front, back }` objects and batch-inserts them in one SQLite transaction:

```js
const insertMany = db.transaction((cards) => {
  for (const card of cards) insertCard.run(deckId, card.front, card.back);
});
```

I'd also add Anki-compatible `.apkg` export so users don't get locked in — that's table stakes for a flashcard app people would actually use long-term.
