const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure data directory exists
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

// Initialize SQLite database
const db = new Database(path.join(DATA_DIR, 'flashcards.db'));

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS decks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    color TEXT DEFAULT '#6366f1',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id INTEGER NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    -- Spaced repetition fields (SM-2 algorithm)
    ease_factor REAL DEFAULT 2.5,
    interval INTEGER DEFAULT 0,
    repetitions INTEGER DEFAULT 0,
    next_review DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_reviewed DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS review_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,  -- 0=Again, 1=Hard, 2=Easy
    reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE
  );
`);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────────
// DECK ROUTES
// ─────────────────────────────────────────────

// GET all decks with card counts and due counts
app.get('/api/decks', (req, res) => {
  const decks = db.prepare(`
    SELECT 
      d.*,
      COUNT(c.id) AS total_cards,
      SUM(CASE WHEN c.next_review <= CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS due_cards
    FROM decks d
    LEFT JOIN cards c ON c.deck_id = d.id
    GROUP BY d.id
    ORDER BY d.updated_at DESC
  `).all();
  res.json(decks);
});

// GET single deck
app.get('/api/decks/:id', (req, res) => {
  const deck = db.prepare('SELECT * FROM decks WHERE id = ?').get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck not found' });
  res.json(deck);
});

// POST create deck
app.post('/api/decks', (req, res) => {
  const { name, description = '', color = '#6366f1' } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required' });

  const result = db.prepare(
    'INSERT INTO decks (name, description, color) VALUES (?, ?, ?)'
  ).run(name.trim(), description.trim(), color);

  const deck = db.prepare('SELECT * FROM decks WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(deck);
});

// PUT update deck
app.put('/api/decks/:id', (req, res) => {
  const { name, description, color } = req.body;
  const deck = db.prepare('SELECT * FROM decks WHERE id = ?').get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck not found' });

  db.prepare(`
    UPDATE decks SET
      name = ?,
      description = ?,
      color = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    name?.trim() ?? deck.name,
    description?.trim() ?? deck.description,
    color ?? deck.color,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM decks WHERE id = ?').get(req.params.id));
});

// DELETE deck
app.delete('/api/decks/:id', (req, res) => {
  const result = db.prepare('DELETE FROM decks WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Deck not found' });
  res.json({ success: true });
});

// ─────────────────────────────────────────────
// CARD ROUTES
// ─────────────────────────────────────────────

// GET all cards in a deck
app.get('/api/decks/:deckId/cards', (req, res) => {
  const cards = db.prepare(
    'SELECT * FROM cards WHERE deck_id = ? ORDER BY created_at DESC'
  ).all(req.params.deckId);
  res.json(cards);
});

// POST create card
app.post('/api/decks/:deckId/cards', (req, res) => {
  const { front, back } = req.body;
  if (!front?.trim() || !back?.trim())
    return res.status(400).json({ error: 'Front and back are required' });

  // Verify deck exists
  const deck = db.prepare('SELECT id FROM decks WHERE id = ?').get(req.params.deckId);
  if (!deck) return res.status(404).json({ error: 'Deck not found' });

  const result = db.prepare(
    'INSERT INTO cards (deck_id, front, back) VALUES (?, ?, ?)'
  ).run(req.params.deckId, front.trim(), back.trim());

  // Update deck's updated_at
  db.prepare('UPDATE decks SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.deckId);

  res.status(201).json(db.prepare('SELECT * FROM cards WHERE id = ?').get(result.lastInsertRowid));
});

// PUT update card
app.put('/api/cards/:id', (req, res) => {
  const { front, back } = req.body;
  const card = db.prepare('SELECT * FROM cards WHERE id = ?').get(req.params.id);
  if (!card) return res.status(404).json({ error: 'Card not found' });

  db.prepare(`
    UPDATE cards SET front = ?, back = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(front?.trim() ?? card.front, back?.trim() ?? card.back, req.params.id);

  res.json(db.prepare('SELECT * FROM cards WHERE id = ?').get(req.params.id));
});

// DELETE card
app.delete('/api/cards/:id', (req, res) => {
  const result = db.prepare('DELETE FROM cards WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Card not found' });
  res.json({ success: true });
});

// ─────────────────────────────────────────────
// STUDY / SPACED REPETITION ROUTES
// ─────────────────────────────────────────────

// GET due cards for a deck (for study session)
app.get('/api/decks/:deckId/study', (req, res) => {
  const cards = db.prepare(`
    SELECT * FROM cards
    WHERE deck_id = ? AND next_review <= CURRENT_TIMESTAMP
    ORDER BY next_review ASC
  `).all(req.params.deckId);
  res.json(cards);
});

// POST submit a review rating for a card (SM-2 algorithm)
// rating: 0=Again, 1=Hard, 2=Easy
app.post('/api/cards/:id/review', (req, res) => {
  const { rating } = req.body;

  if (![0, 1, 2].includes(rating))
    return res.status(400).json({ error: 'Rating must be 0 (Again), 1 (Hard), or 2 (Easy)' });

  const card = db.prepare('SELECT * FROM cards WHERE id = ?').get(req.params.id);
  if (!card) return res.status(404).json({ error: 'Card not found' });

  // SM-2 spaced repetition algorithm
  // Maps our 3-point scale to SM-2's 0-5 quality scale
  const qualityMap = { 0: 0, 1: 3, 2: 5 };
  const q = qualityMap[rating];

  let { ease_factor, interval, repetitions } = card;

  if (q < 3) {
    // Again — reset repetitions, short interval
    repetitions = 0;
    interval = 1;
  } else {
    // Passed
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * ease_factor);
    }
    repetitions += 1;
  }

  // Update ease factor (clamped to min 1.3)
  ease_factor = Math.max(1.3, ease_factor + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));

  // Calculate next review date
  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + interval);

  db.prepare(`
    UPDATE cards SET
      ease_factor = ?,
      interval = ?,
      repetitions = ?,
      next_review = ?,
      last_reviewed = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(ease_factor, interval, repetitions, nextReview.toISOString(), req.params.id);

  // Log the review
  db.prepare('INSERT INTO review_log (card_id, rating) VALUES (?, ?)').run(req.params.id, rating);

  res.json(db.prepare('SELECT * FROM cards WHERE id = ?').get(req.params.id));
});

// GET deck statistics
app.get('/api/decks/:deckId/stats', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) as n FROM cards WHERE deck_id = ?').get(req.params.deckId).n;
  const due = db.prepare(`
    SELECT COUNT(*) as n FROM cards WHERE deck_id = ? AND next_review <= CURRENT_TIMESTAMP
  `).get(req.params.deckId).n;
  const new_cards = db.prepare(
    'SELECT COUNT(*) as n FROM cards WHERE deck_id = ? AND repetitions = 0'
  ).get(req.params.deckId).n;
  const learning = db.prepare(
    'SELECT COUNT(*) as n FROM cards WHERE deck_id = ? AND repetitions > 0 AND interval <= 7'
  ).get(req.params.deckId).n;
  const mastered = db.prepare(
    'SELECT COUNT(*) as n FROM cards WHERE deck_id = ? AND interval > 7'
  ).get(req.params.deckId).n;
  const reviews_today = db.prepare(`
    SELECT COUNT(*) as n FROM review_log rl
    JOIN cards c ON c.id = rl.card_id
    WHERE c.deck_id = ? AND DATE(rl.reviewed_at) = DATE('now')
  `).get(req.params.deckId).n;

  res.json({ total, due, new_cards, learning, mastered, reviews_today });
});

// Catch-all: serve index.html for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n✨ FlashcardForge is running at http://localhost:${PORT}\n`);
});
