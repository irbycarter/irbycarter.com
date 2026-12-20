import { advance, field, hop, newRun, score } from './engine.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const jumpButton = document.querySelector('#jump');
const scoreReadout = document.querySelector('#score');
const bestReadout = document.querySelector('#best');
const message = document.querySelector('#message');
const scoreKey = 'irby-arcade-harbor-hop-best';
const crateColors = ['#c65f47', '#438d83', '#7260a1'];
let run = newRun();
let previousFrame;
let best = 0;

try {
  const saved = Number(localStorage.getItem(scoreKey));
  if (Number.isSafeInteger(saved) && saved > 0) best = saved;
} catch {}
bestReadout.textContent = best;

const sky = ctx.createLinearGradient(0, 0, 0, field.ground);
sky.addColorStop(0, '#40335f');
sky.addColorStop(1, '#c77d93');

function box(color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function circle(color, x, y, radius) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

function mountains() {
  ctx.fillStyle = '#635689';
  ctx.beginPath();
  ctx.moveTo(0, 219);
  for (const [x, y] of [[100, 162], [176, 185], [290, 107], [334, 139], [368, 126],
    [457, 186], [541, 154], [642, 206], [747, 172], [867, 199], [960, 152], [960, 236], [0, 236]]) {
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function harbor() {
  box(sky, 0, 0, field.width, field.ground);
  box('#ffb772', 700, 51, 60, 80);
  box('#ffb772', 692, 61, 76, 60);
  box('#ffb772', 684, 73, 92, 36);
  mountains();
  box('#397d84', 0, 226, field.width, 65);

  const waterShift = (run.distance * 0.11) % 110;
  for (let x = -110; x < field.width + 110; x += 110) {
    box('#70c4b9', x - waterShift, 245, 53, 2);
    box('#70c4b9', x - waterShift + 38, 266, 38, 2);
  }

  ctx.strokeStyle = '#332c4d';
  ctx.lineWidth = 4;
  for (const x of [606, 683, 798]) {
    ctx.beginPath();
    ctx.moveTo(x - 16, 226);
    ctx.lineTo(x, 158);
    ctx.lineTo(x + 65, 151);
    ctx.moveTo(x, 158);
    ctx.lineTo(x + 9, 226);
    ctx.moveTo(x + 52, 152);
    ctx.lineTo(x + 52, 196);
    ctx.stroke();
  }

  box('#e3ac76', 0, field.ground, field.width, 10);
  box('#85566a', 0, field.ground + 10, field.width, field.height - field.ground - 10);
  const boardShift = run.distance % 102;
  for (let x = -102; x < field.width + 102; x += 102) {
    box('#563c59', x - boardShift, field.ground + 13, 2, 31);
    box('#bb817e', x - boardShift + 13, field.ground + 23, 38, 2);
  }
  box('#45344f', 0, field.height - 18, field.width, 18);
}

function drawCrates() {
  for (const crate of run.crates) {
    const x = crate.x - run.distance;
    if (x > field.width) continue;
    const y = field.ground - crate.height;
    box('#243532', x, y, crate.width, crate.height);
    box(crateColors[crate.color], x + 3, y + 3, crate.width - 6, crate.height - 6);
    box('#f3d59a', x + 7, y + 7, crate.width - 14, 3);
    for (let offset = 10; offset < crate.width - 5; offset += 11) {
      box('#25332d55', x + offset, y + 14, 2, crate.height - 19);
    }
  }
}

function drawRunner() {
  const x = field.runnerX;
  const ground = field.ground;
  const y = ground - 52 - run.height;
  const stride = run.phase === 'running' && run.height === 0 ? Math.sin(run.distance / 9) * 6 : 0;
  box('#514a3f55', x - 5, ground - 2, field.runnerWidth + 9, 2);

  ctx.strokeStyle = '#213436';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x + 15, y + 31);
  ctx.lineTo(x + 12 + stride, y + 47);
  ctx.lineTo(x + 18 + stride, y + 48);
  ctx.moveTo(x + 23, y + 30);
  ctx.lineTo(x + 25 - stride, y + 47);
  ctx.lineTo(x + 31 - stride, y + 48);
  ctx.stroke();

  box('#6e4437', x + 1, y + 19, 12, 16);
  box('#d29a37', x + 8, y + 17, 21, 22);
  box('#f7c960', x + 15, y + 17, 16, 18);
  circle('#e1a63f', x + 22, y + 12, 12);
  circle('#714737', x + 27, y + 13, 7);
  box('#fbce67', x + 12, y + 7, 25, 4);
}

function draw() {
  harbor();
  drawCrates();
  drawRunner();
}

function frame(now) {
  if (previousFrame !== undefined) advance(run, Math.min((now - previousFrame) / 1000, 0.04));
  previousFrame = now;
  const current = score(run);
  scoreReadout.textContent = current;
  draw();

  if (run.phase === 'running') {
    requestAnimationFrame(frame);
    return;
  }

  if (current > best) {
    best = current;
    bestReadout.textContent = best;
    try { localStorage.setItem(scoreKey, String(best)); } catch {}
  }
  jumpButton.textContent = 'Play again';
  message.textContent = `Run over. Score ${current}.`;
}

function jump() {
  if (run.phase === 'finished') run = newRun();
  const starting = run.phase === 'ready';
  hop(run);
  if (starting) {
    previousFrame = undefined;
    jumpButton.textContent = 'Jump';
    message.textContent = '';
    requestAnimationFrame(frame);
  }
}

jumpButton.addEventListener('click', jump);
canvas.addEventListener('click', jump);
window.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.target instanceof Element && event.target.closest('a')) return;
  event.preventDefault();
  if (!event.repeat) jump();
});
draw();
