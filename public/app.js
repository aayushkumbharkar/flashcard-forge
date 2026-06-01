/* ─────────────────────────────────────────────────
   FlashcardForge — Frontend Application Logic
   ───────────────────────────────────────────────── */

// ── State ──────────────────────────────────────────
let allDecks = [];
let currentDeckId = null;
let currentDeck = null;
let deckColor = '#6366f1';
let editingDeckId = null;
let editingCardId = null;

// Study session state
let studyCards = [];
let studyIndex = 0;
let studyStats = { again: 0, hard: 0, easy: 0 };
let cardFlipped = false;

// ── Init ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadDecks();
  document.getElementById('deck-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveDeck();
  });
});

// ── View Router ────────────────────────────────────
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${name}`).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (name === 'home') {
    document.getElementById('nav-home')?.classList.add('active');
    loadDecks();
  }
}

// ── Deck Operations ────────────────────────────────

async function loadDecks() {
  try {
    const res = await fetch('/api/decks');
    allDecks = await res.json();
    renderDecks(allDecks);
    updateGlobalStats(allDecks);
  } catch (e) {
    showToast('Failed to load decks', 'error');
  }
}

function updateGlobalStats(decks) {
  const totalCards = decks.reduce((s, d) => s + d.total_cards, 0);
  const totalDue = decks.reduce((s, d) => s + d.due_cards, 0);
  document.getElementById('gs-decks').textContent = decks.length;
  document.getElementById('gs-cards').textContent = totalCards;
  document.getElementById('gs-due').textContent = totalDue;
}

function renderDecks(decks) {
  const grid = document.getElementById('deck-grid');
  const empty = document.getElementById('empty-decks');
  grid.innerHTML = '';

  if (decks.length === 0) {
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';

  decks.forEach(deck => {
    const card = document.createElement('div');
    card.className = 'deck-card';
    card.style.setProperty('--deck-color', deck.color);
    card.id = `deck-card-${deck.id}`;

    const dueChip = deck.due_cards > 0
      ? `<span class="meta-chip due">📅 ${deck.due_cards} due</span>`
      : '';

    card.innerHTML = `
      <div class="deck-card-name">${escHtml(deck.name)}</div>
      <div class="deck-card-desc">${escHtml(deck.description || '')}</div>
      <div class="deck-card-meta">
        <span class="meta-chip">🃏 ${deck.total_cards} card${deck.total_cards !== 1 ? 's' : ''}</span>
        ${dueChip}
      </div>
    `;
    card.onclick = () => openDeck(deck.id);
    grid.appendChild(card);
  });
}

function filterDecks() {
  const q = document.getElementById('deck-search').value.toLowerCase();
  const filtered = allDecks.filter(d =>
    d.name.toLowerCase().includes(q) || (d.description || '').toLowerCase().includes(q)
  );
  renderDecks(filtered);
}

async function openDeck(deckId) {
  currentDeckId = deckId;
  try {
    const [deckRes, cardsRes, statsRes] = await Promise.all([
      fetch(`/api/decks/${deckId}`),
      fetch(`/api/decks/${deckId}/cards`),
      fetch(`/api/decks/${deckId}/stats`)
    ]);
    currentDeck = await deckRes.json();
    const cards = await cardsRes.json();
    const stats = await statsRes.json();

    // Update header
    document.getElementById('deck-title').textContent = currentDeck.name;
    document.getElementById('deck-desc').textContent = currentDeck.description || 'No description';
    document.getElementById('deck-color-indicator').style.background = currentDeck.color;

    // Update stats
    document.querySelector('#stat-total .stat-num').textContent = stats.total;
    document.querySelector('#stat-due .stat-num').textContent = stats.due;
    document.querySelector('#stat-new .stat-num').textContent = stats.new_cards;
    document.querySelector('#stat-learning .stat-num').textContent = stats.learning;
    document.querySelector('#stat-mastered .stat-num').textContent = stats.mastered;
    document.querySelector('#stat-reviews .stat-num').textContent = stats.reviews_today;

    // Update study button
    const studyBtn = document.getElementById('study-btn');
    if (stats.due > 0) {
      studyBtn.textContent = `🎓 Study (${stats.due})`;
      studyBtn.style.opacity = '1';
    } else {
      studyBtn.textContent = '🎓 Study';
      studyBtn.style.opacity = '0.5';
    }

    renderCards(cards);
    showView('deck');
  } catch (e) {
    showToast('Failed to load deck', 'error');
  }
}

function renderCards(cards) {
  const list = document.getElementById('cards-list');
  const empty = document.getElementById('empty-cards');
  list.innerHTML = '';

  if (cards.length === 0) {
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';

  cards.forEach(card => {
    const item = document.createElement('div');
    item.className = 'card-item';
    item.id = `card-item-${card.id}`;

    let srsLabel, srsClass;
    if (card.repetitions === 0) { srsLabel = 'New'; srsClass = 'srs-new'; }
    else if (card.interval <= 7) { srsLabel = 'Learning'; srsClass = 'srs-learning'; }
    else { srsLabel = 'Mastered'; srsClass = 'srs-mastered'; }

    const nextReview = card.last_reviewed
      ? `Next: ${formatDate(card.next_review)}`
      : 'Due now';

    item.innerHTML = `
      <div class="card-item-body">
        <div class="card-item-front">${escHtml(card.front)}</div>
        <div class="card-item-back">${escHtml(card.back)}</div>
        <div class="card-item-meta">
          <span class="srs-badge ${srsClass}">${srsLabel}</span>
          <span>${nextReview}</span>
          ${card.repetitions > 0 ? `<span>Interval: ${card.interval}d</span>` : ''}
        </div>
      </div>
      <div class="card-item-actions">
        <button class="btn-sm" onclick="openEditCardModal(${card.id}, event)" title="Edit">✏️</button>
        <button class="btn-sm danger" onclick="deleteCard(${card.id}, event)" title="Delete">🗑️</button>
      </div>
    `;
    list.appendChild(item);
  });
}

// ── Deck Modal ─────────────────────────────────────

function openDeckModal() {
  editingDeckId = null;
  document.getElementById('deck-modal-title').textContent = 'New Deck';
  document.getElementById('deck-modal-save').textContent = 'Create Deck';
  document.getElementById('deck-name-input').value = '';
  document.getElementById('deck-desc-input').value = '';
  selectColor('#6366f1', document.querySelector('.color-swatch'));
  document.getElementById('deck-modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('deck-name-input').focus(), 100);
}

function openEditDeckModal() {
  if (!currentDeck) return;
  editingDeckId = currentDeck.id;
  document.getElementById('deck-modal-title').textContent = 'Edit Deck';
  document.getElementById('deck-modal-save').textContent = 'Save Changes';
  document.getElementById('deck-name-input').value = currentDeck.name;
  document.getElementById('deck-desc-input').value = currentDeck.description || '';
  const swatch = document.querySelector(`.color-swatch[data-color="${currentDeck.color}"]`);
  selectColor(currentDeck.color, swatch || document.querySelector('.color-swatch'));
  document.getElementById('deck-modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('deck-name-input').focus(), 100);
}

function closeDeckModal(event) {
  if (event && event.target !== document.getElementById('deck-modal-overlay')) return;
  document.getElementById('deck-modal-overlay').classList.remove('open');
}

async function saveDeck() {
  const name = document.getElementById('deck-name-input').value.trim();
  const description = document.getElementById('deck-desc-input').value.trim();
  if (!name) {
    showToast('Deck name is required', 'error');
    document.getElementById('deck-name-input').focus();
    return;
  }

  try {
    if (editingDeckId) {
      await fetch(`/api/decks/${editingDeckId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, color: deckColor })
      });
      showToast('Deck updated!', 'success');
      currentDeck = { ...currentDeck, name, description, color: deckColor };
      document.getElementById('deck-title').textContent = name;
      document.getElementById('deck-desc').textContent = description || 'No description';
      document.getElementById('deck-color-indicator').style.background = deckColor;
    } else {
      const res = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, color: deckColor })
      });
      const newDeck = await res.json();
      showToast('Deck created!', 'success');
      openDeck(newDeck.id);
    }
    closeDeckModal();
    loadDecks();
  } catch (e) {
    showToast('Failed to save deck', 'error');
  }
}

