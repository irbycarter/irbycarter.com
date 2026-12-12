import {SYMBOLS, SUIT_NAMES, NAMES, suit, face, label, team, estimate, startMatch, nextHand, bid,
  contract, countedTricks, legalCards, pick, play, settle} from './game.js';

const $ = id => document.getElementById(id);
const storageKey = 'emerald-reign-spades-v1';
const escapeHtml = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const plurals = (num, word) => num + ' ' + word + (num === 1 ? '' : 's');
const signed = number => number > 0 ? '+' + number : String(number);
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
let state = saved?.state ?? startMatch(300, 'balanced', '');
let coaching = saved?.coaching ?? true;
let hinted = false;
let timer;
let savedPrompt = '';
$('coach-toggle').checked = coaching;

function name(player) {
  return player === 0 ? state.name || NAMES[0] : NAMES[player];
}

function playerText(player, phrase) {
  return player === 0 && !state.name ? 'You ' + phrase : name(player) + ' ' + phrase;
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify({state, coaching})); } catch {}
}

function cardMarkup(card, options = {}) {
  const {inHand, available, hint, newSuit, won} = options;
  const s = suit(card);
  const classes = ['card', 'HD'.includes(s) ? 'red' : '', inHand && !available && state.phase === 'play' && state.turn === 0 ? 'illegal' : '',
    hint ? 'hint' : '', newSuit ? 'new-suit' : '', won ? 'won-card' : ''].join(' ');
  const description = face(card) + ' of ' + SUIT_NAMES[s];
  const body = '<span aria-hidden="true">' + face(card) + '</span><span class="suit" aria-hidden="true">' + SYMBOLS[s] + '</span>';
  return inHand && available
    ? '<button class="' + classes + '" type="button" data-card="' + card + '" aria-label="Play ' + description + '">' + body + '</button>'
    : '<span class="' + classes + '" role="img" aria-label="' + description + '">' + body + '</span>';
}

function suggestedBid() {
  const model = estimate(state.hands[0]);
  return {...model, value:model.nil ? 0 : model.bid};
}

function renderTable() {
  const active = ['bid','play'].includes(state.phase) ? state.turn : -1;
  const won = state.phase === 'settle' ? state.turn : -1;
  $('table-status').innerHTML = state.round ? '<span class="table-chip">Hand ' + state.round + '</span>' +
    '<span class="table-chip' + (state.broken ? ' broken' : '') + '">♠ ' + (state.broken ? 'Broken' : 'Unbroken') + '</span>' : '';
  $('seats').innerHTML = NAMES.map((_, player) => {
    const bidNumber = state.bids?.[player];
    const detail = !state.round ? (player === 0 ? 'Your seat' : player === 2 ? 'Partner' : 'Opponent')
      : bidNumber == null ? 'Awaiting bid'
      : (bidNumber === 0 ? 'Nil' : 'Bid ' + bidNumber) + ' · ' + state.taken[player] + ' won';
    return '<div class="seat seat-' + player + (active === player ? ' active' : '') + (won === player ? ' winner' : '') +
      '"><span class="avatar" aria-hidden="true">' + escapeHtml(name(player)[0].toUpperCase()) + '</span><div><strong>' +
      escapeHtml(name(player)) + '</strong><small>' + detail + '</small></div></div>';
  }).join('');
  $('trick').innerHTML = (state.trick ?? []).map(({player,card}) =>
    '<div class="played played-' + player + '">' + cardMarkup(card,{won:won === player}) + '</div>').join('');
  const center = $('center-note');
  if (state.trick?.length) {
    center.innerHTML = '';
    return;
  }
  const copy = {
    ready:['Partnership Spades','Four seats. One partner. Thirteen tricks.'],
    bid:['Place your bids','Each partnership plays to its combined bid.'],
    play:['Lead the trick','The opening card sets the suit.'],
    review:['Hand complete','Review the score and deal the next hand.'],
    complete:[state.scores[0] > state.scores[1] ? 'Your team wins' : 'Maya & Iris win','Start a new match to play again.']
  }[state.phase];
  center.innerHTML = copy ? '<span class="center-mark" aria-hidden="true">♠</span><strong>' + copy[0] +
    '</strong><p class="muted">' + copy[1] + '</p>' : '';
}

