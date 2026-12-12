import { advice, deal, labels, legalActions, newTable, play, restoreExposure, startingBank, total } from './game.js';
import { countShoe, estimateOdds, roundPercentages } from './odds.js';

const $ = id => document.getElementById(id);
const storageKey = 'emerald-reign-blackjack-session-1';
const formatter = new Intl.NumberFormat('en-US',{style:'currency', currency:'USD', minimumFractionDigits:0, maximumFractionDigits:2});
const money = amount => formatter.format(amount);
const signed = amount => (amount > 0 ? '+' : '') + money(amount);
const names = ['Maya','Iris','Theo','Nico'];
let settings = {name:'You', count:2, coach:true, showCount:true};
let table = newTable(settings.count);
let wager = 25;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.table?.shoe?.length && Array.isArray(saved.table.history)) {
    settings = {...settings, ...saved.settings};
    table = saved.table;
    wager = saved.wager;
    restoreExposure(table);
  }
} catch {}

function persist() {
  try { localStorage.setItem(storageKey,JSON.stringify({settings, table, wager})); } catch {}
}

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function score(cards) {
  const {number, soft} = total(cards);
  return soft ? `Soft ${number}` : String(number);
}

function renderCards(cards, hole = false) {
  const row = node('div','cards');
  if (cards.length > 3) {
    row.tabIndex = 0;
    row.setAttribute('aria-label','Cards');
  }
  for (const [index, card] of cards.entries()) {
    if (hole && index === 1) {
      const back = node('div','card back','♠');
      back.setAttribute('aria-label','Face-down card');
      row.append(back);
    } else if (!card) {
      const placeholder = node('div','card empty');
      placeholder.setAttribute('aria-hidden','true');
      row.append(placeholder);
    } else {
      const face = node('div', `card${card.suit === '♥' || card.suit === '♦' ? ' red' : ''}`);
      face.append(node('span','',card.rank),node('b','',card.suit));
      row.append(face);
    }
  }
  return row;
}

function seatBadge(name, detail, symbol = name[0].toUpperCase()) {
  const badge = node('div','seat-info');
  const avatar = node('span','avatar',symbol);
  avatar.setAttribute('aria-hidden','true');
  badge.append(avatar,node('strong','',name));
  if (detail) badge.append(node('small','',detail));
  return badge;
}

function renderTable() {
  const playing = table.phase === 'play';
  const finished = table.phase === 'done';
  const dealer = node('div','seat dealer');
  const dealerCards = table.dealer ?? [null,null];
  const dealerLabel = playing ? score([dealerCards[0]]) : finished ? score(dealerCards) : '';
  dealer.append(seatBadge('Dealer',dealerLabel,'♣'),renderCards(dealerCards,playing));
  $('dealer').replaceChildren(dealer);

  const bots = (table.phase === 'bet' ? names.slice(0, settings.count).map(name => ({name})) : table.bots).map(({name,hand}, index) => {
    const bot = node('div',`seat bot bot-${index}`);
    const cards = hand?.cards ?? [null,null];
    bot.append(seatBadge(name),renderCards(cards));
    if (finished) bot.append(node('span','seat-result',`${score(cards)} · ${hand.result}`));
    return bot;
  });
  $('bots').replaceChildren(...bots);
  const count = finished ? table.bots.length : settings.count;
  const lineup = count ? `You + ${count} computer ${count === 1 ? 'player' : 'players'}` : 'Heads-up against the dealer';
  $('tablemates').textContent = finished && count !== settings.count ? lineup + ' · New lineup next hand' : lineup;

  const player = node('div',`seat player${playing ? ' active' : ''}`);
  const entries = table.hands ?? [{cards:[null,null]}];
  const hands = node('div',`hands${entries.length > 1 ? ' split' : ''}`);
  hands.style.setProperty('--hands',entries.length);
  for (const [index, entry] of entries.entries()) {
    const current = playing && index === table.active;
    const hand = node('div',`hand${current ? ' current' : ''}`);
    const detail = entry.wager ? [
      entries.length > 1 ? `Hand ${index + 1}` : '',
      entry.cards.length === 1 ? 'Waiting' : score(entry.cards),
      entry.result ?? money(entry.wager)
    ].filter(Boolean).join(' · ') : '';
    hand.append(renderCards(entry.cards));
    if (detail) hand.append(node('span','hand-label',detail));
    if (current) hand.setAttribute('aria-current','true');
    hands.append(hand);
  }
  player.append(hands,seatBadge(settings.name,''));
  $('player').replaceChildren(player);
  $('in-play').textContent = money(playing ? entries.reduce((sum,entry) => sum + entry.wager,0) : 0);
}

