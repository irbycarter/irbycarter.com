export const field = { width: 960, height: 360, ground: 291, runnerX: 136, runnerWidth: 34 };

export function newRun() {
  return {
    phase: 'ready', distance: 0, height: 0, lift: 0,
    crates: [{ x: 760, width: 46, height: 39, color: 0 }],
    nextCrate: 1200,
  };
}

export function hop(run) {
  if (run.phase === 'ready') run.phase = 'running';
  if (run.phase === 'running' && run.height === 0 && run.lift === 0) run.lift = 710;
}

export function score(run) {
  return Math.floor(run.distance / 18);
}

export function advance(run, seconds, random = Math.random) {
  if (run.phase !== 'running' || seconds <= 0) return;

  const speed = Math.min(330 + run.distance / 46, 590);
  run.distance += speed * seconds;
  run.height = Math.max(0, run.height + run.lift * seconds - 950 * seconds * seconds);
  run.lift = run.height > 0 ? run.lift - 1900 * seconds : 0;

  if (run.nextCrate < run.distance + field.width + 100) {
    run.crates.push({
      x: run.nextCrate,
      width: 34 + Math.floor(random() * 28),
      height: 30 + Math.floor(random() * 24),
      color: Math.floor(random() * 3),
    });
    run.nextCrate += 355 + (speed - 330) * 0.55 + random() * 175;
  }

  while (run.crates[0]?.x + run.crates[0]?.width < run.distance) run.crates.shift();

  const left = run.distance + field.runnerX + 6;
  const right = run.distance + field.runnerX + field.runnerWidth - 4;
  const hit = run.crates.some(crate =>
    right > crate.x && left < crate.x + crate.width && run.height < crate.height - 4,
  );
  if (hit) run.phase = 'finished';
}
