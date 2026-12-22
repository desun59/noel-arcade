/* SNAKE — 24x24, cadeaux, 60 s */
(function () {
  const N = window.NOEL;
  const CELL = 20, COLS = 24, ROWS = 24;
  const W = COLS * CELL, H = ROWS * CELL;

  function create(canvas, ctx, api) {
    canvas.width = W; canvas.height = H;
    let snake, dir, pendingDir, speed, acc, food, foodCount, score, lives, remaining, finished, destroyed, freeze;
    const snow = Array.from({ length: 36 }, (_, i) => ({ x: (i * 167) % W, y: (i * 113) % H, s: i % 4 === 0 ? 2 : 1, v: 10 + (i % 5) * 6, ph: i }));

    function setDir(d) {
      // pas de demi-tour par rapport à la direction réellement en cours
      if (d[0] === -dir[0] && d[1] === -dir[1]) return;
      if (d[0] === dir[0] && d[1] === dir[1]) { pendingDir = null; return; }
      pendingDir = d;
    }

    const input = N.input(canvas, {
      onSwipe(d) {
        if (d === 'left') setDir([-1, 0]);
        else if (d === 'right') setDir([1, 0]);
        else if (d === 'up') setDir([0, -1]);
        else if (d === 'down') setDir([0, 1]);
      },
      onKey(k) {
        const kk = k.length === 1 ? k.toLowerCase() : k;
        if (kk === 'ArrowLeft' || kk === 'a' || kk === 'q') setDir([-1, 0]);
        else if (kk === 'ArrowRight' || kk === 'd') setDir([1, 0]);
        else if (kk === 'ArrowUp' || kk === 'w' || kk === 'z') setDir([0, -1]);
        else if (kk === 'ArrowDown' || kk === 's') setDir([0, 1]);
      },
    });

    function spawnFood() {
      const taken = new Set(snake.map(s => s.x + ',' + s.y));
      let x, y, guard = 0;
      do { x = N.rndInt(0, COLS - 1); y = N.rndInt(0, ROWS - 1); guard++; } while (taken.has(x + ',' + y) && guard < 500);
      foodCount++;
      food = { x, y, golden: foodCount % 5 === 0 };
    }

    function resetSnake() {
      snake = [{ x: 12, y: 12 }, { x: 11, y: 12 }, { x: 10, y: 12 }, { x: 9, y: 12 }];
      dir = [1, 0]; pendingDir = null; acc = 0;
      spawnFood();
    }

    function reset(full) {
      if (full) { score = 0; lives = 3; speed = 7.2; foodCount = 0; }
      resetSnake();
      freeze = 0;
      finished = false; destroyed = false;
    }

    function finish() {
      if (finished) return;
      finished = true;
      api.finish(score);
    }

    function die() {
      lives--;
      N.sfx('hit');
      freeze = 0.95;
      if (lives <= 0) { lives = 0; finish(); }
    }

    function step() {
      if (pendingDir) { dir = pendingDir; pendingDir = null; }
      const head = snake[0];
      const nx = head.x + dir[0], ny = head.y + dir[1];
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { die(); return; }
      const eating = food && nx === food.x && ny === food.y;
      const bodyLimit = eating ? snake.length : snake.length - 1;
      for (let i = 0; i < bodyLimit; i++) if (snake[i].x === nx && snake[i].y === ny) { die(); return; }
      snake.unshift({ x: nx, y: ny });
      if (eating) {
        score += food.golden ? 30 : 10;
        if (food.golden) N.sfx('bonus'); else N.sfx('eat');
        speed = Math.min(13, speed + (food.golden ? 0.25 : 0.12));
        spawnFood();
      } else {
        snake.pop();
      }
    }

    function update(dt) {
      remaining -= dt;
      if (remaining <= 0) { remaining = 0; finish(); return; }
      if (freeze > 0) { freeze -= dt; if (freeze <= 0 && lives > 0) resetSnake(); return; }
      // clavier
      const ax = input.axisX(), ay = input.axisY();
      if (ax && !ay) setDir([ax, 0]);
      else if (ay && !ax) setDir([0, ay]);
      acc += dt;
      const stepDur = 1 / speed;
      let guard = 0;
      while (acc >= stepDur && guard++ < 5) {
        acc -= stepDur;
        step();
        if (freeze > 0 || finished) break;
      }
    }

    function draw(t) {
      // fond
      ctx.fillStyle = '#050a12';
      ctx.fillRect(0, 0, W, H);
      // damier
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.018)'; ctx.fillRect(x * CELL, y * CELL, CELL, CELL); }
      }
      // neige
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      for (const s of snow) { const y = (s.y + t * s.v) % H; ctx.fillRect(s.x, y, s.s, s.s); }
      // bordure
      ctx.strokeStyle = '#1e3558'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

      // food
      if (food && freeze <= 0) {
        const cx = food.x * CELL + CELL / 2, cy = food.y * CELL + CELL / 2;
        if (food.golden) {
          ctx.fillStyle = 'rgba(255,204,77,.28)';
          ctx.beginPath(); ctx.arc(cx, cy, 12 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.fill();
        }
        N.gift(ctx, cx, cy, 17, food.golden ? '#ffcc4d' : '#ff3b5c', food.golden ? '#fff6c9' : '#ffcc4d');
      }
      // serpent
      const n = snake.length;
      for (let i = n - 1; i >= 0; i--) {
        const s = snake[i];
        const k = i / Math.max(1, n - 1);
        const x = s.x * CELL, y = s.y * CELL;
        if (i === 0) {
          ctx.fillStyle = '#b9ffd6';
          ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
          // yeux
          ctx.fillStyle = '#0b3a22';
          const ex = dir[0], ey = dir[1];
          const cx = x + CELL / 2, cy = y + CELL / 2;
          ctx.fillRect(cx + (ex ? ex * 3 : -5) - 2, cy + (ey ? ey * 3 : -5) - 4, 3, 3);
          ctx.fillRect(cx + (ex ? ex * 4 : 2) + 1, cy + (ey ? ey * 4 : 2) - 4, 3, 3);
        } else {
          const r = Math.round(54 + 60 * k), g = Math.round(224 - 90 * k), b = Math.round(122 - 40 * k);
          ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
          ctx.fillStyle = 'rgba(255,255,255,.12)';
          ctx.fillRect(x + 3, y + 3, CELL - 6, 3);
        }
      }
      if (freeze > 0 && Math.floor(t * 14) % 2 === 0) {
        N.text(ctx, 'AÏE !', W / 2, H / 2, 20, '#ff3b5c');
      }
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

  N.games.snk = { w: W, h: H, hint: 'Glisse le doigt pour tourner (ou flèches / ZQSD)', create };
})();