async function deleteDeck() {
  if (!currentDeckId) return;
  if (!confirm(`Delete "${currentDeck?.name}"? This will remove all cards permanently.`)) return;
  try {
    await fetch(`/api/decks/${currentDeckId}`, { method: 'DELETE' });
    showToast('Deck deleted', 'success');
    showView('home');
    currentDeckId = null;
    currentDeck = null;
  } catch (e) {
    showToast('Failed to delete deck', 'error');
  }
}

function selectColor(color, el) {
  deckColor = color;
  document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
  if (el) el.classList.add('selected');
}

// ── Card Modal ─────────────────────────────────────

function openCardModal() {
  editingCardId = null;
  document.getElementById('card-modal-title').textContent = 'New Card';
  document.getElementById('card-modal-save').textContent = 'Add Card';
  document.getElementById('card-front-input').value = '';
  document.getElementById('card-back-input').value = '';
  document.getElementById('card-modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('card-front-input').focus(), 100);
}

function openEditCardModal(cardId, event) {
  event?.stopPropagation();
  const item = document.getElementById(`card-item-${cardId}`);
  if (!item) return;
  const front = item.querySelector('.card-item-front').textContent;
  const back = item.querySelector('.card-item-back').textContent;
  editingCardId = cardId;
  document.getElementById('card-modal-title').textContent = 'Edit Card';
  document.getElementById('card-modal-save').textContent = 'Save Changes';
  document.getElementById('card-front-input').value = front;
  document.getElementById('card-back-input').value = back;
  document.getElementById('card-modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('card-front-input').focus(), 100);
}

function closeCardModal(event) {
  if (event && event.target !== document.getElementById('card-modal-overlay')) return;
  document.getElementById('card-modal-overlay').classList.remove('open');
}

async function saveCard() {
  const front = document.getElementById('card-front-input').value.trim();
  const back = document.getElementById('card-back-input').value.trim();
  if (!front || !back) {
    showToast('Both front and back are required', 'error');
    return;
  }

  try {
    if (editingCardId) {
      await fetch(`/api/cards/${editingCardId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ front, back })
      });
      showToast('Card updated!', 'success');
    } else {
      await fetch(`/api/decks/${currentDeckId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ front, back })
      });
      showToast('Card added!', 'success');
    }
    closeCardModal();
    openDeck(currentDeckId);
  } catch (e) {
    showToast('Failed to save card', 'error');
  }
}

