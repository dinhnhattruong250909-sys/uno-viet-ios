import { COLORS, getCardPoints } from './cards.js';

export const BOT_PROFILES = [
  { id: 'bot1', name: 'Minh', accent: '#3b9eff', avatarBg: '#1c426e', tag: 'Nhanh nhẹn' },
  { id: 'bot2', name: 'Linh', accent: '#ff6b8b', avatarBg: '#6e233b', tag: 'Chiến thuật' },
  { id: 'bot3', name: 'Tuấn', accent: '#f6b93b', avatarBg: '#6b4d14', tag: 'Điềm tĩnh' },
  { id: 'bot4', name: 'Hương', accent: '#3dd072', avatarBg: '#195432', tag: 'Lém lỉnh' },
];

export const BOT_LINES = {
  draw2: ['Nhận +2 nha!', 'Gửi nhẹ 2 lá nè!', 'Cầm lấy +2 đi bạn!'],
  wild4: ['Quà đặc biệt +4!', 'Đổi màu +4 luôn!', 'Hết đường né nha +4!'],
  skip: ['Ngồi xem một lượt nhé!', 'Bỏ qua lượt nha!', 'Nghỉ giải lao đi!'],
  reverse: ['Quay xe đổi chiều!', 'Đảo ngược tình thế!', 'Đổi chiều ngay!'],
  uno: ['UNO!! Còn 1 lá thôi!', 'UNO! Sắp thắng rồi!', 'UNO nè mọi người!'],
  caught: ['Á! Quên hô UNO rồi!', 'Bị bắt bài mất rồi!'],
  hurt: ['Trời ơi nặng quá!', 'Ác thế nhờ!', 'Rút mỏi tay luôn!'],
  swap7: ['Đổi bài nha!', 'Mượn bộ bài đẹp này nhé!'],
  win: ['Mình về nhất rồi!', 'Chơi hay lắm, ván nữa nhé!'],
};

export function randomLine(key) {
  const arr = BOT_LINES[key];
  if (!arr || arr.length === 0) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}

