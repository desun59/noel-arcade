/* INVADERS — Space Invaders 8 bits, 60 s */
(function () {
  const N = window.NOEL;
  const W = 480, H = 540;
  const COLS_I = 8, ROWS_I = 5;
  const CELL = 48, SPR_W = 22, SPR_H = 16;
  const X0 = 48, Y0 = 78, ROW_GAP = 34;
  const PLAYER_W = 39, PLAYER_H = 24, PLAYER_Y = 496;

  const SPRITES = [
    [ // row 0 — 30 pts
      "...#...#...",
      "....#.#....",
      "...#####...",
      "..#.###.#..",
      ".#########.",
      "##.#####.##",
      "##.#...#.##",
      "...##.##...",
    ],
    [ // rows 1-2 — 20 pts
      ".#.....#.",
      "..##.##..",
      ".#######.",
      "##.###.##",
      "#########",
      "#.#####.#",
      "..#...#..",
      ".#.....#.",
    ],
    [ // rows 3-4 — 10 pts
      "..#####..",
      ".#######.",
      "##.###.##",
      "#########",
      "#.##.##.#",
      "..#####..",
      ".#.#.#.#.",
      "#.......#",
    ],
  ];
  const PLAYER_SPR = [
    "......#......",
    ".....###.....",
    ".....###.....",
    ".###########.",
    "#############",
    "#############",
    "#############",
    "##.#######.##",
  ];

  function create(canvas, ctx, api) {
    canvas.width = W; canvas.height = H;
    let invaders, fleetX, fleetDir, fleetDrop, stepTimer, stepInterval, kills;
    let player, bullets, bombs, particles, ufo;
    let score, lives, wave, remaining, finished, destroyed, fireCd, bombCd, invuln, startedAt;
    const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 197 + 53) % W, y: (i * 89 + 17) % (H - 90), s: i % 3 === 0 ? 2 : 1, tw: (i * 0.7) % 6 }));

    let playerTarget = null;
    const input = N.input(canvas, {
      onPointerMove(p) { playerTarget = p.x; },
      onPointerDown(p) { playerTarget = p.x; },
      onKey(k) { if (k === ' ') fire(); },
    });

    function spawnWave(first) {
      invaders = [];
      for (let r = 0; r < ROWS_I; r++) {
        for (let c = 0; c < COLS_I; c++) {
          invaders.push({
            row: r, col: c, alive: true,
            type: r === 0 ? 0 : r <= 2 ? 1 : 2,
            pts: r === 0 ? 30 : r <= 2 ? 20 : 10,
            color: r === 0 ? '#ff3b5c' : r <= 2 ? '#ffd23f' : '#36e07a',
          });
        }
      }
      fleetX = 0; fleetDir = 1; fleetDrop = 0; kills = 0;
      stepInterval = 520; stepTimer = 0;
      bullets = []; bombs = [];
    }

    function reset(full) {
      if (full) { score = 0; lives = 3; wave = 1; }
      player = { x: W / 2, y: PLAYER_Y, invuln: 0 };
      playerTarget = null;
      particles = [];
      ufo = null;
      fireCd = 0; bombCd = 1;
      spawnWave(full);
      finished = false; destroyed = false;
    }

    function invRect(inv) {
      return {
        x: X0 + inv.col * CELL + (CELL - SPR_W) / 2 + fleetX,
        y: Y0 + inv.row * ROW_GAP + fleetDrop,
        w: SPR_W, h: SPR_H,
      };
    }

    function fire() {
      if (finished || bullets.length >= 2 || fireCd > 0) return;
      bullets.push({ x: player.x, y: player.y - PLAYER_H - 2, w: 4, h: 11, vy: -600 });
      fireCd = 0.16;
      N.sfx('shoot');
    }

    function boom(x, y, color, n) {
      for (let i = 0; i < (n || 14); i++) {
        const a = N.rnd(0, Math.PI * 2), sp = N.rnd(30, 130);
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: N.rnd(0.25, 0.6), max: 0.6, color: color || '#ffd23f', s: N.rndInt(2, 4) });
      }
    }

    function dropBomb() {
      const alive = invaders.filter(i => i.alive);
      if (!alive.length) return;
      // privilégie les lignes du bas
      alive.sort((a, b) => b.row - a.row);
      const inv = alive[N.rndInt(0, Math.min(3, alive.length - 1))] || alive[0];
      const rc = invRect(inv);
      bombs.push({ x: rc.x + rc.w / 2, y: rc.y + rc.h, w: 4, h: 11, vy: 205 + wave * 14 });
    }

    function hitPlayer() {
      if (player.invuln > 0 || finished) return;
      lives--;
      N.sfx('boom');
      boom(player.x, player.y - 10, '#4dd7ff', 22);
      bombs = [];
      if (lives <= 0) { lives = 0; finish(); return; }
      player.invuln = 1.6;
      player.x = W / 2;
    }

    function finish() {
      if (finished) return;
      finished = true;
      api.finish(score);
    }

    function update(dt) {
      remaining -= dt;
      if (remaining <= 0) { remaining = 0; finish(); return; }
      const spd = remaining < 10 ? 2 : 1; // accélère le rythme sur la fin ? non : garde 1

      // joueur
      const ax = input.axisX();
      if (ax) { player.x += ax * 340 * dt; playerTarget = null; }
      else if (playerTarget != null) {
        player.x += (playerTarget - player.x) * Math.min(1, dt * 20);
        if (Math.abs(playerTarget - player.x) < 1) playerTarget = null;
      }
      player.x = N.clamp(player.x, PLAYER_W / 2 + 4, W - PLAYER_W / 2 - 4);

      // tirs auto
      fireCd -= dt;
      if (fireCd <= 0) fire();
      if (input.keys.has(' ')) fire();

      // pas des envahisseurs
      stepTimer -= dt;
      if (stepTimer <= 0) {
        const alive = invaders.filter(i => i.alive);
        if (alive.length) {
          let minX = 1e9, maxX = -1e9;
          for (const inv of alive) { const r = invRect(inv); minX = Math.min(minX, r.x); maxX = Math.max(maxX, r.x + r.w); }
          const stepX = 9 * fleetDir;
          if (maxX + stepX > W - 12 || minX + stepX < 12) {
            fleetDir *= -1;
            fleetDrop += 16;
          } else {
            fleetX += stepX;
          }
        }
        stepInterval = Math.max(95, 520 - kills * 13 - (wave - 1) * 55);
        stepTimer = stepInterval / 1000;
      }
      // les envahisseurs débordent en bas ?
      const aliveNow = invaders.filter(i => i.alive);
      if (aliveNow.length) {
        const lowest = Math.max(...aliveNow.map(i => invRect(i).y + SPR_H));
        if (lowest > 462) {
          N.sfx('hit');
          lives--;
          if (lives <= 0) { lives = 0; finish(); return; }
          fleetDrop = 0; fleetX = 0; fleetDir = 1;
        }
      }

      // balles du joueur
      for (const b of bullets) {
        b.y += b.vy * dt;
        if (b.y < 34) { b.dead = true; continue; }
        // soucoupe
        if (ufo && b.x >= ufo.x && b.x <= ufo.x + 38 && b.y <= ufo.y + 14 && b.y >= ufo.y) {
          score += 150; b.dead = true; boom(ufo.x + 19, ufo.y + 7, '#ff7ad9', 20); ufo = null; N.sfx('bonus'); continue;
        }
        for (const inv of invaders) {
          if (!inv.alive) continue;
          const r = invRect(inv);
          if (b.x >= r.x && b.x <= r.x + r.w && b.y <= r.y + r.h && b.y >= r.y) {
            inv.alive = false; kills++; b.dead = true;
            score += inv.pts;
            boom(r.x + r.w / 2, r.y + r.h / 2, inv.color, 10);
            N.sfx('boom');
            break;
          }
        }
      }
      bullets = bullets.filter(b => !b.dead);

      // bombes
      bombCd -= dt;
      if (bombCd <= 0) { dropBomb(); bombCd = N.rnd(0.55, 1.25); }
      const pl = { x: player.x - PLAYER_W / 2, y: player.y - PLAYER_H, w: PLAYER_W, h: PLAYER_H };
      for (const b of bombs) {
        b.y += b.vy * dt;
        if (b.y > H + 10) { b.dead = true; continue; }
        const br = { x: b.x - 4, y: b.y, w: 8, h: 10 };
        if (br.x < pl.x + pl.w && br.x + br.w > pl.x && br.y < pl.y + pl.h && br.y + br.h > pl.y) {
          b.dead = true;
          hitPlayer();
        }
      }
      bombs = bombs.filter(b => !b.dead);
      if (player.invuln > 0) player.invuln -= dt;

      // vague suivante
      if (invaders.every(i => !i.alive)) {
        wave++; score += 400; N.sfx('bonus');
        spawnWave(false);
        stepInterval = Math.max(95, 520 - (wave - 1) * 55);
      }

      // soucoupe
      if (!ufo) {
        if (!ufo && Math.random() < dt * 0.09) ufo = { x: -40, y: 42, dir: Math.random() < 0.5 ? 1 : -1 };
      } else {
        ufo.x += ufo.dir * 95 * dt;
        if (ufo.x > W + 40 || ufo.x < -50) ufo = null;
      }

      // particules
      for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 150 * dt; p.life -= dt; }
      particles = particles.filter(p => p.life > 0);
    }

    function drawSprite(pat, x, y, s, color) {
      ctx.fillStyle = color;
      for (let r = 0; r < pat.length; r++) {
        const row = pat[r];
        for (let c = 0; c < row.length; c++) if (row[c] === '#') ctx.fillRect(x + c * s, y + r * s, s, s);
      }
    }

    function draw(t) {
      ctx.fillStyle = '#04060d';
      ctx.fillRect(0, 0, W, H);
      // étoiles
      for (const st of stars) {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.12 + 0.16 * Math.abs(Math.sin(t * 0.7 + st.tw))) + ')';
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }
      // ligne de sol
      ctx.fillStyle = '#1b7a46';
      ctx.fillRect(0, H - 12, W, 2);

      // envahisseurs
      for (const inv of invaders) {
        if (!inv.alive) continue;
        const r = invRect(inv);
        const spw = SPRITES[inv.type][0].length * 2;
        drawSprite(SPRITES[inv.type], Math.round(r.x + (SPR_W - spw) / 2), Math.round(r.y), 2, inv.color);
      }
      // soucoupe
      if (ufo) {
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(ufo.x + 8, ufo.y + 4, 22, 6);
        ctx.fillRect(ufo.x + 16, ufo.y, 6, 4);
        ctx.fillStyle = '#ffe14d';
        for (let i = 0; i < 3; i++) ctx.fillRect(ufo.x + 11 + i * 8, ufo.y + 6, 3, 2);
      }
      // balles / bombes
      for (const b of bullets) { ctx.fillStyle = '#e9f7ff'; ctx.fillRect(b.x - 2, b.y, 4, 11); }
      for (const b of bombs) {
        ctx.fillStyle = '#ff3b5c';
        ctx.fillRect(b.x - 2, b.y, 4, 5);
        ctx.fillRect(b.x - 4, b.y + 4, 8, 3);
        ctx.fillRect(b.x - 2, b.y + 7, 4, 4);
      }
      // joueur
      if (!(player.invuln > 0 && Math.floor(t * 16) % 2 === 0)) {
        drawSprite(PLAYER_SPR, Math.round(player.x - PLAYER_W / 2), Math.round(player.y - PLAYER_H), 3, '#4dd7ff');
      }
      // particules
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.s, p.s);
      }
      ctx.globalAlpha = 1;
      // vague
      N.text(ctx, 'VAGUE ' + wave, W - 10, 22, 8, '#3f5478', 'right');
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

  N.games.inv = { w: W, h: H, hint: 'Glisse le doigt pour viser — tir automatique', create };
})();
