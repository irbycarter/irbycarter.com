import { advance, field, hop, newRun, score } from './engine.js?v=2';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const jumpButton = document.querySelector('#jump');
const scoreReadout = document.querySelector('#score');
const bestReadout = document.querySelector('#best');
const message = document.querySelector('#message');
const scoreKey = 'irby-arcade-harbor-hop-best';
const zombieColors = ['#9fbe68', '#77ba91', '#91ac80'];
const buildings = [
  [0, 92, 47], [39, 68, 83], [107, 105, 62], [191, 85, 49], [250, 72, 104],
  [318, 110, 63], [407, 63, 95], [483, 86, 67], [568, 92, 43], [651, 94, 83],
  [741, 73, 50], [814, 66, 105], [878, 82, 61],
];
let run = newRun();
let previousFrame;
let best = 0;

try {
  const saved = Number(localStorage.getItem(scoreKey));
  if (Number.isSafeInteger(saved) && saved > 0) best = saved;
} catch {}
bestReadout.textContent = best;

const sky = ctx.createLinearGradient(0, 0, 0, field.ground);
sky.addColorStop(0, '#261d42');
sky.addColorStop(1, '#885273');

function box(color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function city() {
  box(sky, 0, 0, field.width, field.ground);
  for (const [x, y] of [[73, 59], [191, 84], [358, 46], [510, 107], [854, 68], [892, 130]]) {
    box('#e6c2bc', x, y, 3, 3);
  }

  box('#ffda9e', 710, 41, 62, 88);
  box('#ffda9e', 699, 49, 84, 72);
  box('#ffda9e', 691, 60, 100, 50);
  box('#e7ad8e', 705, 91, 20, 7);
  box('#e7ad8e', 752, 58, 17, 9);
  box('#e7ad8e', 738, 106, 13, 7);

  box('#403450', 0, 256, field.width, 35);
  const skylineShift = Math.round(run.distance * 0.12) % field.width;
  ctx.save();
  ctx.translate(-skylineShift, 0);
  for (const offset of [0, field.width]) {
    for (const [left, width, height] of buildings) {
      const x = left + offset;
      const roof = 256 - height;
      box('#403450', x, roof, width, height);
      box('#403450', x + 7, roof - 7, width - 14, 7);
      for (let windowX = x + 12; windowX < x + width - 8; windowX += 19) {
        box('#a27389', windowX, roof + 14, 5, 9);
        box('#64506c', windowX, roof + 31, 5, 9);
      }
    }
  }
  ctx.restore();

  box('#cf967f', 0, field.ground, field.width, 6);
  box('#4e3d59', 0, field.ground + 6, field.width, 11);
  box('#30283c', 0, field.ground + 17, field.width, field.height - field.ground - 17);
  const roadShift = Math.round(run.distance) % 112;
  for (let x = -112; x < field.width; x += 112) {
    box('#8a686e', x - roadShift, 330, 51, 3);
  }
}

function drawZombies() {
  for (const zombie of run.zombies) {
    const x = Math.round(zombie.x - run.distance);
    if (x > field.width) continue;
    const y = field.ground - zombie.height;
    const skin = zombieColors[zombie.color];
    const gait = Math.round(Math.sin(run.distance / 15 + zombie.x) * 3);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(zombie.width / 40, zombie.height / 44);

    box('#292037', 14, 26, 20, 9);
    box('#292037', 15 + gait, 33, 7, 11);
    box('#292037', 27 - gait, 32, 7, 12);
    box('#80608b', 13, 18, 23, 13);
    box('#644c76', 29, 18, 7, 13);
    box('#292037', 13, 0, 23, 19);
    box(skin, 15, 3, 18, 15);
    box('#605373', 27, 3, 6, 5);
    box('#292037', 17, 8, 4, 4);
    box('#292037', 23, 8, 4, 4);
    box('#524559', 18, 15, 7, 2);
    box('#292037', 0, 21, 20, 8);
    box(skin, 0, 22, 8, 5);
    box('#98759d', 8, 22, 12, 5);
    ctx.restore();
  }
}

function drawRunner() {
  const { runnerX: x, ground, runnerWidth } = field;
  const y = ground - 68 - Math.round(run.height);
  const airborne = run.height > 0;
  const stride = run.phase === 'running' && !airborne ? Math.round(Math.sin(run.distance / 9) * 5) : 0;
  const ink = '#211a31';
  const skin = '#82442d';
  const lightSkin = '#b8754d';

  box('#241d35a0', x - 5, ground - 2, runnerWidth + 9, 2);
  ctx.save();
  ctx.translate(x, y);

  // Tuck the lead leg while jumping. Keep the sword outside the collision box.
  const backFoot = 10 + stride;
  const frontFoot = airborne ? 30 : 23 - stride;
  const frontY = airborne ? 56 : 63;
  box(ink, 11, 48, 18, 9);
  box('#3a2b52', 11, 54, 9, 9);
  box('#3a2b52', backFoot, 59, 9, 7);
  box(ink, backFoot - 1, 64, 13, 4);
  box('#55416d', 22, 52, 10, 7);
  box('#55416d', frontFoot, frontY - 3, 9, 7);
  box(ink, frontFoot - 1, frontY + 1, 14, 4);

  // Shoulders, jacket, and the arm carrying the hilt.
  box(ink, 9, 28, 27, 23);
  box('#318b83', 11, 30, 23, 19);
  box('#65b9a5', 22, 30, 11, 10);
  box('#2e595f', 11, 42, 23, 7);
  box('#dfb367', 26, 45, 7, 3);
  box(ink, 26, 36, 19, 9);
  box('#65b9a5', 26, 36, 9, 7);
  box(lightSkin, 35, 37, 10, 6);

  // The blade and crossguard read at the small in-game scale.
  box('#d6a85f', 42, 29, 5, 14);
  box('#fbd58c', 38, 31, 14, 4);
  box('#476071', 44, 11, 7, 20);
  box('#cfebdf', 46, 11, 4, 18);
  box('#cfebdf', 48, 7, 5, 10);
  box('#f7f7ec', 50, 4, 3, 7);

  // Locs trail behind the head in separate, stepped strands.
  box(ink, 7, 9, 26, 18);
  box(ink, 5, 14, 9, 22);
  box(ink, 1, 20, 7, 13);
  box(ink, 0, 30, 5, 5);
  box(ink, 6, 34, 6, 5);
  box(ink, 13, 21, 6, 15);
  box('#53384a', 4, 21, 3, 10);
  box('#53384a', 9, 18, 3, 15);
  box('#53384a', 14, 16, 3, 10);
  box(skin, 17, 16, 16, 13);
  box(lightSkin, 26, 16, 8, 11);
  box(lightSkin, 32, 20, 4, 4);
  box(skin, 20, 26, 7, 5);
  box(ink, 29, 18, 3, 3);
  box('#ed8a78', 13, 12, 20, 4);
  box('#eac479', 17, 23, 3, 5);

  ctx.restore();
}

function draw() {
  city();
  drawZombies();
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
