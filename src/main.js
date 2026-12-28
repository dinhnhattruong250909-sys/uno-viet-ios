import {
  COLOR_META,
  getCardNameVi,
  createCardElement,
  createCardBackElement,
} from './cards.js';
import {
  BOT_PROFILES,
  createGameState,
  getTopDiscard,
  getNextIndex,
  canPlayCard,
  drawCardsFromPile,
  computeHandPoints,
  chooseBotCard,
  chooseBotColor,
  chooseBotSwapTarget,
  sortHand,
  randomLine,
} from './engine.js';
import { audio } from './audio.js';

const STATS_KEY = 'unoviet_stats_v1';

const appConfig = {
  botCount: 3,
  difficulty: 'normal',
  stacking: true,
  sevenZero: false,
  targetScore: 0,
};

let stats = loadStats();
let state = null;
let botTimer = null;
let calloutTimer = null;
let speechTimers = new Map();
let isBusy = false;

// DOM refs
const elSplash = document.getElementById('intro-splash');
const elLobby = document.getElementById('screen-lobby');
const elTable = document.getElementById('screen-table');
const elStatWins = document.getElementById('stat-wins');
const elStatStreak = document.getElementById('stat-streak');
const elLobbyBotsPreview = document.getElementById('lobby-bots-preview');

const elBotSeats = document.getElementById('bot-seats');
const elDirectionRing = document.getElementById('direction-ring');
const elDirectionLabel = document.getElementById('hud-direction-label');
const elModeBadge = document.getElementById('hud-mode-badge');
const elTurnBanner = document.getElementById('turn-banner');

const elDrawBtn = document.getElementById('draw-pile-btn');
const elDrawCardSlot = document.getElementById('draw-pile-card');
const elDrawCount = document.getElementById('draw-count-badge');
const elDrawHint = document.getElementById('draw-hint');
const elDiscardStack = document.getElementById('discard-stack');
const elActiveColorPill = document.getElementById('active-color-pill');
const elActiveColorText = document.getElementById('active-color-text');
const elStackAlert = document.getElementById('stack-alert-pill');
const elStackAmount = document.getElementById('stack-amount');
const elCallout = document.getElementById('table-callout');
const elFxLayer = document.getElementById('fx-layer');

const elHumanHand = document.getElementById('human-hand');
const elHumanCount = document.getElementById('human-card-count');
const elHumanScore = document.getElementById('human-score-pill');
const elBtnSort = document.getElementById('btn-sort-hand');
const elBtnPass = document.getElementById('btn-pass-turn');
const elBtnCatch = document.getElementById('btn-catch-uno');
const elBtnUno = document.getElementById('btn-call-uno');

const elModalWild = document.getElementById('modal-wild');
const elModalSwap7 = document.getElementById('modal-swap7');
const elSwap7Targets = document.getElementById('swap7-targets');
const elModalGameOver = document.getElementById('modal-gameover');
const elModalRules = document.getElementById('modal-rules');

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return { wins: 0, streak: 0 };
}

function saveStats() {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (_) {}
  elStatWins.textContent = String(stats.wins);
  elStatStreak.textContent = String(stats.streak);
}

function renderLobbyBotsPreview() {
  elLobbyBotsPreview.innerHTML = '';
  for (let i = 0; i < appConfig.botCount; i++) {
    const b = BOT_PROFILES[i];
    const chip = document.createElement('span');
    chip.className = 'bot-chip';
    chip.innerHTML = `<i style="background:${b.avatarBg};border:1.5px solid ${b.accent}">${b.name[0]}</i>${b.name}`;
    elLobbyBotsPreview.appendChild(chip);
  }
}

function showCallout(text, duration = 1400) {
  elCallout.textContent = text;
  elCallout.classList.remove('hidden');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => elCallout.classList.add('hidden'), duration);
}

function showBotSpeech(playerIndex, text) {
  const seat = elBotSeats.querySelector(`[data-seat-index="${playerIndex}"]`);
  if (!seat) return;
  let bubble = seat.querySelector('.bot-speech');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'bot-speech';
    seat.appendChild(bubble);
  }
  bubble.textContent = text;
  clearTimeout(speechTimers.get(playerIndex));
  speechTimers.set(
    playerIndex,
    setTimeout(() => bubble.remove(), 1700)
  );
}