function renderCoach(actions) {
  const toggle = $('coach-toggle');
  toggle.setAttribute('aria-pressed',settings.coach);
  toggle.textContent = settings.coach ? 'On' : 'Off';
  const coach = $('coach');
  coach.replaceChildren();
  if (!settings.coach) return;
  let title = 'Choose a wager';
  let body = 'Start with a small wager to leave room to double or split. The coach will suggest a play using your cards and the dealer’s upcard.';
  if (table.phase === 'play') {
    const recommendation = advice(table.hands[table.active].cards,table.dealer[0],actions);
    title = recommendation.action === 'double' ? 'Double down' : labels[recommendation.action];
    body = recommendation.reason;
  } else if (table.phase === 'done') {
    const decision = table.review.find(entry => entry.action !== entry.ideal) ?? table.review.at(-1);
    title = 'Post-hand review';
    if (decision) {
      const lead = decision.action === decision.ideal
        ? `${labels[decision.action]} was the basic-strategy play with ${decision.hand} against ${decision.up}.`
        : `With ${decision.hand} against ${decision.up}, basic strategy favors ${labels[decision.ideal].toLowerCase()}. You chose to ${labels[decision.action].toLowerCase()}.`;
      body = `${lead} ${decision.reason}`;
    } else {
      body = table.hands[0].result === 'Push' ? 'Both you and the dealer had blackjack, so your wager was returned.'
        : table.hands[0].result === 'Blackjack' ? 'Your opening ace and ten-value card paid 3 to 2.'
          : 'The dealer had a two-card blackjack and the hand ended before your first decision.';
    }
  }
  coach.append(node('h3','',title),node('p','',body));
}

function renderControls(actions) {
  const playing = table.phase === 'play';
  const finished = table.phase === 'done';
  const broke = table.bank < 5;
  $('settings-button').disabled = playing;
  $('bet-form').hidden = playing || broke;
  $('rebank').hidden = playing || !broke;
  $('actions').hidden = !playing;
  for (const button of document.querySelectorAll('[data-play]')) {
    button.disabled = !actions.includes(button.dataset.play);
  }
  $('wager').max = Math.floor(table.bank);
  $('wager').value = wager;
  $('deal').textContent = finished ? 'Deal next hand' : 'Deal first hand';
  $('deal').disabled = !(Number.isInteger(wager) && wager >= 5 && wager <= table.bank);
  for (const button of document.querySelectorAll('[data-wager]')) {
    const amount = Number(button.dataset.wager);
    button.disabled = amount > table.bank;
    button.setAttribute('aria-pressed',amount === wager);
  }
  if (playing) {
    const hand = table.hands[table.active];
    const prefix = table.hands.length > 1 ? `Hand ${table.active + 1}` : 'Your turn';
    $('prompt').textContent = `${prefix} · ${score(hand.cards)} vs. dealer’s ${table.dealer[0].rank}`;
  } else if (finished) {
    const dealerScore = total(table.dealer).number;
    const detail = table.dealerSkipped ? 'Dealer turn skipped'
      : dealerScore > 21 ? 'Dealer busts' : `Dealer ${score(table.dealer)}`;
    const result = table.hands.map(hand => hand.result).join(' / ');
    $('prompt').textContent = `${result} · ${detail} · ${signed(table.net)}${broke ? ' · Below the $5 minimum' : ''}`;
  } else {
    $('prompt').textContent = 'Place your wager to start.';
  }
}

function renderSession() {
  $('round').textContent = table.round ? `Hand ${table.round}` : 'Ready';
  $('bank').textContent = money(table.bank);
  const settled = (table.phase === 'play' ? table.openingBank : table.bank) - startingBank;
  $('net').textContent = signed(settled);
  $('net').className = settled > 0 ? 'positive' : settled < 0 ? 'negative' : '';
  $('shoe').textContent = `Shoe ${table.shoeNumber} · ${table.shoe.length} cards remaining`;
  $('empty-history').hidden = table.history.length !== 0;
  $('history').replaceChildren(...table.history.map(entry => {
    const row = node('li');
    row.append(node('span','',`#${entry.round} · ${entry.results.join(' / ')}`),
      node('strong',entry.net > 0 ? 'positive' : entry.net < 0 ? 'negative' : '',signed(entry.net)));
    return row;
  }));
}

const signedCount = (number, digits = 0) => {
  const rounded = Number(number.toFixed(digits));
  return (rounded > 0 ? '+' : '') + rounded.toFixed(digits);
};

function renderCount() {
  const {running, decks, trueCount, trend} = countShoe(table.exposed,table.shoe.length);
  $('count-toggle').textContent = settings.showCount ? 'Hide count' : 'Show count';
  $('count-toggle').setAttribute('aria-expanded',settings.showCount);
  $('count-values').hidden = !settings.showCount;
  $('count-form').hidden = settings.showCount;
  const shoeLabel = `Shoe ${table.shoeNumber}`;
  if ($('count-shoe').textContent !== shoeLabel) $('count-shoe').textContent = shoeLabel;
  $('running-count').textContent = signedCount(running);
  $('true-count').textContent = signedCount(trueCount,1);
  $('decks-left').textContent = `${decks.toFixed(1)} decks left`;
  $('trend').textContent = { warm:'Warm shoe', balanced:'Balanced shoe', cool:'Cool shoe' }[trend];
  $('trend').className = `tag trend-${trend}`;
  $('trend-explanation').textContent = {
    warm:'The count suggests more high cards remain.',
    balanced:'The true count is close to zero.',
    cool:'The count suggests more low cards remain.'
  }[trend];
}