async function deleteCard(cardId, event) {
  event?.stopPropagation();
  if (!confirm('Delete this card?')) return;
  try {
    await fetch(`/api/cards/${cardId}`, { method: 'DELETE' });
    showToast('Card deleted', 'success');
    openDeck(currentDeckId);
  } catch (e) {
    showToast('Failed to delete card', 'error');
  }
}

// ── Study Mode ─────────────────────────────────────

async function startStudy() {
  try {
    const res = await fetch(`/api/decks/${currentDeckId}/study`);
    studyCards = await res.json();

    if (studyCards.length === 0) {
      showToast('No cards due for review! 🎉', 'success');
      return;
    }

    studyIndex = 0;
    studyStats = { again: 0, hard: 0, easy: 0 };
    document.getElementById('study-deck-title').textContent = currentDeck?.name || 'Study';
    showView('study');
    showStudyCard();
  } catch (e) {
    showToast('Failed to start study session', 'error');
  }
}

function showStudyCard() {
  const done = document.getElementById('study-done');
  const wrap = document.getElementById('flashcard-wrap');
  const rating = document.getElementById('rating-panel');

  if (studyIndex >= studyCards.length) {
    // Session complete
    done.style.display = 'flex';
    wrap.style.display = 'none';
    rating.style.display = 'none';

    const total = studyCards.length;
    document.getElementById('study-done-msg').textContent =
      `You reviewed ${total} card${total !== 1 ? 's' : ''}.`;
    document.getElementById('done-stats').innerHTML = `
      <div class="done-stat"><div class="done-stat-n" style="color:var(--danger)">${studyStats.again}</div><div class="done-stat-l">Again</div></div>
      <div class="done-stat"><div class="done-stat-n" style="color:var(--warning)">${studyStats.hard}</div><div class="done-stat-l">Hard</div></div>
      <div class="done-stat"><div class="done-stat-n" style="color:var(--success)">${studyStats.easy}</div><div class="done-stat-l">Easy</div></div>
    `;
    return;
  }

  done.style.display = 'none';
  wrap.style.display = 'block';
  rating.style.display = 'none';

  const card = studyCards[studyIndex];
  document.getElementById('card-front-content').textContent = card.front;
  document.getElementById('card-back-content').textContent = card.back;

  // Reset flip state
  cardFlipped = false;
  document.getElementById('flashcard').classList.remove('flipped');
  document.getElementById('flip-hint') && null; // handled by CSS

  // Update progress
  const total = studyCards.length;
  const pct = Math.round((studyIndex / total) * 100);
  document.getElementById('study-progress-text').textContent = `${studyIndex + 1} / ${total}`;
  document.getElementById('study-progress-fill').style.width = `${pct}%`;
}

function flipCard() {
  if (cardFlipped) return; // already flipped — don't re-flip
  cardFlipped = true;
  document.getElementById('flashcard').classList.add('flipped');
  // Show rating after a brief delay so flip animation completes
  setTimeout(() => {
    document.getElementById('rating-panel').style.display = 'block';
  }, 350);
}

async function submitRating(rating) {
  const card = studyCards[studyIndex];
  try {
    await fetch(`/api/cards/${card.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating })
    });
    if (rating === 0) studyStats.again++;
    else if (rating === 1) studyStats.hard++;
    else studyStats.easy++;

    studyIndex++;
    showStudyCard();
  } catch (e) {
    showToast('Failed to submit rating', 'error');
  }
}

function exitStudy() {
  openDeck(currentDeckId);
}

// ── Utilities ──────────────────────────────────────

function escHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function formatDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  const now = new Date();
  const diff = d - now;
  if (diff < 0) return 'Now';
  const days = Math.ceil(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 7) return `in ${days}d`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

let toastTimer;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.className = 'toast', 2800);
}

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  // Study shortcuts
  if (document.getElementById('view-study').classList.contains('active')) {
    if (e.key === ' ' || e.key === 'Enter') {
      if (!cardFlipped) flipCard();
      e.preventDefault();
    }
    if (cardFlipped) {
      if (e.key === '1') submitRating(0);
      if (e.key === '2') submitRating(1);
      if (e.key === '3') submitRating(2);
    }
    if (e.key === 'Escape') exitStudy();
  }
  // Global
  if (e.key === 'Escape') {
    closeDeckModal();
    closeCardModal();
  }
});