function updatePrompt(title, body) {
  const markup = '<h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(body) + '</p>';
  if (markup !== savedPrompt) {
    $('prompt').innerHTML = markup;
    savedPrompt = markup;
  }
}

function renderControls() {
  const {phase, turn, history} = state;
  const userBid = phase === 'bid' && turn === 0;
  const userPlay = phase === 'play' && turn === 0;
  const hand = state.hands?.[0] ?? [];
  const playable = userPlay ? legalCards(hand, state.trick, state.broken) : [];
  const activeSuit = state.trick?.length ? SUIT_NAMES[suit(state.trick[0].card)] : '';
  let action = '';
  if (phase === 'ready') {
    updatePrompt('Ready to play?', 'You sit across from Theo. Maya and Iris play as a team.');
    action = '<button class="button primary" data-action="deal">Deal first hand</button>';
  } else if (phase === 'bid') {
    updatePrompt(userBid ? 'Your bid' : name(turn) + ' is bidding',
      userBid ? 'Pick the number of tricks you think you can win. Nil means zero.' : 'Bidding moves clockwise around the table.');
  } else if (phase === 'play') {
    const title = 'Trick ' + (history.length + 1) + ' of 13';
    let detail = playerText(turn, 'to play.');
    if (userPlay && activeSuit) {
      detail = hand.some(card => SUIT_NAMES[suit(card)] === activeSuit)
        ? 'Your turn. Follow ' + activeSuit + '.' : 'Your turn. You’re out of ' + activeSuit + ', so you can trump or discard.';
    } else if (userPlay) {
      detail = state.broken || playable.length === hand.length ? 'Your turn. Select any card to lead.'
        : 'Your turn. Lead a non-spade while spades are unbroken.';
    }
    updatePrompt(title, detail);
  } else if (phase === 'settle') {
    updatePrompt('Trick ' + history.length + ' of 13', playerText(turn, 'won the trick with ' +
      label(state.trick.find(item => item.player === turn).card) + '.'));
  } else {
    updatePrompt(phase === 'complete' ? 'Match complete' : 'Hand ' + state.round + ' complete',
      'You & Theo ' + signed(state.result[0].points) + ' · Maya & Iris ' + signed(state.result[1].points) + ' this hand');
    action = phase === 'complete' ? '<button class="button primary" data-action="new-match">New match</button>'
      : '<button class="button primary" data-action="deal">Deal next hand</button>';
  }
  $('main-action').innerHTML = action;
  const hintChoice = userPlay && coaching && hinted ? pick(state,0) : null;
  const hintCard = hintChoice?.card;
  $('mobile-hint').innerHTML = userPlay && coaching
    ? '<button class="button outline" data-action="hint">' + (hinted ? 'Hide hint' : 'Show play hint') + '</button>' +
      (hintChoice ? '<p><strong>Try ' + label(hintCard) + '.</strong> ' + escapeHtml(hintChoice.reason) + '</p>' : '')
    : '';
  $('hand').innerHTML = hand.map((card,i) => cardMarkup(card,{inHand:true,available:playable.includes(card),
    hint:hintCard === card,newSuit:i > 0 && suit(hand[i-1]) !== suit(card)})).join('');
  const suggested = userBid && coaching ? suggestedBid().value : -1;
  $('bid-actions').innerHTML = userBid ? Array.from({length:14}, (_, n) =>
    '<button class="button outline bid-button' + (suggested === n ? ' suggested' : '') +
    '" data-bid="' + n + '" aria-label="' + (n === 0 ? 'Bid Nil' : 'Bid ' + n) + '">' + (n || 'Nil') + '</button>').join('') : '';
}

function renderScore() {
  $('goal').textContent = 'To ' + state.goal;
  $('scoreboard').innerHTML = ['You & Theo','Maya & Iris'].map((title,pair) => {
    const tricks = state.taken ? state.taken[pair] + state.taken[pair+2] : 0;
    const bidText = state.bids?.[pair] == null || state.bids?.[pair+2] == null
      ? 'Bid —' : 'Bid ' + contract(state,pair);
    return '<div class="score-row"><strong>' + title + '</strong><b aria-label="' + state.scores[pair] +
      ' points">' + state.scores[pair] + '</b><p>' + tricks + ' won · ' + bidText + ' · ' + plurals(state.bags[pair],'bag') + '</p></div>';
  }).join('');
}

