(() => {
  const canvas = document.getElementById('field');
  const context = canvas.getContext('2d');
  if (!context) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const textElements = document.querySelectorAll('header a, main :is(h1, h2, h3, p, .job-when, .links a, .readout span), footer span');
  const textRange = document.createRange();
  const textPadding = 40;
  const slate = '#5c6672';
  const gold = '#c9820b';
  const meteorRate = 1.5;
  const meteorDuration = 1250 / meteorRate;
  let width, height, stars, goldenStar, frame, meteor, nextMeteor, previousTime;
  let meteorCount = 0;
  let textPositionDirty = true;

  function sparklePath(x, y, size) {
    const inset = size * 0.24;
    const arm = size * 0.8;
    context.moveTo(x, y - size);
    context.lineTo(x + inset, y - inset);
    context.lineTo(x + arm, y);
    context.lineTo(x + inset, y + inset);
    context.lineTo(x, y + size);
    context.lineTo(x - inset, y + inset);
    context.lineTo(x - arm, y);
    context.lineTo(x - inset, y - inset);
    context.closePath();
  }

  function markTextPosition() {
    textPositionDirty = true;
  }

  function updateTextProximity() {
    const visibleText = [];
    for (const element of textElements) {
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || bounds.bottom < -textPadding || bounds.top > height + textPadding) continue;
      textRange.selectNodeContents(element);
      visibleText.push(...textRange.getClientRects());
    }

    for (const star of [...stars.filter(star => star.twinkles), goldenStar]) {
      star.nearText = visibleText.some(rect =>
        star.x >= rect.left - textPadding && star.x <= rect.right + textPadding &&
        star.y >= rect.top - textPadding && star.y <= rect.bottom + textPadding,
      );
    }
    textPositionDirty = false;
  }

  function flicker(star, elapsed) {
    const period = star.period * (star.nearText ? 2.5 : 1);
    star.phase = (star.phase + elapsed / period) % 1;
    const beat = star.phase;
    const flash = Math.max(0, 1 - Math.abs(beat - 0.24) / 0.095);
    const echo = Math.max(0, 1 - Math.abs(beat - 0.44) / 0.075) * 0.77;
    return Math.max(flash, echo);
  }

  function draw(time) {
    context.clearRect(0, 0, width, height);
    const animateStars = !motion.matches;
    const elapsed = previousTime === undefined ? 0 : Math.max(0, Math.min(time - previousTime, 100));
    previousTime = time;
    if (animateStars && textPositionDirty) updateTextProximity();

    for (const star of stars) {
      const twinkling = animateStars && star.twinkles;
      const pulse = twinkling ? flicker(star, elapsed) : 0;
      const { x, y } = star;
      context.fillStyle = star.color;

      if (pulse > 0.1) {
        context.globalAlpha = (pulse - 0.1) * 0.75;
        context.beginPath();
        sparklePath(x, y, 4 + 9 * pulse);
        context.fill();
      }

      const base = twinkling ? star.brightness * 0.4 : star.brightness;
      const size = star.size * (1 + 0.8 * pulse);
      context.globalAlpha = base + (1 - base) * pulse;
      context.beginPath();
      if (star.sparkle) {
        sparklePath(x, y, size);
      } else {
        context.arc(x, y, size, 0, Math.PI * 2);
      }
      context.fill();
    }
    const goldPulse = animateStars ? flicker(goldenStar, elapsed) : 0;
    const { x: goldX, y: goldY, size: goldSize, glow } = goldenStar;
    context.globalAlpha = animateStars ? 0.52 + 0.48 * goldPulse : 1;
    context.fillStyle = glow;
    context.fillRect(goldX - 2 * goldSize, goldY - 2 * goldSize, 4 * goldSize, 4 * goldSize);
    context.fillStyle = gold;
    context.beginPath();
    sparklePath(goldX, goldY, goldSize * (1 + 0.4 * goldPulse));
    context.fill();
    context.globalAlpha = 1;

    if (!meteor) return;
    const progress = (time - meteor.start) / meteorDuration;
    const x = meteor.x + meteor.dx * progress;
    const y = meteor.y + meteor.dy * progress;
    const tail = Math.min(progress, 0.19);
    const tailX = x - meteor.dx * tail;
    const tailY = y - meteor.dy * tail;
    const trail = context.createLinearGradient(tailX, tailY, x, y);
    trail.addColorStop(0, '#c9820b00');
    trail.addColorStop(1, gold);

    context.globalAlpha = Math.sin(progress * Math.PI) * 0.85;
    context.strokeStyle = trail;
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(tailX, tailY);
    context.lineTo(x, y);
    context.stroke();
    context.fillStyle = gold;
    context.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
    context.globalAlpha = 1;
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    // Jitter each cell so the sky has space between stars without a visible grid.
    const columns = Math.min(22, Math.max(4, Math.round(width / 88)));
    const rows = Math.min(12, Math.max(4, Math.round(height / 91)));
    stars = Array.from({ length: columns * rows }, (_, index) => {
      const sparkle = Math.random() < 0.22;
      return {
        x: (index % columns + 0.12 + Math.random() * 0.76) * width / columns,
        y: (Math.floor(index / columns) + 0.12 + Math.random() * 0.76) * height / rows,
        size: sparkle ? 2.8 + Math.random() * 2.2 : 0.55 + Math.random() * 0.85,
        color: Math.random() < (sparkle ? 0.48 : 0.16) ? gold : slate,
        brightness: sparkle ? 0.42 + Math.random() * 0.22 : 0.22 + Math.random() * 0.22,
        twinkles: Math.random() < 0.125,
        period: 14500 + Math.random() * 15500,
        phase: Math.random(),
        sparkle,
      };
    });

    const x = width * 0.89;
    const y = height * 0.81;
    const size = Math.min(18, width * 0.04);
    const glow = context.createRadialGradient(x, y, 0, x, y, 2 * size);
    glow.addColorStop(0, '#e6a62b70');
    glow.addColorStop(1, '#e6a62b00');
    goldenStar = { x, y, size, glow, period: 22000, phase: 0.18 };

    meteor = null;
    markTextPosition();
    draw(performance.now());
  }

  function animate(time) {
    if (motion.matches) {
      meteor = null;
      draw(time);
      return;
    }
    if (time >= nextMeteor) {
      const direction = meteorCount % 2 === 0 ? 1 : -1;
      const edge = 0.04 + Math.random() * 0.15;
      meteor = {
        start: time,
        x: width * (direction > 0 ? edge : 1 - edge),
        y: height * (0.14 + (meteorCount % 3) * 0.22 + Math.random() * 0.12),
        dx: width * (0.64 + Math.random() * 0.23) * direction,
        dy: Math.min(height * 0.24, width * 0.3) * (Math.random() * 1.5 - 0.5),
      };
      meteorCount++;
      nextMeteor = time + (5250 + Math.random() * 4000) / meteorRate;
    }
    if (meteor && time - meteor.start >= meteorDuration) meteor = null;
    draw(time);
    frame = requestAnimationFrame(animate);
  }

  function updateMotion() {
    cancelAnimationFrame(frame);
    meteor = null;
    previousTime = undefined;
    draw(performance.now());
    if (!motion.matches) {
      nextMeteor = performance.now() + 1750 / meteorRate;
      frame = requestAnimationFrame(animate);
    }
  }

  window.addEventListener('resize', resize);
  window.addEventListener('scroll', markTextPosition, { passive: true });
  document.addEventListener('transitionend', event => {
    if (event.propertyName === 'transform' && event.target.classList.contains('rise')) markTextPosition();
  });
  document.fonts.ready.then(markTextPosition);
  motion.addEventListener('change', updateMotion);
  resize();
  updateMotion();
})();