function renderOdds(actions) {
  const playing = table.phase === 'play';
  $('odds-table').hidden = !playing;
  $('odds-note').hidden = !playing;
  if (!playing) {
    $('odds-summary').textContent = 'Deal a hand to see your chances for each play.';
    $('odds-rows').replaceChildren();
    return;
  }
  const hand = table.hands[table.active].cards;
  const upcard = table.dealer[0];
  const current = table.hands.length > 1 ? `Hand ${table.active + 1} · ` : '';
  $('odds-summary').textContent = `${current}${score(hand)} vs. dealer’s ${upcard.rank}`;
  $('odds-note').textContent = 'Estimates use exposed cards and the dealer’s blackjack check. After a hit, play continues with basic hit-or-stand strategy.'
    + (actions.includes('split') ? ' Split outcomes are outside this estimate.' : '');
  const estimates = estimateOdds({
    exposed:table.exposed, hand, upcard, bots:table.bots.map(bot => bot.hand.cards),
    pending:table.hands.slice(table.active + 1).map(hand => hand.cards[0]),
    canDouble:actions.includes('double')
  });
  $('odds-rows').replaceChildren(...estimates.map(result => {
    const row = node('tr');
    const label = node('th','',labels[result.action]);
    label.scope = 'row';
    row.append(label);
    for (const percentage of roundPercentages(result)) {
      row.append(node('td','',`${percentage}%`));
    }
    return row;
  }));
}

function resetCountCheck() {
  $('count-guess').value = '';
  $('count-feedback').textContent = 'Include every exposed card at the table.';
}

$('count-toggle').addEventListener('click', () => {
  settings.showCount = !settings.showCount;
  resetCountCheck();
  persist();
  renderCount();
});

$('count-form').addEventListener('submit', event => {
  event.preventDefault();
  const guess = $('count-guess').valueAsNumber;
  if (!Number.isInteger(guess)) return;
  const {running} = countShoe(table.exposed,table.shoe.length);
  $('count-feedback').textContent = guess === running
    ? 'Correct. Keep carrying that count forward.'
    : 'Try again. You can reveal the count to check your work.';
});

function render() {
  const actions = legalActions(table);
  renderTable();
  renderControls(actions);
  renderCoach(actions);
  renderSession();
  renderCount();
  renderOdds(actions);
}

function updateWager(amount) {
  wager = amount;
  persist();
  renderControls(legalActions(table));
}

$('wager').addEventListener('input', event => {
  wager = event.target.valueAsNumber;
  $('deal').disabled = !(Number.isInteger(wager) && wager >= 5 && wager <= table.bank);
  for (const button of document.querySelectorAll('[data-wager]')) {
    button.setAttribute('aria-pressed',Number(button.dataset.wager) === wager);
  }
});

$('bet-form').addEventListener('submit',event => {
  event.preventDefault();
  if (!deal(table,wager)) return;
  resetCountCheck();
  if (table.phase === 'done') wager = Math.min(wager,Math.floor(table.bank));
  persist();
  render();
  focusAction();
});

function focusAction() {
  const selector = table.phase === 'play' ? '[data-play="hit"]' : table.bank < 5 ? '#rebank' : '#deal';
  document.querySelector(selector).focus();
}

for (const button of document.querySelectorAll('[data-play]')) {
  button.addEventListener('click', () => {
    if (!play(table,button.dataset.play)) return;
    resetCountCheck();
    if (table.phase === 'done') wager = Math.min(wager,Math.floor(table.bank));
    persist();
    render();
    if (table.phase === 'done' || button.disabled) focusAction();
  });
}

for (const button of document.querySelectorAll('[data-wager]')) {
  button.addEventListener('click', () => updateWager(Number(button.dataset.wager)));
}

$('coach-toggle').addEventListener('click', () => {
  settings.coach = !settings.coach;
  persist();
  renderCoach(legalActions(table));
});

for (const button of document.querySelectorAll('[data-dialog]')) {
  button.addEventListener('click', () => {
    if (button.dataset.dialog === 'settings') {
      $('name').value = settings.name;
      $('count').value = settings.count;
    }
    $(button.dataset.dialog).showModal();
  });
}

$('settings-form').addEventListener('submit', event => {
  event.preventDefault();
  settings.name = $('name').value.trim() || 'You';
  settings.count = Number($('count').value);
  table.count = settings.count;
  $('settings').close();
  persist();
  render();
});

for (const button of document.querySelectorAll('[data-reset]')) {
  button.addEventListener('click', () => {
    $('reset').returnValue = '';
    $('reset').showModal();
  });
}

$('reset').addEventListener('close', () => {
  if ($('reset').returnValue !== 'reset') return;
  $('settings').close();
  table = newTable(settings.count);
  wager = 25;
  resetCountCheck();
  persist();
  render();
  focusAction();
});

render();
