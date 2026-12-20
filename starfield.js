(() => {
  const canvas = document.getElementById('field');
  const context = canvas.getContext('2d');
  if (!context) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const slate = '#5c6672';
  const gold = '#c9820b';
  let width, height, stars, frame, meteor, nextMeteor;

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

  function draw(time) {
    context.clearRect(0, 0, width, height);
    const animateStars = !motion.matches;

    for (const star of stars) {
      const twinkling = animateStars && star.twinkles;
      const pulse = twinkling ? ((1 + Math.sin(time / star.period + star.phase)) / 2) ** 3 : 0;
      const { x, y } = star;
      context.fillStyle = star.color;

      if (pulse > 0.1) {
        context.globalAlpha = (pulse - 0.1) * 0.55;
        context.beginPath();
        sparklePath(x, y, 3 + 6 * pulse);
        context.fill();
      }

      const base = twinkling ? star.brightness * 0.74 : star.brightness;
      const size = star.size * (1 + 0.55 * pulse);
      context.globalAlpha = base + (0.96 - base) * pulse;
      context.beginPath();
      if (star.sparkle) {
        sparklePath(x, y, size);
      } else {
        context.arc(x, y, size, 0, Math.PI * 2);
      }
      context.fill();
    }
    context.globalAlpha = 1;

    if (!meteor) return;
    const progress = (time - meteor.start) / 1250;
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
        twinkles: Math.random() < 0.25,
        period: 450 + Math.random() * 650,
        phase: Math.random() * Math.PI * 2,
        sparkle,
      };
    });

    meteor = null;
    draw(performance.now());
  }

  function animate(time) {
    if (motion.matches) {
      meteor = null;
      draw(time);
      return;
    }
    if (time >= nextMeteor) {
      meteor = {
        start: time,
        x: width * (0.06 + Math.random() * 0.27),
        y: height * (0.07 + Math.random() * 0.36),
        dx: width * (0.64 + Math.random() * 0.23),
        dy: Math.min(height * 0.35, width * 0.42),
      };
      nextMeteor = time + 5250 + Math.random() * 4000;
    }
    if (meteor && time - meteor.start >= 1250) meteor = null;
    draw(time);
    frame = requestAnimationFrame(animate);
  }

  function updateMotion() {
    cancelAnimationFrame(frame);
    meteor = null;
    draw(performance.now());
    if (!motion.matches) {
      nextMeteor = performance.now() + 1750;
      frame = requestAnimationFrame(animate);
    }
  }

  window.addEventListener('resize', resize);
  motion.addEventListener('change', updateMotion);
  resize();
  updateMotion();
})();
