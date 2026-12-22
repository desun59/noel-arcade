/* PAC-XMAS — labyrinthe 28x31, 4 fantômes, 60 s */
(function () {
  const N = window.NOEL;
  const TILE = 16;
  const COLS = 28, ROWS = 31;
  const MAZE = [
    "############################",
    "#............##............#",
    "#.####.#####.##.#####.####.#",
    "#o####.#####.##.#####.####o#",
    "#.####.#####.##.#####.####.#",
    "#..........................#",
    "#.####.##.########.##.####.#",
    "#.####.##.########.##.####.#",
    "#......##....##....##......#",
    "######.##### ## #####.######",
    "     #.##### ## #####.#     ",
    "     #.##          ##.#     ",
    "     #.## ###--### ##.#     ",
    "######.## #      # ##.######",
    "      .   #      #   .      ",
    "######.## #      # ##.######",
    "     #.## ######## ##.#     ",
    "     #.##          ##.#     ",
    "     #.## ######## ##.#     ",
    "######.## ######## ##.######",
    "#............##............#",
    "#.####.#####.##.#####.####.#",
    "#.####.#####.##.#####.####.#",
    "#o..##........P.......##..o#",
    "###.##.##.########.##.##.###",
    "###.##.##.########.##.##.###",
    "#......##....##....##......#",
    "#.##########.##.##########.#",
    "#.##########.##.##########.#",
    "#..........................#",
    "############################",
  ];

  const PAC_START = { x: 13, y: 23 };
  const FRUIT_TILE = { x: 13, y: 17 };
  const DOOR_TILE = { x: 13, y: 12 };
  const GHOST_COLORS = ['#ff3b5c', '#ff9ad6', '#4dd7ff', '#ffb34d'];
  const SCATTER = [{ x: 26, y: 1 }, { x: 1, y: 1 }, { x: 26, y: 29 }, { x: 1, y: 29 }];

  const wrapX = x => (x < 0 ? COLS - 1 : x >= COLS ? 0 : x);

  function create(canvas, ctx, api) {
    canvas.width = COLS * TILE;
    canvas.height = ROWS * TILE;
    const input = N.input(canvas, {
      onSwipe(dir) {
        if (dir === 'left') pac.want = [-1, 0];
        else if (dir === 'right') pac.want = [1, 0];
        else if (dir === 'up') pac.want = [0, -1];
        else if (dir === 'down') pac.want = [0, 1];
      },
      onKey(k) {
        const kk = k.length === 1 ? k.toLowerCase() : k;
        if (kk === 'ArrowLeft' || kk === 'a' || kk === 'q') pac.want = [-1, 0];
        else if (kk === 'ArrowRight' || kk === 'd') pac.want = [1, 0];
        else if (kk === 'ArrowUp' || kk === 'w' || kk === 'z') pac.want = [0, -1];
        else if (kk === 'ArrowDown' || kk === 's') pac.want = [0, 1];
      },
    });

    // ----- Grille -----
    let walls, doors, pellets, totalPellets;
    function resetMaze() {
      walls = []; doors = []; pellets = []; totalPellets = 0;
      for (let y = 0; y < ROWS; y++) {
        walls[y] = []; doors[y] = []; pellets[y] = [];
        for (let x = 0; x < COLS; x++) {
          const c = MAZE[y][x];
          walls[y][x] = c === '#';
          doors[y][x] = c === '-';
          pellets[y][x] = c === '.' ? 1 : c === 'o' ? 2 : 0;
          if (pellets[y][x]) totalPellets++;
        }
      }
    }
    const isWall = (x, y) => y < 0 || y >= ROWS || walls[y][wrapX(x)];
    const isDoor = (x, y) => y >= 0 && y < ROWS && doors[y][wrapX(x)];
    const canPac = (x, y) => !isWall(x, y) && !isDoor(x, y);
    const canGhost = (x, y) => !isWall(x, y);

    // distance à la porte pour les yeux (BFS)
    let doorDist;
    function buildDoorDist() {
      doorDist = Array.from({ length: ROWS }, () => new Array(COLS).fill(999));
      const q = [[DOOR_TILE.x, DOOR_TILE.y]];
      doorDist[DOOR_TILE.y][DOOR_TILE.x] = 0;
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[0, -1], [-1, 0], [0, 1], [1, 0]]) {
          const nx = wrapX(x + dx), ny = y + dy;
          if (ny < 0 || ny >= ROWS || walls[ny][nx]) continue;
          if (doorDist[ny][nx] > doorDist[y][x] + 1) {
            doorDist[ny][nx] = doorDist[y][x] + 1;
            q.push([nx, ny]);
          }
        }
      }
    }

    // ----- État -----
    let score, lives, remaining, finished, destroyed, elapsed, freeze, dying;
    let pac, ghosts, frightTimer, combo, scatterTimer, scatter, fruit, fruitTimer, pelletsEaten;
    const START_FRIGHT = 6.5;

    function resetActors(fullReset) {
      pac = { tx: PAC_START.x, ty: PAC_START.y, dx: -1, dy: 0, prog: 0, want: null, moving: false, mouth: 0 };
      ghosts = [];
      for (let i = 0; i < 4; i++) {
        ghosts.push({
          idx: i, tx: DOOR_TILE.x, ty: DOOR_TILE.y, dx: -1, dy: 0, prog: 0,
          released: false, releaseAt: elapsed + 1.2 + i * 1.8,
          frightened: false, mode: 'normal',
        });
      }
      frightTimer = 0; combo = 0;
      if (fullReset) { scatter = true; scatterTimer = 5; }
    }

    function reset() {
      resetMaze(); buildDoorDist();
      score = 0; lives = 3; elapsed = 0; freeze = 0; dying = 0;
      finished = false; destroyed = false;
      pelletsEaten = 0; fruit = null; fruitTimer = 0;
      resetActors(true);
      remaining = api.duration;
    }

    function addScore(n) { score += n; }

    function eatTile(tx, ty) {
      const p = pellets[ty][tx];
      if (!p) return;
      pellets[ty][tx] = 0;
      pelletsEaten++;
      if (p === 1) { addScore(10); if (pelletsEaten % 2 === 0) N.sfx('eat'); }
      else {
        addScore(50);
        N.sfx('power');
        frightTimer = START_FRIGHT; combo = 0;
        for (const g of ghosts) {
          if (g.released && g.mode !== 'eyes') {
            g.frightened = true;
            if (g.dx || g.dy) { g.dx *= -1; g.dy *= -1; g.prog = 1 - g.prog; }
          }
        }
      }
      if (pelletsEaten === 60 || pelletsEaten === 150) {
        fruit = { x: FRUIT_TILE.x, y: FRUIT_TILE.y }; fruitTimer = 9;
      }
    }

    function pacSpeed() { return 7.6; }
    function ghostSpeed(g) {
      if (g.mode === 'eyes') return 13;
      if (g.frightened) return 3.6;
      return 6.1;
    }

    function ghostWalk(g, x, y) {
      if (isWall(x, y)) return false;
      if (isDoor(x, y) && g.mode !== 'eyes') return false;
      return true;
    }

    function ghostTarget(g) {
      if (g.mode === 'eyes') return { x: DOOR_TILE.x, y: DOOR_TILE.y };
      if (scatter) return SCATTER[g.idx];
      if (g.idx === 0) return { x: pac.tx, y: pac.ty };
      if (g.idx === 1) return { x: pac.tx + pac.dx * 4, y: pac.ty + pac.dy * 4 };
      if (g.idx === 2) {
        const b = ghosts[0];
        return { x: pac.tx * 2 - b.tx + pac.dx * 2, y: pac.ty * 2 - b.ty + pac.dy * 2 };
      }
      const d = Math.hypot(pac.tx - g.tx, pac.ty - g.ty);
      return d > 6 ? { x: pac.tx, y: pac.ty } : SCATTER[3];
    }

    function ghostChoose(g) {
      const dirs = [[0, -1], [-1, 0], [0, 1], [1, 0]];
      const opts = [];
      for (const d of dirs) {
        if (d[0] === -g.dx && d[1] === -g.dy) continue;
        const nx = wrapX(g.tx + d[0]), ny = g.ty + d[1];
        if (ghostWalk(g, nx, ny)) opts.push(d);
      }
      if (!opts.length) {
        const rx = wrapX(g.tx - g.dx), ry = g.ty - g.dy;
        return ghostWalk(g, rx, ry) ? [-g.dx, -g.dy] : [0, 0];
      }
      if (g.mode === 'eyes') {
        let best = opts[0], bd = 1e9;
        for (const d of opts) {
          const nx = wrapX(g.tx + d[0]), ny = g.ty + d[1];
          const dd = doorDist[ny][nx];
          if (dd < bd) { bd = dd; best = d; }
        }
        return best;
      }
      if (g.frightened) return opts[N.rndInt(0, opts.length - 1)];
      const t = ghostTarget(g);
      let best = opts[0], bd = 1e18;
      for (const d of opts) {
        const nx = wrapX(g.tx + d[0]), ny = g.ty + d[1];
        const dd = (nx - t.x) * (nx - t.x) + (ny - t.y) * (ny - t.y);
        if (dd < bd - 0.001) { bd = dd; best = d; }
      }
      return best;
    }

    function ghostOnArrive(g) {
      if (g.mode === 'eyes' && g.tx === DOOR_TILE.x && g.ty === DOOR_TILE.y) {
        g.mode = 'normal'; g.frightened = false;
        g.tx = 13; g.ty = 11; g.dx = -1; g.dy = 0; g.prog = 0;
        return;
      }
      const d = ghostChoose(g);
      g.dx = d[0]; g.dy = d[1];
    }

    function updateGhost(g, dt) {
      if (!g.released) {
        if (elapsed >= g.releaseAt) {
          g.released = true;
          g.tx = DOOR_TILE.x; g.ty = DOOR_TILE.y + 1; g.dx = 0; g.dy = -1; g.prog = 0;
        }
        return;
      }
      const sp = ghostSpeed(g);
      g.prog += sp * dt;
      let guard = 0;
      while (g.prog >= 1 && guard++ < 10) {
        g.prog -= 1;
        g.tx = wrapX(g.tx + g.dx); g.ty += g.dy;
        ghostOnArrive(g);
      }
    }

    function updatePac(dt) {
      const ax = input.axisX(), ay = input.axisY();
      const p = pac;
      if (ax || ay) {
        if (ax && !ay) p.want = [ax, 0];
        else if (ay && !ax) p.want = [0, ay];
      }
      if (p.want && p.dx === -p.want[0] && p.dy === -p.want[1]) {
        p.dx = p.want[0]; p.dy = p.want[1]; p.prog = 1 - p.prog;
      }
      if (!p.dx && !p.dy && p.want) {
        if (canPac(p.tx + p.want[0], p.ty + p.want[1])) { p.dx = p.want[0]; p.dy = p.want[1]; p.prog = 0; }
      }
      if (p.dx || p.dy) {
        p.prog += pacSpeed() * dt;
        let guard = 0;
        while (p.prog >= 1 && guard++ < 10) {
          p.prog -= 1;
          p.tx = wrapX(p.tx + p.dx); p.ty += p.dy;
          eatTile(p.tx, p.ty);
          let ndx = p.dx, ndy = p.dy;
          if (p.want && canPac(p.tx + p.want[0], p.ty + p.want[1])) { ndx = p.want[0]; ndy = p.want[1]; }
          if (!canPac(p.tx + ndx, p.ty + ndy)) { p.dx = 0; p.dy = 0; p.prog = 0; break; }
          p.dx = ndx; p.dy = ndy;
        }
        p.mouth = (p.mouth + dt * 10) % (Math.PI * 2);
      }
    }

    function resetAfterDeath() {
      resetActors(false);
      pac.want = null;
    }

    function update(dt) {
      elapsed += dt;
      remaining -= dt;
      if (remaining <= 0) { remaining = 0; finish(); return; }
      if (dying > 0) {
        dying -= dt;
        if (dying <= 0) { dying = 0; finish(); }
        return;
      }
      if (freeze > 0) { freeze -= dt; return; }

      scatterTimer -= dt;
      if (scatterTimer <= 0) {
        scatter = !scatter;
        scatterTimer = scatter ? 4 : 18;
        for (const g of ghosts) if (g.released && g.mode === 'normal') { g.dx *= -1; g.dy *= -1; g.prog = 1 - g.prog; }
      }
      if (frightTimer > 0) {
        frightTimer -= dt;
        if (frightTimer <= 0) {
          frightTimer = 0; combo = 0;
          for (const g of ghosts) g.frightened = false;
        }
      }
      if (fruitTimer > 0) { fruitTimer -= dt; if (fruitTimer <= 0) fruit = null; }

      updatePac(dt);
      for (const g of ghosts) updateGhost(g, dt);

      // ramassage fruit
      if (fruit && pac.tx === fruit.x && pac.ty === fruit.y) {
        addScore(100); fruit = null; N.sfx('bonus');
      }

      // collisions
      const px = (pac.tx + pac.dx * pac.prog + 0.5) * TILE;
      const py = (pac.ty + pac.dy * pac.prog + 0.5) * TILE;
      for (const g of ghosts) {
        if (!g.released) continue;
        const gx = (g.tx + g.dx * g.prog + 0.5) * TILE;
        const gy = (g.ty + g.dy * g.prog + 0.5) * TILE;
        if (Math.hypot(px - gx, py - gy) > 9) continue;
        if (g.mode === 'eyes') continue;
        if (g.frightened) {
          addScore(200 * Math.pow(2, combo)); combo++;
          g.mode = 'eyes'; g.frightened = false;
          N.sfx('ghost');
        } else {
          lives--;
          N.sfx('hit');
          if (lives <= 0) { lives = 0; api.hud(score, lives); dying = 0.8; }
          else { freeze = 1.2; resetAfterDeath(); }
          break;
        }
      }
    }

    let raf = 0, last = 0;
    function finish() {
      if (finished) return;
      finished = true;
      api.finish(score);
    }

    // ----- Rendu -----
    function draw(t) {
      ctx.fillStyle = '#04060d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // murs
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (walls[y][x]) {
            const px = x * TILE, py = y * TILE;
            ctx.fillStyle = '#182ab0';
            ctx.fillRect(px, py, TILE, TILE);
            ctx.fillStyle = '#5c79ff';
            ctx.fillRect(px, py, TILE, 2);
            ctx.fillRect(px, py, 2, TILE);
            ctx.fillStyle = '#0b1570';
            ctx.fillRect(px, py + TILE - 2, TILE, 2);
            ctx.fillRect(px + TILE - 2, py, 2, TILE);
            ctx.fillStyle = '#0d1854';
            ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
          } else if (doors[y][x]) {
            ctx.fillStyle = '#ff9ad6';
            ctx.fillRect(x * TILE, y * TILE + TILE / 2 - 1, TILE, 2);
          }
        }
      }
      // pastilles
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const p = pellets[y][x];
          if (!p) continue;
          const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
          if (p === 1) {
            ctx.fillStyle = '#ffd9a8';
            ctx.fillRect(cx - 2, cy - 2, 4, 4);
          } else if (Math.sin(t * 8 + x) > -0.4) {
            ctx.fillStyle = '#ffe9c9';
            ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      // fruit
      if (fruit) N.gift(ctx, fruit.x * TILE + TILE / 2, fruit.y * TILE + TILE / 2, 13);

      // fantômes
      for (const g of ghosts) {
        let gx, gy, bodyColor;
        if (!g.released) {
          gx = (12.4 + g.idx * 1.35) * TILE; gy = 14.6 * TILE;
        } else {
          gx = (g.tx + g.dx * g.prog + 0.5) * TILE;
          gy = (g.ty + g.dy * g.prog + 0.5) * TILE;
        }
        if (g.mode === 'eyes') bodyColor = null;
        else if (g.frightened) bodyColor = (frightTimer < 2 && Math.sin(t * 18) > 0) ? '#e9f0ff' : '#2a3fd6';
        else bodyColor = GHOST_COLORS[g.idx];
        drawGhost(gx, gy, bodyColor, g.dx, g.dy, g.mode === 'eyes', g.frightened);
      }

      // pac
      const px = (pac.tx + pac.dx * pac.prog + 0.5) * TILE;
      const py = (pac.ty + pac.dy * pac.prog + 0.5) * TILE;
      const dead = dying > 0 && lives === 0;
      drawPac(px, py, t, dead);
    }

    function drawPac(px, py, t, dead) {
      let ang = 0;
      if (pac.dx === 1) ang = 0; else if (pac.dx === -1) ang = Math.PI;
      else if (pac.dy === 1) ang = Math.PI / 2; else if (pac.dy === -1) ang = -Math.PI / 2;
      const moving = !!(pac.dx || pac.dy);
      let mouth = moving ? 0.12 + 0.28 * Math.abs(Math.sin(pac.mouth)) : 0.06;
      if (dead) mouth = Math.min(Math.PI, 0.2 + (0.8 - dying) * 3.5);
      if (dead && Math.floor(t * 14) % 2 === 0) return;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 6.6, mouth, Math.PI * 2 - mouth);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawGhost(px, py, color, dx, dy, eyesOnly, frightened) {
      const r = 6.4;
      if (color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py - 1, r, Math.PI, 0);
        ctx.lineTo(px + r, py + r - 1);
        // bas ondulé
        const n = 3, w = (r * 2) / n;
        for (let i = 0; i < n; i++) {
          const x0 = px + r - i * w;
          const dir = i % 2 === 0 ? 1 : -1;
          ctx.lineTo(x0 - w / 2, py + r - 1 + dir * 2.6);
          ctx.lineTo(x0 - w, py + r - 1);
        }
        ctx.closePath();
        ctx.fill();
      }
      // yeux
      const ex = 2.4, ey = -1.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px - ex, py + ey, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + ex, py + ey, 2.5, 0, Math.PI * 2); ctx.fill();
      if (frightened && color) {
        ctx.fillStyle = '#ff3b5c';
        ctx.fillRect(px - ex - 1, py + ey - 1, 2, 2);
        ctx.fillRect(px + ex - 1, py + ey - 1, 2, 2);
        return;
      }
      ctx.fillStyle = '#1b2bff';
      const ox = dx * 1.2, oy = dy * 1.2;
      ctx.beginPath(); ctx.arc(px - ex + ox, py + ey + oy, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + ex + ox, py + ey + oy, 1.3, 0, Math.PI * 2); ctx.fill();
    }

    function frame(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      const t = now / 1000;
      if (!last) last = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (api.started && !api.paused && !finished) {
        update(dt);
        api.hud(score, lives);
        api.time(remaining);
      } else if (api.started && finished) {
        // rien
      }
      draw(t);
    }

    reset();
    api.hud(0, 3);
    raf = requestAnimationFrame(frame);

    return {
      destroy() { destroyed = true; cancelAnimationFrame(raf); input.destroy(); },
    };
  }

  N.games.pac = {
    w: COLS * TILE, h: ROWS * TILE,
    hint: 'Glisse le doigt pour tourner (ou flèches / ZQSD)',
    create,
  };
})();