function review() {
  const row = state.result[0];
  const didNil = state.bids[0] === 0;
  const clue = state.feedback;
  let title = row.made ? 'Contract made' : 'Contract missed';
  let body = 'Your team counted ' + row.tricks + ' of ' + row.target + ' bid tricks.';
  let takeaway = clue ? 'On trick ' + clue.trick + ', consider ' + label(clue.card) + '. ' + clue.reason
    : 'For your next bid, count off-suit aces first, then add likely winners from long or high spades.';
  if (didNil) {
    title = state.taken[0] === 0 ? 'Nil made' : 'Nil missed';
    body += state.taken[0] === 0 ? ' You stayed at zero for +100.' : ' You took ' + plurals(state.taken[0],'trick') + ' for −100 on Nil.';
    if (state.taken[0] && !clue) takeaway = 'Before bidding Nil, check for high cards in suits where you only hold one or two cards.';
  } else if (row.penalty || row.extra >= 2) {
    if (row.penalty) body += ' Ten bags cost 100 points.';
    takeaway = 'Once your team makes its bid, play under the current winner when you can to avoid bags.';
  } else if (!row.made && !clue) {
    takeaway = 'Consider bidding one less if you are relying on an unsupported king or a middle spade to win.';
  }
  return [title, body, takeaway];
}

function renderCoach() {
  const node = $('coach');
  const {phase, turn} = state;
  let title, copy, extra = '';
  if (!coaching) {
    [title,copy] = ['Coach paused','Switch it on for bidding advice and play hints.'];
  } else if (phase === 'ready') {
    [title,copy] = ['Your first hand','Deal to see a suggested bid, then ask for a hint whenever it’s your turn.'];
  } else if (phase === 'bid' && turn === 0) {
    const advice = suggestedBid();
    title = advice.nil ? 'Consider Nil' : 'Suggested bid · ' + advice.bid;
    if (advice.nil) copy = 'Your spades are low and your other suits have few dangerous high cards. Bid Nil if you think Theo can cover you.';
    else {
      const safe = advice.aces.length ? advice.aces.map(label).join(', ') + ' can win early. ' : '';
      const trumps = advice.trumps.length ? 'High spades (' + advice.trumps.map(label).join(', ') +
        ') can win if you save them for the right trick.' : 'With few high spades, be conservative about counting middle cards as winners.';
      copy = safe + trumps;
    }
  } else if (phase === 'play' && turn === 0) {
    if (hinted) {
      const choice = pick(state,0);
      [title,copy] = ['Try ' + label(choice.card), choice.reason];
      extra = '<button class="button outline" data-action="hint">Hide hint</button>';
    } else {
      const need = Math.max(0, contract(state,team(0)) - countedTricks(state,team(0)));
      [title,copy] = ['Choose a card', state.bids[0] === 0 && state.taken[0] === 0
        ? 'Your Nil is still alive. Look for a card that can lose safely.'
        : need ? 'Your team still needs ' + plurals(need,'trick') + ' to make its bid.' : 'Your contract is made. Look for a chance to avoid extra bags.'];
      extra = '<button class="button outline" data-action="hint">Show play hint</button>';
    }
  } else if (phase === 'review' || phase === 'complete') {
    const [headline, summary, takeaway] = review();
    [title,copy] = [headline,summary];
    extra = '<p class="takeaway">' + escapeHtml(takeaway) + '</p>';
  } else {
    [title,copy] = ['Watch the table', phase === 'bid' ? 'Other players’ bids tell you how aggressive each partnership may be.'
      : 'Track which suits players run out of. They can trump the next time that suit is led.'];
  }
  node.innerHTML = '<h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(copy) + '</p>' + extra;
}

