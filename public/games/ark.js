/* ARKANOÏD — casse-briques 8 bits, 60 s */
(function () {
  const N = window.NOEL;
  const W = 480, H = 600;
  const BRICK_COLS = 10, BRICK_W = 42, BRICK_H = 18, GAP_X = 4, GAP_Y = 5, MARGIN_X = 12, TOP = 70;
  const ROW_POINTS = [50, 40, 30, 25, 20, 10];
  const ROW_COLORS = ['#ff3b5c', '#ff8a3b', '#ffd23f', '#36e07a', '#4dd7ff', '#b38cff'];
  const PADDLE_Y = 560, PADDLE_H = 12, PADDLE_W = 86;
  const BALL_R = 5.5;

  function create(canvas, ctx, api) {
    canvas.width = W; canvas.height = H;
    let paddle = { x: (W - PADDLE_W) / 2, w: PADDLE_W, targetX: null };
    let balls = [], bricks = [], capsules = [];
    let score, lives, remaining, finished, destroyed, level;
    let baseSpeed, launchTimer, wideTimer, slowTimer;

    const input = N.input(canvas, {
      onPointerMove(p) { paddle.targetX = p.x; },
      onPointerDown(p) { paddle.targetX = p.x; launch(); },
      onTap() { launch(); },
      onKey(k) { if (k === ' ') launch(); },
    });

    function buildBricks() {
      bricks = [];
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < BRICK_COLS; c++) {
          bricks.push({
            x: MARGIN_X + c * (BRICK_W + GAP_X),
            y: TOP + r * (BRICK_H + GAP_Y),
            w: BRICK_W, h: BRICK_H, alive: true,
            pts: ROW_POINTS[r], color: ROW_COLORS[r], row: r,
          });
        }
      }
    }

    function newBall(x, y, vx, vy, stuck) {
      return { x, y, vx: vx || 0, vy: vy || 0, r: BALL_R, stuck: !!stuck };
    }

    function resetBalls() {
      balls = [newBall(paddle.x + paddle.w / 2, PADDLE_Y - BALL_R - 1, 0, 0, true)];
      launchTimer = 1.4;
    }

    function reset(full) {
      if (full) {
        score = 0; lives = 3; level = 1; baseSpeed = 330;
        buildBricks();
      }
      paddle.w = PADDLE_W;
      paddle.x = (W - PADDLE_W) / 2;
      paddle.targetX = null;
      capsules = [];
      wideTimer = 0; slowTimer = 0;
      resetBalls();
      finished = false; destroyed = false;
    }

    function launch() {
      for (const b of balls) {
        if (b.stuck) {
          b.stuck = false;
          const ang = N.rnd(-0.6, 0.6);
          const sp = baseSpeed;
          b.vx = Math.sin(ang) * sp;
          b.vy = -Math.cos(ang) * sp;
          N.sfx('paddle');
        }
      }
    }

    function ballSpeed() { return baseSpeed * (slowTimer > 0 ? 0.68 : 1); }

    function speedBallsTo(sp) {
      for (const b of balls) {
        const s = Math.hypot(b.vx, b.vy) || 1;
        b.vx = (b.vx / s) * sp; b.vy = (b.vy / s) * sp;
      }
    }

    function loseLife() {
      lives--;
      N.sfx('hit');
      if (lives <= 0) { lives = 0; finish(); return; }
      resetBalls();
      wideTimer = 0; slowTimer = 0; paddle.w = PADDLE_W;
      capsules = [];
    }

    function finish() {
      if (finished) return;
      finished = true;
      api.finish(score);
    }

    function hitBrick(b, ball) {
      const overlapLeft = ball.x + ball.r - b.x;
      const overlapRight = b.x + b.w - (ball.x - ball.r);
      const overlapTop = ball.y + ball.r - b.y;
      const overlapBottom = b.y + b.h - (ball.y - ball.r);
      const minX = Math.min(overlapLeft, overlapRight);
      const minY = Math.min(overlapTop, overlapBottom);
      if (minX < minY) {
        ball.vx *= -1;
        ball.x += overlapLeft < overlapRight ? -minX : minX;
      } else {
        ball.vy *= -1;
        ball.y += overlapTop < overlapBottom ? -minY : minY;
      }
      b.alive = false;
      score += b.pts;
      N.sfx('brick');
      baseSpeed = Math.min(540, baseSpeed + 1.4);
      // capsule
      if (Math.random() < 0.11) {
        const types = ['wide', 'multi', 'slow', 'points'];
        capsules.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 26, h: 16, vy: 125, type: types[N.rndInt(0, types.length - 1)] });
      }
      if (bricks.every(x => !x.alive)) {
        level++;
        score += 300;
        baseSpeed = Math.min(560, baseSpeed + 18);
        N.sfx('bonus');
        buildBricks();
        capsules = [];
        resetBalls();
      }
    }

    function applyCapsule(c) {
      if (c.type === 'wide') { paddle.w = 140; wideTimer = 9; N.sfx('bonus'); }
      else if (c.type === 'slow') { slowTimer = 8; N.sfx('bonus'); }
      else if (c.type === 'points') { score += 150; N.sfx('bonus'); }
      else if (c.type === 'multi') {
        N.sfx('bonus');
        const src = balls.slice(0, 3);
        for (const b of src) {
          if (b.stuck) continue;
          const sp = Math.hypot(b.vx, b.vy) || ballSpeed();
          for (const a of [-0.5, 0.5]) {
            const ang = Math.atan2(b.vy, b.vx) + a;
            balls.push(newBall(b.x, b.y, Math.cos(ang) * sp, Math.sin(ang) * sp, false));
          }
        }
      }
    }

    function stepBall(ball, dt) {
      if (ball.stuck) {
        ball.x = paddle.x + paddle.w / 2;
        ball.y = PADDLE_Y - BALL_R - 1;
        return;
      }
      const sp = Math.hypot(ball.vx, ball.vy) || 1;
      const steps = Math.max(1, Math.ceil((sp * dt) / 3));
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        ball.x += ball.vx * sdt;
        ball.y += ball.vy * sdt;
        // murs
        if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
        if (ball.x + ball.r > W) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
        if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
        // briques
        for (const b of bricks) {
          if (!b.alive) continue;
          if (ball.x + ball.r < b.x || ball.x - ball.r > b.x + b.w || ball.y + ball.r < b.y || ball.y - ball.r > b.y + b.h) continue;
          hitBrick(b, ball);
          break;
        }
        // raquette
        if (ball.vy > 0 && ball.y + ball.r >= PADDLE_Y && ball.y - ball.r <= PADDLE_Y + PADDLE_H && ball.x + ball.r >= paddle.x && ball.x - ball.r <= paddle.x + paddle.w) {
          const rel = N.clamp((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
          const ang = rel * 1.05;
          const spd = Math.min(560, Math.max(ballSpeed(), sp * 1.005));
          ball.vx = Math.sin(ang) * spd;
          ball.vy = -Math.cos(ang) * spd;
          ball.y = PADDLE_Y - ball.r - 0.1;
          N.sfx('paddle');
        }
        if (ball.y - ball.r > H + 10) { ball.dead = true; break; }
      }
    }

    function update(dt) {
      remaining -= dt;
      if (remaining <= 0) { remaining = 0; finish(); return; }

      // raquette
      const ax = input.axisX();
      if (ax) { paddle.x += ax * 640 * dt; paddle.targetX = null; }
      else if (paddle.targetX != null) {
        paddle.x += (paddle.targetX - (paddle.x + paddle.w / 2)) * Math.min(1, dt * 22);
        if (Math.abs(paddle.x + paddle.w / 2 - paddle.targetX) < 1) paddle.targetX = null;
      }
      paddle.x = N.clamp(paddle.x, 0, W - paddle.w);
      if (wideTimer > 0) { wideTimer -= dt; if (wideTimer <= 0) paddle.w = PADDLE_W; }
      if (slowTimer > 0) slowTimer -= dt;
      // vitesse cohérente avec slow
      const want = ballSpeed();
      for (const b of balls) {
        if (b.stuck) continue;
        const s = Math.hypot(b.vx, b.vy) || 1;
        if (Math.abs(s - want) > 1) { b.vx = (b.vx / s) * want; b.vy = (b.vy / s) * want; }
      }
      if (launchTimer > 0) { launchTimer -= dt; if (launchTimer <= 0) launch(); }

      for (const b of balls) stepBall(b, dt);
      balls = balls.filter(b => !b.dead);
      if (!balls.length) { loseLife(); if (finished) return; }

      // capsules
      for (const c of capsules) {
        c.y += c.vy * dt;
        if (c.y > PADDLE_Y && c.y < PADDLE_Y + PADDLE_H + 10 && c.x > paddle.x - 10 && c.x < paddle.x + paddle.w + 10) {
          c.dead = true; applyCapsule(c);
        }
        if (c.y > H + 20) c.dead = true;
      }
      capsules = capsules.filter(c => !c.dead);
    }

    // ----- Rendu -----
    function draw(t) {
      // fond
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050912');
      g.addColorStop(1, '#0a1122');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // étoiles
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = 0; i < 26; i++) {
        const sx = (i * 173 + 37) % W, sy = (i * 97 + 11) % (H - 120);
        ctx.fillRect(sx, sy, 2, 2);
      }
      // briques
      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.fillRect(b.x, b.y, b.w, 2);
        ctx.fillStyle = 'rgba(0,0,0,.28)';
        ctx.fillRect(b.x, b.y + b.h - 2, b.w, 2);
      }
      // capsules
      for (const c of capsules) {
        const col = c.type === 'wide' ? '#36e07a' : c.type === 'multi' ? '#4dd7ff' : c.type === 'slow' ? '#b38cff' : '#ffd23f';
        N.gift(ctx, c.x, c.y, 15, col, '#fff');
      }
      // raquette
      ctx.fillStyle = '#36e07a';
      ctx.fillRect(paddle.x, PADDLE_Y, paddle.w, PADDLE_H);
      ctx.fillStyle = '#8affc0';
      ctx.fillRect(paddle.x, PADDLE_Y, paddle.w, 3);
      ctx.fillStyle = '#117a45';
      ctx.fillRect(paddle.x, PADDLE_Y + PADDLE_H - 2, paddle.w, 2);
      // balles
      for (const b of balls) {
        ctx.fillStyle = '#fff6c9';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,214,77,.35)';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 3, 0, Math.PI * 2); ctx.fill();
      }
      // niveau
      N.text(ctx, 'NIV ' + level, W - 10, 26, 8, '#3f5478', 'right');
    }

    let raf = 0, last = 0;
    function frame(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      if (!last) last = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (api.started && !api.paused && !finished) {
        update(dt);
        api.hud(score, lives);
        api.time(remaining);
      }
      draw(now / 1000);
    }

    remaining = api.duration;
    reset(true);
    api.hud(0, 3);
    raf = requestAnimationFrame(frame);

    return { destroy() { destroyed = true; cancelAnimationFrame(raf); input.destroy(); } };
  }

  N.games.ark = { w: W, h: H, hint: 'Glisse le doigt pour bouger la raquette · toucher = lancer', create };
})();