export function createDeck() {
  const deck = [];
  let id = 1;
  for (const color of COLORS) {
    deck.push({ id: id++, color, value: '0' });
    const vals = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const v of vals) {
      deck.push({ id: id++, color, value: v });
      deck.push({ id: id++, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, color: 'wild', value: 'wild' });
    deck.push({ id: id++, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sortHand(hand) {
  const colorOrder = { red: 0, yellow: 1, blue: 2, green: 3, wild: 4 };
  const valOrder = {
    '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
    skip: 10, reverse: 11, draw2: 12, wild: 13, wild4: 14,
  };
  return [...hand].sort((a, b) => {
    const cd = colorOrder[a.color] - colorOrder[b.color];
    if (cd !== 0) return cd;
    return (valOrder[a.value] ?? 99) - (valOrder[b.value] ?? 99);
  });
}

export function createGameState(config) {
  const botCount = Math.max(2, Math.min(4, config.botCount || 3));
  const players = [
    {
      index: 0,
      id: 'human',
      name: 'Bạn',
      isHuman: true,
      accent: '#ffd166',
      avatarBg: '#7a4b10',
      hand: [],
      calledUno: false,
      score: config.carryScores?.[0] || 0,
    },
  ];

  for (let i = 0; i < botCount; i++) {
    const prof = BOT_PROFILES[i];
    players.push({
      index: i + 1,
      id: prof.id,
      name: prof.name,
      isHuman: false,
      accent: prof.accent,
      avatarBg: prof.avatarBg,
      tag: prof.tag,
      hand: [],
      calledUno: false,
      score: config.carryScores?.[i + 1] || 0,
    });
  }

  const deck = createDeck();
  for (let r = 0; r < 7; r++) {
    for (const p of players) {
      p.hand.push(deck.pop());
    }
  }
  players[0].hand = sortHand(players[0].hand);

  // Pick a clean number card as the initial discard so round 1 starts fair
  let startIdx = deck.findIndex((c) => c.color !== 'wild' && /^[0-9]$/.test(c.value));
  if (startIdx < 0) startIdx = deck.length - 1;
  const [firstCard] = deck.splice(startIdx, 1);

  return {
    config: {
      botCount,
      difficulty: config.difficulty || 'normal',
      stacking: config.stacking !== false,
      sevenZero: Boolean(config.sevenZero),
      targetScore: config.targetScore || 0, // 0 = single round quick play, 500 = match
    },
    round: config.round || 1,
    players,
    drawPile: deck,
    discardPile: [firstCard],
    activeColor: firstCard.color === 'wild' ? COLORS[0] : firstCard.color,
    currentTurn: 0, // Human starts first
    direction: 1, // 1 = clockwise, -1 = counter-clockwise
    pendingDraw: 0,
    hasDrawnThisTurn: false,
    drawnCardId: null,
    waitingChoice: null, // null | { kind: 'wild', card } | { kind: 'swap7', playerIndex }
    winnerIndex: null,
    matchWinnerIndex: null,
    roundPointsWon: 0,
  };
}

export function getTopDiscard(state) {
  return state.discardPile[state.discardPile.length - 1];
}

export function getNextIndex(state, fromIdx = state.currentTurn, steps = 1) {
  const n = state.players.length;
  return (((fromIdx + state.direction * steps) % n) + n) % n;
}

export function canPlayCard(card, state) {
  if (!card) return false;
  const top = getTopDiscard(state);
  if (state.pendingDraw > 0) {
    if (!state.config.stacking) return false;
    if (top.value === 'draw2') return card.value === 'draw2' || card.value === 'wild4';
    if (top.value === 'wild4') return card.value === 'wild4';
    return false;
  }
  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  if (card.value === top.value) return true;
  return false;
}

export function drawCardsFromPile(state, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length <= 1) break;
      const top = state.discardPile.pop();
      state.drawPile = shuffle(state.discardPile);
      state.discardPile = [top];
    }
    if (state.drawPile.length > 0) {
      drawn.push(state.drawPile.pop());
    }
  }
  return drawn;
}

export function computeHandPoints(hand) {
  return hand.reduce((sum, c) => sum + getCardPoints(c), 0);
}

export function chooseBotColor(bot, difficulty) {
  const counts = { red: 0, yellow: 0, blue: 0, green: 0 };
  for (const c of bot.hand) {
    if (c.color !== 'wild') {
      counts[c.color] += difficulty === 'hard' && ['draw2', 'skip', 'reverse'].includes(c.value) ? 1.5 : 1;
    }
  }
  if (difficulty === 'easy') {
    const nonZero = COLORS.filter((col) => counts[col] > 0);
    if (nonZero.length > 0 && Math.random() < 0.6) {
      return nonZero[Math.floor(Math.random() * nonZero.length)];
    }
    return COLORS[Math.floor(Math.random() * COLORS.length)];
  }
  let bestColor = COLORS[0];
  let bestVal = -1;
  for (const col of COLORS) {
    if (counts[col] > bestVal) {
      bestVal = counts[col];
      bestColor = col;
    }
  }
  return bestColor;
}

export function chooseBotSwapTarget(state, botIndex) {
  let bestIdx = -1;
  let minCards = Infinity;
  for (const p of state.players) {
    if (p.index === botIndex) continue;
    if (p.hand.length < minCards) {
      minCards = p.hand.length;
      bestIdx = p.index;
    }
  }
  return bestIdx >= 0 ? bestIdx : 0;
}

export function chooseBotCard(state, botIndex) {
  const bot = state.players[botIndex];
  const playable = bot.hand.filter((c) => canPlayCard(c, state));
  if (playable.length === 0) return null;

  const diff = state.config.difficulty;
  if (diff === 'easy') {
    return playable[Math.floor(Math.random() * playable.length)];
  }

  const nextPlayer = state.players[getNextIndex(state, botIndex, 1)];
  const nextDanger = nextPlayer.hand.length <= 2;

  // Score each candidate card strategically
  let bestCard = playable[0];
  let bestScore = -Infinity;

  for (const c of playable) {
    let sc = 0;

    if (state.pendingDraw > 0) {
      // Stacking defense: prefer draw2 over wild4 to conserve wild4
      sc = c.value === 'draw2' ? 100 : 80;
    } else {
      // Save wild / wild4 unless necessary or opponent is about to win
      if (c.color === 'wild') {
        if (c.value === 'wild4') {
          sc = nextDanger ? 85 : -25;
        } else {
          sc = playable.length === 1 ? 50 : -15;
        }
      } else {
        // Color cards
        sc = 20 + getCardPoints(c) * (diff === 'hard' ? 1.4 : 0.7);
        if (c.value === 'draw2') sc += nextDanger ? 65 : 18;
        if (c.value === 'skip') sc += nextDanger ? 58 : 14;
        if (c.value === 'reverse') sc += nextDanger ? 42 : 10;

        // Hard mode prefers switching to a color it holds many of
        if (diff === 'hard') {
          const sameColorCount = bot.hand.filter((x) => x.color === c.color).length;
          sc += sameColorCount * 4;
          // 7-0 strategy: love playing 7 if we have many cards & someone has few!
          if (state.config.sevenZero && c.value === '7') {
            const minOther = Math.min(...state.players.filter((p) => p.index !== botIndex).map((p) => p.hand.length));
            sc += bot.hand.length - minOther > 2 ? 75 : -20;
          }
        }
      }
    }

    // Small noise on normal so bots feel organic
    if (diff === 'normal') sc += Math.random() * 14;
    if (sc > bestScore) {
      bestScore = sc;
      bestCard = c;
    }
  }
  return bestCard;
}
