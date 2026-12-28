export const COLORS = ['red', 'yellow', 'blue', 'green'];

export const COLOR_META = {
  red: { name: 'Đỏ', hex: '#e53935', light: '#ff6b66', dark: '#a61b1b' },
  yellow: { name: 'Vàng', hex: '#f4b41a', light: '#ffd966', dark: '#b87d07' },
  blue: { name: 'Xanh dương', hex: '#1e78e6', light: '#5ea8ff', dark: '#114799' },
  green: { name: 'Xanh lá', hex: '#23a858', light: '#52db86', dark: '#126e37' },
  wild: { name: 'Đổi màu', hex: '#1c222b', light: '#353e4c', dark: '#0d1015' },
};

export function getCornerText(value) {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return '★';
    case 'wild4': return '+4';
    default: return String(value);
  }
}

export function getCardNameVi(card) {
  if (!card) return '';
  if (card.value === 'wild') return 'Đổi Màu';
  if (card.value === 'wild4') return 'Đổi Màu +4';
  const colorName = COLOR_META[card.color]?.name || '';
  switch (card.value) {
    case 'skip': return `${colorName} Cấm Lượt`;
    case 'reverse': return `${colorName} Đổi Chiều`;
    case 'draw2': return `${colorName} +2`;
    default: return `${colorName} ${card.value}`;
  }
}

export function getCardPoints(card) {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value) || 0;
}

function getCenterGraphic(card) {
  switch (card.value) {
    case 'skip':
      return `<svg class="card-center-svg" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="21" stroke="currentColor" stroke-width="7"/>
        <line x1="17" y1="47" x2="47" y2="17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
      </svg>`;
    case 'reverse':
      return `<svg class="card-center-svg" viewBox="0 0 64 64" fill="none">
        <path d="M18 27 C23 16 38 14 47 22" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
        <polygon points="52,25 47,12 37,22" fill="currentColor"/>
        <path d="M46 37 C41 48 26 50 17 42" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
        <polygon points="12,39 17,52 27,42" fill="currentColor"/>
      </svg>`;
    case 'draw2':
      return `<svg class="card-center-svg" viewBox="0 0 64 64" fill="none">
        <rect x="13" y="21" width="22" height="31" rx="4" fill="currentColor" opacity="0.88" stroke="#fff" stroke-width="2.5"/>
        <rect x="28" y="12" width="22" height="31" rx="4" fill="currentColor" stroke="#fff" stroke-width="2.5"/>
      </svg>`;
    case 'wild':
      return `<svg class="card-center-svg wild-svg" viewBox="0 0 64 64">
        <g transform="rotate(-22 32 32)">
          <path d="M32 32 L32 8 A24 24 0 0 1 56 32 Z" fill="#e53935"/>
          <path d="M32 32 L56 32 A24 24 0 0 1 32 56 Z" fill="#f4b41a"/>
          <path d="M32 32 L32 56 A24 24 0 0 1 8 32 Z" fill="#23a858"/>
          <path d="M32 32 L8 32 A24 24 0 0 1 32 8 Z" fill="#1e78e6"/>
          <circle cx="32" cy="32" r="24" fill="none" stroke="#ffffff" stroke-width="3"/>
        </g>
      </svg>`;
    case 'wild4':
      return `<svg class="card-center-svg wild4-svg" viewBox="0 0 64 64">
        <rect x="10" y="24" width="16" height="24" rx="3" fill="#e53935" stroke="#fff" stroke-width="2" transform="rotate(-12 18 36)"/>
        <rect x="19" y="16" width="16" height="24" rx="3" fill="#1e78e6" stroke="#fff" stroke-width="2" transform="rotate(-4 27 28)"/>
        <rect x="29" y="22" width="16" height="24" rx="3" fill="#f4b41a" stroke="#fff" stroke-width="2" transform="rotate(5 37 34)"/>
        <rect x="38" y="13" width="16" height="24" rx="3" fill="#23a858" stroke="#fff" stroke-width="2" transform="rotate(14 46 25)"/>
      </svg>`;
    default: {
      const needBar = card.value === '6' || card.value === '9';
      return `<span class="card-center-num ${needBar ? 'underlined' : ''}">${card.value}</span>`;
    }
  }
}

export function createCardElement(card, opts = {}) {
  const el = document.createElement('div');
  const visualColor = card.color === 'wild' ? 'wild' : card.color;
  el.className = `uno-card color-${visualColor} ${opts.playable ? 'playable' : ''} ${opts.dimmed ? 'dimmed' : ''} ${opts.size || ''}`.trim();
  if (card.id != null) el.dataset.cardId = String(card.id);

  const corner = getCornerText(card.value);
  const needCornerBar = card.value === '6' || card.value === '9';
  const badgeHtml = opts.chosenColor
    ? `<span class="wild-chosen-dot color-${opts.chosenColor}" title="Màu ${COLOR_META[opts.chosenColor]?.name || ''}"></span>`
    : '';

  el.innerHTML = `
    <div class="card-inner">
      <div class="card-oval"></div>
      <span class="card-corner top ${needCornerBar ? 'underlined' : ''}">${corner}</span>
      <div class="card-center">${getCenterGraphic(card)}</div>
      <span class="card-corner bottom ${needCornerBar ? 'underlined' : ''}">${corner}</span>
      ${badgeHtml}
    </div>
  `;
  return el;
}

export function createCardBackElement(sizeClass = '') {
  const el = document.createElement('div');
  el.className = `uno-card card-back ${sizeClass}`.trim();
  el.innerHTML = `
    <div class="card-inner back-inner">
      <div class="back-oval">
        <span class="back-logo">UNO</span>
      </div>
    </div>
  `;
  return el;
}