function animateCardFlight(card, fromEl, toEl, faceDown = false) {
  if (!fromEl || !toEl) return;
  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  const node = faceDown ? createCardBackElement() : createCardElement(card);
  node.classList.add('flying-card');
  node.style.left = `${r1.left + r1.width / 2 - 38}px`;
  node.style.top = `${r1.top + r1.height / 2 - 55}px`;
  node.style.transform = 'scale(0.86) rotate(-8deg)';
  elFxLayer.appendChild(node);

  requestAnimationFrame(() => {
    const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
    const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
    const rot = (Math.random() - 0.5) * 16;
    node.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1) rotate(${rot}deg)`;
  });

  setTimeout(() => node.remove(), 360);
}

function startNewGame(carryScores = null, round = 1) {
  clearTimeout(botTimer);
  isBusy = false;
  audio.unlock();

  state = createGameState({
    ...appConfig,
    carryScores,
    round,
  });

  elLobby.classList.add('hidden');
  elModalGameOver.classList.add('hidden');
  elModalWild.classList.add('hidden');
  elModalSwap7.classList.add('hidden');
  elTable.classList.remove('hidden');

  // Render draw deck top back
  elDrawCardSlot.innerHTML = '';
  elDrawCardSlot.appendChild(createCardBackElement());

  renderAll();
  audio.playCardSnap(1.1);
  showCallout(`VÁN ${state.round} — BẮT ĐẦU!`, 1300);
}

function renderAll() {
  if (!state) return;
  renderTopBar();
  renderBotSeats();
  renderCenterPiles();
  renderHumanHand();
  renderHumanButtons();
}

function renderTopBar() {
  const diffLabel = state.config.difficulty === 'easy' ? 'Dễ' : state.config.difficulty === 'hard' ? 'Cao Thủ' : 'Thường';
  elModeBadge.textContent = `VÁN ${state.round} · ${state.config.botCount} BOT (${diffLabel})`;
  elDirectionLabel.textContent = state.direction === 1 ? 'Thuận chiều ↻' : 'Ngược chiều ↺';

  const curr = state.players[state.currentTurn];
  if (curr.isHuman) {
    elTurnBanner.textContent = state.pendingDraw > 0
      ? `CHẶN HOẶC RÚT +${state.pendingDraw} LÁ!`
      : 'LƯỢT CỦA BẠN';
    elTurnBanner.classList.remove('bot-turn');
  } else {
    elTurnBanner.textContent = `ĐẾN LƯỢT ${curr.name.toUpperCase()}...`;
    elTurnBanner.classList.add('bot-turn');
  }
}

function renderBotSeats() {
  const bots = state.players.slice(1);
  elBotSeats.className = `bot-seats bots-${bots.length}`;

  // Preserve any active speech bubbles across rerender
  const existingSpeeches = new Map();
  elBotSeats.querySelectorAll('.bot-seat').forEach((seat) => {
    const sp = seat.querySelector('.bot-speech');
    if (sp) existingSpeeches.set(Number(seat.dataset.seatIndex), sp);
  });

  elBotSeats.innerHTML = '';
  bots.forEach((bot, i) => {
    const seat = document.createElement('div');
    seat.className = `bot-seat seat-pos-${i} ${state.currentTurn === bot.index ? 'active-turn' : ''}`;
    seat.dataset.seatIndex = String(bot.index);

    const visibleMini = Math.min(7, bot.hand.length);
    const miniHtml = Array.from({ length: visibleMini }, () => '<span class="mini-back"></span>').join('');
    const scorePart = state.config.targetScore > 0 ? ` · ${bot.score}đ` : '';
    const unoHtml = bot.hand.length === 1 && bot.calledUno ? '<span class="bot-uno-badge">UNO!</span>' : '';

    seat.innerHTML = `
      <div class="bot-card-box">
        <div class="bot-avatar" style="background:${bot.avatarBg};border-color:${bot.accent}">${bot.name[0]}</div>
        <div class="bot-info">
          <span class="bot-name">${bot.name} ${unoHtml}</span>
          <span class="bot-meta">${bot.hand.length} lá${scorePart}</span>
        </div>
      </div>
      <div class="bot-mini-hand">${miniHtml}</div>
    `;

    const savedSpeech = existingSpeeches.get(bot.index);
    if (savedSpeech) seat.appendChild(savedSpeech);
    elBotSeats.appendChild(seat);
  });
}

function renderCenterPiles() {
  elDrawCount.textContent = `${state.drawPile.length} lá`;

  // Direction ring color & rotation
  elDirectionRing.className = `direction-ring color-${state.activeColor} ${state.direction === 1 ? 'cw' : 'ccw'}`;

  // Active color pill
  const cMeta = COLOR_META[state.activeColor];
  elActiveColorPill.className = `active-color-pill color-${state.activeColor}`;
  elActiveColorText.textContent = `MÀU ${cMeta.name.toUpperCase()}`;

  // Stack warning
  if (state.pendingDraw > 0) {
    elStackAlert.classList.remove('hidden');
    elStackAmount.textContent = `+${state.pendingDraw}`;
  } else {
    elStackAlert.classList.add('hidden');
  }

  // Highlight draw pile when it's Human's turn and no playable cards (or penalty active)
  const human = state.players[0];
  const isHumanTurn = state.currentTurn === 0 && !isBusy && !state.waitingChoice && state.winnerIndex === null;
  const hasPlayable = human.hand.some((c) => canPlayCard(c, state));
  const shouldHighlightDraw = isHumanTurn && (!hasPlayable || state.pendingDraw > 0) && !state.hasDrawnThisTurn;
  elDrawBtn.classList.toggle('highlight-draw', shouldHighlightDraw);
  if (shouldHighlightDraw) {
    elDrawHint.textContent = state.pendingDraw > 0 ? `RÚT +${state.pendingDraw} LÁ` : 'RÚT BÀI';
    elDrawHint.classList.remove('hidden');
  } else {
    elDrawHint.classList.add('hidden');
  }

  // Discard stack (show up to top 3 cards with slight rotation for realistic tabletop stack)
  elDiscardStack.innerHTML = '';
  const tail = state.discardPile.slice(-3);
  tail.forEach((card, idx) => {
    const isTop = idx === tail.length - 1;
    const chosenColor = isTop && card.color === 'wild' ? state.activeColor : null;
    const el = createCardElement(card, { chosenColor });
    const rot = ((card.id * 17) % 15) - 7;
    el.style.transform = `rotate(${rot}deg)`;
    elDiscardStack.appendChild(el);
  });
}

function renderHumanHand() {
  const human = state.players[0];
  elHumanCount.textContent = `${human.hand.length} lá`;
  if (state.config.targetScore > 0) {
    elHumanScore.textContent = `${human.score} điểm`;
    elHumanScore.classList.remove('hidden');
  } else {
    elHumanScore.classList.add('hidden');
  }

  const isHumanTurn = state.currentTurn === 0 && !isBusy && !state.waitingChoice && state.winnerIndex === null;

  // Dynamic overlap so hand stays tidy whether holding 4 or 16 cards
  const count = human.hand.length;
  const overlap = count > 12 ? -34 : count > 8 ? -24 : -14;
  elHumanHand.style.setProperty('--hand-overlap', `${overlap}px`);
  elHumanHand.innerHTML = '';

  human.hand.forEach((card) => {
    const playable = isHumanTurn && canPlayCard(card, state) && (!state.hasDrawnThisTurn || card.id === state.drawnCardId);
    const dimmed = isHumanTurn && !playable;
    const cardEl = createCardElement(card, { playable, dimmed });
    if (playable) {
      cardEl.addEventListener('click', () => onHumanCardClick(card, cardEl));
    }
    elHumanHand.appendChild(cardEl);
  });
}

function renderHumanButtons() {
  const human = state.players[0];
  const isHumanTurn = state.currentTurn === 0 && !isBusy && !state.waitingChoice && state.winnerIndex === null;

  // Pass button (available after drawing a playable card on your turn)
  elBtnPass.classList.toggle('hidden', !(isHumanTurn && state.hasDrawnThisTurn));

  // UNO button (active when Human has 2 cards on turn OR 1 uncalled card)
  const canCallUno =
    state.winnerIndex === null &&
    !human.calledUno &&
    ((human.hand.length === 2 && isHumanTurn && human.hand.some((c) => canPlayCard(c, state))) ||
      human.hand.length === 1);
  elBtnUno.disabled = !canCallUno;
  elBtnUno.classList.toggle('ready', canCallUno);

  // Catch Bot UNO button (lights up if any Bot forgot to call UNO on 1 card!)
  const catchableBot = state.players.slice(1).find((b) => b.hand.length === 1 && !b.calledUno);
  elBtnCatch.classList.toggle('hidden', !catchableBot || state.winnerIndex !== null);
  if (catchableBot) {
    elBtnCatch.textContent = `BẮT ${catchableBot.name.toUpperCase()}!`;
  }
}

// === HUMAN ACTIONS ===
function onHumanCardClick(card, cardEl) {
  if (!state || state.currentTurn !== 0 || isBusy || state.waitingChoice || state.winnerIndex !== null) return;
  if (!canPlayCard(card, state)) return;
  if (state.hasDrawnThisTurn && card.id !== state.drawnCardId) return;

  audio.unlock();
  if (card.color === 'wild') {
    state.waitingChoice = { kind: 'wild', card, cardEl };
    elModalWild.classList.remove('hidden');
    return;
  }

  executePlayCard(0, card, card.color, cardEl);
}

function onHumanDrawClick() {
  if (!state || state.currentTurn !== 0 || isBusy || state.waitingChoice || state.winnerIndex !== null) return;
  if (state.hasDrawnThisTurn) return;
  audio.unlock();

  const human = state.players[0];

  // If facing a stacked penalty (+2 / +4 / +6...)
  if (state.pendingDraw > 0) {
    const penalty = state.pendingDraw;
    state.pendingDraw = 0;
    const drawn = drawCardsFromPile(state, penalty);
    human.hand.push(...drawn);
    human.calledUno = false;
    audio.playPenalty();
    animateCardFlight(null, elDrawBtn, elHumanHand, true);
    showCallout(`BẠN RÚT +${drawn.length} LÁ!`, 1300);
    advanceTurn(1);
    return;
  }

  // Normal draw 1 card
  const drawn = drawCardsFromPile(state, 1);
  if (drawn.length === 0) {
    advanceTurn(1);
    return;
  }
  const newCard = drawn[0];
  human.hand.push(newCard);
  human.calledUno = false;
  audio.playDraw();
  animateCardFlight(newCard, elDrawBtn, elHumanHand, false);

  if (canPlayCard(newCard, state)) {
    state.hasDrawnThisTurn = true;
    state.drawnCardId = newCard.id;
    renderAll();
    showCallout(`RÚT ĐƯỢC ${getCardNameVi(newCard).toUpperCase()} — ĐÁNH HOẶC BỎ LƯỢT`, 1500);
  } else {
    isBusy = true;
    renderAll();
    setTimeout(() => {
      isBusy = false;
      advanceTurn(1);
    }, 520);
  }
}

function onHumanPass() {
  if (!state || state.currentTurn !== 0 || !state.hasDrawnThisTurn || isBusy) return;
  audio.playDraw();
  advanceTurn(1);
}

function onHumanCallUno() {
  if (!state || state.winnerIndex !== null) return;
  const human = state.players[0];
  if (human.calledUno) return;
  if (human.hand.length <= 2) {
    human.calledUno = true;
    audio.playUnoShout();
    showCallout('UNO!!', 1400);
    renderHumanButtons();
  }
}

function onHumanCatchBot() {
  if (!state || state.winnerIndex !== null) return;
  const culprit = state.players.slice(1).find((b) => b.hand.length === 1 && !b.calledUno);
  if (!culprit) return;
  const penalty = drawCardsFromPile(state, 2);
  culprit.hand.push(...penalty);
  culprit.calledUno = false;
  audio.playPenalty();
  showBotSpeech(culprit.index, randomLine('caught'));
  showCallout(`BẮT BÀI ${culprit.name.toUpperCase()}! (+2 LÁ)`, 1500);
  renderAll();
}

// === CORE CARD PLAY EXECUTION ===
function executePlayCard(playerIndex, card, chosenColor, sourceEl = null) {
  const player = state.players[playerIndex];
  const idx = player.hand.findIndex((c) => c.id === card.id);
  if (idx < 0) return;

  player.hand.splice(idx, 1);
  state.discardPile.push(card);
  state.activeColor = card.color === 'wild' ? chosenColor : card.color;
  state.hasDrawnThisTurn = false;
  state.drawnCardId = null;

  const fromEl = sourceEl || elBotSeats.querySelector(`[data-seat-index="${playerIndex}"]`);
  animateCardFlight(card, fromEl, elDiscardStack, false);

  // Sound feedback
  if (card.value === 'wild' || card.value === 'wild4') audio.playWild();
  else if (card.value === 'skip' || card.value === 'reverse') audio.playAction(card.value);
  else if (card.value === 'draw2') audio.playPenalty();
  else audio.playCardSnap(player.isHuman ? 1.05 : 0.92);

  // Reset UNO flag if hand > 1; check Bot auto-UNO call when hitting 1 card
  if (player.hand.length > 1) {
    player.calledUno = false;
  } else if (player.hand.length === 1 && !player.isHuman) {
    const forgetRate = state.config.difficulty === 'easy' ? 0.45 : state.config.difficulty === 'hard' ? 0.1 : 0.25;
    if (Math.random() > forgetRate) {
      player.calledUno = true;
      audio.playUnoShout();
      showBotSpeech(playerIndex, randomLine('uno'));
      showCallout(`${player.name.toUpperCase()} HÔ UNO!!`, 1250);
    }
  }

  // Check immediate win (0 cards left!)
  if (player.hand.length === 0) {
    handleRoundWin(playerIndex);
    return;
  }

  // Special Card Effects
  let stepAdvance = 1;

  if (card.value === 'reverse') {
    state.direction *= -1;
    if (!player.isHuman) showBotSpeech(playerIndex, randomLine('reverse'));
    showCallout('⇄ ĐỔI CHIỀU!', 1100);
  } else if (card.value === 'skip') {
    const skipped = state.players[getNextIndex(state, playerIndex, 1)];
    if (!player.isHuman) showBotSpeech(playerIndex, randomLine('skip'));
    showCallout(`⊘ ${skipped.name.toUpperCase()} BỊ CẤM LƯỢT!`, 1200);
    stepAdvance = 2;
  } else if (card.value === 'draw2') {
    if (!player.isHuman) showBotSpeech(playerIndex, randomLine('draw2'));
    if (state.config.stacking) {
      state.pendingDraw += 2;
      showCallout(`DỒN +${state.pendingDraw} LÁ!`, 1150);
    } else {
      const victim = state.players[getNextIndex(state, playerIndex, 1)];
      victim.hand.push(...drawCardsFromPile(state, 2));
      victim.calledUno = false;
      if (!victim.isHuman) showBotSpeech(victim.index, randomLine('hurt'));
      showCallout(`${victim.name.toUpperCase()} RÚT +2 LÁ!`, 1200);
      stepAdvance = 2;
    }
  } else if (card.value === 'wild4') {
    if (!player.isHuman) showBotSpeech(playerIndex, randomLine('wild4'));
    if (state.config.stacking) {
      state.pendingDraw += 4;
      showCallout(`ĐỔI MÀU ${COLOR_META[chosenColor].name.toUpperCase()} · DỒN +${state.pendingDraw}!`, 1350);
    } else {
      const victim = state.players[getNextIndex(state, playerIndex, 1)];
      victim.hand.push(...drawCardsFromPile(state, 4));
      victim.calledUno = false;
      if (!victim.isHuman) showBotSpeech(victim.index, randomLine('hurt'));
      showCallout(`${victim.name.toUpperCase()} RÚT +4 LÁ!`, 1300);
      stepAdvance = 2;
    }
  } else if (card.value === 'wild') {
    showCallout(`ĐỔI SANG MÀU ${COLOR_META[chosenColor].name.toUpperCase()}!`, 1100);
  } else if (state.config.sevenZero && card.value === '0') {
    rotateAllHands();
    showCallout('SỐ 0! XOAY VÒNG BÀI CẢ BÀN!', 1500);
  } else if (state.config.sevenZero && card.value === '7') {
    if (player.isHuman) {
      state.waitingChoice = { kind: 'swap7', playerIndex: 0 };
      openSwap7Modal();
      renderAll();
      return;
    } else {
      const targetIdx = chooseBotSwapTarget(state, playerIndex);
      swapHands(playerIndex, targetIdx);
      showBotSpeech(playerIndex, randomLine('swap7'));
      showCallout(`${player.name.toUpperCase()} ĐỔI BÀI VỚI ${state.players[targetIdx].name.toUpperCase()}!`, 1450);
    }
  }

  advanceTurn(stepAdvance);
}

function rotateAllHands() {
  const n = state.players.length;
  const saved = state.players.map((p) => p.hand);
  for (let i = 0; i < n; i++) {
    const dest = getNextIndex(state, i, 1);
    state.players[dest].hand = saved[i];
    state.players[dest].calledUno = state.players[dest].hand.length === 1;
  }
  state.players[0].hand = sortHand(state.players[0].hand);
}

function swapHands(idxA, idxB) {
  const tmp = state.players[idxA].hand;
  state.players[idxA].hand = state.players[idxB].hand;
  state.players[idxB].hand = tmp;
  state.players[idxA].calledUno = state.players[idxA].hand.length === 1;
  state.players[idxB].calledUno = state.players[idxB].hand.length === 1;
  state.players[0].hand = sortHand(state.players[0].hand);
}

function openSwap7Modal() {
  elSwap7Targets.innerHTML = '';
  for (const bot of state.players.slice(1)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swap-target-btn';
    btn.innerHTML = `<span>${bot.name}</span><span>${bot.hand.length} lá</span>`;
    btn.addEventListener('click', () => {
      elModalSwap7.classList.add('hidden');
      state.waitingChoice = null;
      swapHands(0, bot.index);
      audio.playWild();
      showCallout(`ĐÃ ĐỔI BÀI VỚI ${bot.name.toUpperCase()}!`, 1400);
      advanceTurn(1);
    });
    elSwap7Targets.appendChild(btn);
  }
  elModalSwap7.classList.remove('hidden');
}

function advanceTurn(steps = 1) {
  state.hasDrawnThisTurn = false;
  state.drawnCardId = null;
  state.currentTurn = getNextIndex(state, state.currentTurn, steps);
  renderAll();

  const curr = state.players[state.currentTurn];
  if (curr.isHuman) {
    audio.playYourTurn();
    return;
  }

  // Schedule Bot turn with natural tabletop cadence
  isBusy = true;
  clearTimeout(botTimer);
  botTimer = setTimeout(() => runBotTurn(curr.index), 820 + Math.random() * 420);
}

function runBotTurn(botIndex) {
  if (!state || state.winnerIndex !== null || state.currentTurn !== botIndex) return;
  isBusy = false;

  // First: check if Human forgot to press UNO!
  const human = state.players[0];
  if (human.hand.length === 1 && !human.calledUno) {
    const catchChance = state.config.difficulty === 'easy' ? 0.45 : state.config.difficulty === 'hard' ? 0.92 : 0.72;
    if (Math.random() < catchChance) {
      human.hand.push(...drawCardsFromPile(state, 2));
      human.calledUno = false;
      audio.playPenalty();
      showBotSpeech(botIndex, 'Bắt bài! Quên hô UNO kìa!');
      showCallout('QUÊN HÔ UNO! BẠN BỊ PHẠT +2 LÁ!', 1600);
      renderAll();
    }
  }

  const bot = state.players[botIndex];
  const chosenCard = chooseBotCard(state, botIndex);

  if (chosenCard) {
    const color = chosenCard.color === 'wild' ? chooseBotColor(bot, state.config.difficulty) : chosenCard.color;
    executePlayCard(botIndex, chosenCard, color);
    return;
  }

  // Bot must draw (penalty stack or 1 card)
  const seatEl = elBotSeats.querySelector(`[data-seat-index="${botIndex}"]`);
  if (state.pendingDraw > 0) {
    const pen = state.pendingDraw;
    state.pendingDraw = 0;
    const drawn = drawCardsFromPile(state, pen);
    bot.hand.push(...drawn);
    bot.calledUno = false;
    audio.playPenalty();
    animateCardFlight(null, elDrawBtn, seatEl, true);
    showBotSpeech(botIndex, randomLine('hurt'));
    showCallout(`${bot.name.toUpperCase()} PHẢI RÚT +${drawn.length} LÁ!`, 1200);
    advanceTurn(1);
    return;
  }

  const drawn = drawCardsFromPile(state, 1);
  if (drawn.length > 0) {
    const newCard = drawn[0];
    bot.hand.push(newCard);
    bot.calledUno = false;
    audio.playDraw();
    animateCardFlight(null, elDrawBtn, seatEl, true);

    if (canPlayCard(newCard, state)) {
      renderAll();
      isBusy = true;
      botTimer = setTimeout(() => {
        isBusy = false;
        const col = newCard.color === 'wild' ? chooseBotColor(bot, state.config.difficulty) : newCard.color;
        executePlayCard(botIndex, newCard, col);
      }, 560);
      return;
    }
  }
  advanceTurn(1);
}

function handleRoundWin(winnerIndex) {
  clearTimeout(botTimer);
  isBusy = false;
  state.winnerIndex = winnerIndex;

  let roundPts = 0;
  for (const p of state.players) {
    if (p.index !== winnerIndex) {
      roundPts += computeHandPoints(p.hand);
    }
  }
  state.roundPointsWon = roundPts;
  state.players[winnerIndex].score += roundPts;

  const winner = state.players[winnerIndex];
  const isHumanWin = winner.isHuman;

  if (state.config.targetScore > 0 && winner.score >= state.config.targetScore) {
    state.matchWinnerIndex = winnerIndex;
  }

  if (state.config.targetScore === 0 || state.matchWinnerIndex !== null) {
    if (isHumanWin) {
      stats.wins += 1;
      stats.streak += 1;
    } else {
      stats.streak = 0;
    }
    saveStats();
  }

  audio.playEnd(isHumanWin);
  if (!isHumanWin) showBotSpeech(winnerIndex, randomLine('win'));
  renderAll();

  const elKicker = document.getElementById('go-kicker');
  const elTitle = document.getElementById('go-title');
  const elSub = document.getElementById('go-subtitle');
  const elBoard = document.getElementById('go-scoreboard');
  const elNextBtn = document.getElementById('btn-next-round');

  const isFullMatchOver = state.config.targetScore === 0 || state.matchWinnerIndex !== null;
  elKicker.textContent = isFullMatchOver ? 'KẾT THÚC TRẬN ĐẤU' : `KẾT THÚC VÁN ${state.round}`;
  elTitle.textContent = isHumanWin
    ? (isFullMatchOver ? 'BẠN ĐÃ CHIẾN THẮNG!' : 'BẠN THẮNG VÁN NÀY!')
    : `${winner.name.toUpperCase()} VỀ NHẤT!`;
  elSub.textContent = `${winner.name} đánh hết bài và ghi được +${roundPts} điểm từ bài còn lại trên bàn.`;

  elBoard.innerHTML = '';
  const sortedPlayers = [...state.players].sort((a, b) => a.hand.length - b.hand.length || b.score - a.score);
  for (const p of sortedPlayers) {
    const row = document.createElement('div');
    row.className = `score-row-item ${p.index === winnerIndex ? 'winner' : ''}`;
    const rightText = state.config.targetScore > 0
      ? `${p.hand.length} lá · ${p.score}/${state.config.targetScore}đ`
      : p.index === winnerIndex
        ? `Hết bài (+${roundPts}đ)`
        : `Còn ${p.hand.length} lá (${computeHandPoints(p.hand)}đ)`;
    row.innerHTML = `<span>${p.name}</span><span>${rightText}</span>`;
    elBoard.appendChild(row);
  }

  elNextBtn.textContent = isFullMatchOver ? 'CHƠI VÁN MỚI' : `VÁN TIẾP THEO (VÁN ${state.round + 1})`;
  elModalGameOver.classList.remove('hidden');
}

// === LOBBY & UI EVENT BINDINGS ===
document.querySelectorAll('#bot-count-choices .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#bot-count-choices .choice-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    appConfig.botCount = Number(btn.dataset.bots);
    renderLobbyBotsPreview();
  });
});

document.querySelectorAll('#diff-choices .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#diff-choices .choice-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    appConfig.difficulty = btn.dataset.diff;
  });
});

document.querySelectorAll('#mode-choices .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mode-choices .choice-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    appConfig.targetScore = Number(btn.dataset.target);
  });
});

document.getElementById('opt-stacking').addEventListener('change', (e) => {
  appConfig.stacking = e.target.checked;
});
document.getElementById('opt-sevenzero').addEventListener('change', (e) => {
  appConfig.sevenZero = e.target.checked;
});

document.getElementById('btn-start-game').addEventListener('click', () => startNewGame());

// In-game controls
elDrawBtn.addEventListener('click', onHumanDrawClick);
elBtnPass.addEventListener('click', onHumanPass);
elBtnUno.addEventListener('click', onHumanCallUno);
elBtnCatch.addEventListener('click', onHumanCatchBot);
elBtnSort.addEventListener('click', () => {
  if (!state) return;
  audio.playDraw();
  state.players[0].hand = sortHand(state.players[0].hand);
  renderHumanHand();
});

// Wild color wheel picks
document.querySelectorAll('#modal-wild .wild-pick').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!state || state.waitingChoice?.kind !== 'wild') return;
    const { card, cardEl } = state.waitingChoice;
    state.waitingChoice = null;
    elModalWild.classList.add('hidden');
    executePlayCard(0, card, btn.dataset.color, cardEl);
  });
});

// Game Over & Navigation
document.getElementById('btn-next-round').addEventListener('click', () => {
  const isFullOver = state.config.targetScore === 0 || state.matchWinnerIndex !== null;
  if (isFullOver) {
    startNewGame(null, 1);
  } else {
    const scores = state.players.map((p) => p.score);
    startNewGame(scores, state.round + 1);
  }
});

function returnToLobby() {
  clearTimeout(botTimer);
  elModalGameOver.classList.add('hidden');
  elModalWild.classList.add('hidden');
  elModalSwap7.classList.add('hidden');
  elTable.classList.add('hidden');
  elLobby.classList.remove('hidden');
}

document.getElementById('btn-go-lobby').addEventListener('click', returnToLobby);
document.getElementById('btn-back-lobby').addEventListener('click', returnToLobby);

// Rules modal
document.getElementById('btn-rules-lobby').addEventListener('click', () => elModalRules.classList.remove('hidden'));
document.getElementById('btn-rules-game').addEventListener('click', () => elModalRules.classList.remove('hidden'));
document.getElementById('btn-close-rules').addEventListener('click', () => elModalRules.classList.add('hidden'));

// Mute button
const iconOn = document.getElementById('icon-snd-on');
const iconOff = document.getElementById('icon-snd-off');
document.getElementById('btn-mute').addEventListener('click', () => {
  audio.unlock();
  const m = audio.toggleMute();
  iconOn.classList.toggle('hidden', m);
  iconOff.classList.toggle('hidden', !m);
});

// Boot Intro Splash (fades out after 1.9s or immediately on tap!)
let splashGone = false;
function hideSplash() {
  if (splashGone) return;
  splashGone = true;
  elSplash.classList.add('fade-out');
  setTimeout(() => elSplash.classList.add('hidden'), 460);
}
elSplash.addEventListener('pointerdown', () => {
  audio.unlock();
  hideSplash();
});
setTimeout(hideSplash, 1900);

// Initial render
saveStats();
renderLobbyBotsPreview();