function renderHistory() {
  const history = state.history ?? [];
  $('history-count').textContent = history.length + '/13';
  const score = state.result ? '<ul class="result-lines">' + state.result.map((row,index) => {
    const nil = row.nilPoints ? ' · Nil ' + signed(row.nilPoints) : '';
    const penalty = row.penalty ? ' · Bag penalty −' + row.penalty : '';
    return '<li><strong>' + (index ? 'Maya & Iris' : 'You & Theo') + ' ' + signed(row.points) + '</strong><br>' +
      (row.made ? 'Made' : 'Missed') + ' ' + row.target + ' bid · ' + plurals(row.added,'bag') + nil + penalty + '</li>';
  }).join('') + '</ul>' : '';
  const played = history.length ? '<ol class="history-list">' + history.map((item,i) => ({...item,n:i+1})).reverse()
    .map(({n,won,plays}) => '<li><strong>Trick ' + n + ' · ' + escapeHtml(playerText(won,'won')) + '</strong><small>' +
      plays.map(({player,card}) => escapeHtml(name(player)) + ' ' + label(card)).join(' · ') + '</small></li>').join('') +
    '</ol>' : '<p>Completed tricks will appear here.</p>';
  $('history').innerHTML = score + played;
}

function redraw() {
  clearTimeout(timer);
  renderTable();
  renderControls();
  renderScore();
  renderCoach();
  renderHistory();
  save();
  if (state.phase === 'settle') {
    timer = setTimeout(() => {settle(state); redraw();}, 960);
  } else if (state.phase === 'bid' && state.turn !== 0) {
    timer = setTimeout(() => {
      const advice = estimate(state.hands[state.turn]);
      const triesNil = state.turn === 2 || state.difficulty !== 'casual';
      bid(state,state.turn,advice.nil && triesNil ? 0 : advice.bid);
      redraw();
    }, 370);
  } else if (state.phase === 'play' && state.turn !== 0) {
    timer = setTimeout(() => {
      const difficulty = state.turn === 2 ? 'balanced' : state.difficulty;
      play(state,state.turn,pick(state,state.turn,difficulty).card);
      redraw();
    }, 420);
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.bid !== undefined) {
    if (bid(state,0,Number(button.dataset.bid))) redraw();
    return;
  }
  if (button.dataset.card) {
    const card = button.dataset.card;
    const choice = pick(state,0);
    const fourth = state.trick.length === 3;
    if (play(state,0,card)) {
      if (fourth && choice.card !== card && !state.feedback &&
          /cheapest|partner|Nil|avoid a bag/.test(choice.reason)) {
        state.feedback = {...choice,trick:state.history.length};
      }
      hinted = false;
      redraw();
    }
    return;
  }
  const {action} = button.dataset;
  if (action === 'deal') {
    state = nextHand(state);
    hinted = false;
    redraw();
  }
  if (action === 'hint') {
    hinted = !hinted;
    renderControls();
    renderCoach();
    const container = button.closest('#mobile-hint') ? $('mobile-hint') : $('coach');
    container.querySelector('button')?.focus();
  }
  if (action === 'rules') $('rules').showModal();
  if (action === 'settings') {
    const form = $('settings-form');
    form.elements.namedItem('name').value = state.name;
    form.elements.difficulty.value = state.difficulty;
    form.elements.goal.value = state.goal;
    $('reset-confirmation').hidden = true;
    $('settings').showModal();
  }
  if (action === 'close') button.closest('dialog').close();
  if (action === 'reset') $('reset-confirmation').hidden = false;
  if (action === 'confirm-reset' || action === 'new-match') {
    state = startMatch(state.goal,state.difficulty,state.name);
    hinted = false;
    if ($('settings').open) $('settings').close();
    redraw();
  }
});
$('settings-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  state.name = data.get('name').trim();
  state.difficulty = data.get('difficulty');
  state.goal = Number(data.get('goal'));
  if (state.result) state.phase = Math.max(...state.scores) >= state.goal && state.scores[0] !== state.scores[1] ? 'complete' : 'review';
  $('settings').close();
  redraw();
});
$('coach-toggle').addEventListener('change', event => {
  coaching = event.target.checked;
  hinted = false;
  redraw();
});
redraw();
