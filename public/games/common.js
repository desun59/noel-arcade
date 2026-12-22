/* NOËL ARCADE — helpers communs aux jeux */
(function () {
  const NOEL = window.NOEL = window.NOEL || {};
  NOEL.games = NOEL.games || {};

  NOEL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  NOEL.rnd = (a, b) => a + Math.random() * (b - a);
  NOEL.rndInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  NOEL.rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ---------- Audio 8 bits ----------
  let actx = null;
  NOEL.initAudio = function () {
    if (actx) { try { actx.resume(); } catch (e) {} return; }
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
  };
  NOEL.beep = function (freq, dur, type, vol, slideTo) {
    if (!actx) return;
    try {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, actx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), actx.currentTime + dur);
      g.gain.setValueAtTime(vol == null ? 0.04 : vol, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur + 0.02);
    } catch (e) {}
  };
  NOEL.sfx = function (name) {
    switch (name) {
      case 'tick': NOEL.beep(440, 0.07, 'square', 0.05); break;
      case 'go': NOEL.beep(880, 0.22, 'square', 0.06, 1320); break;
      case 'eat': NOEL.beep(760, 0.045, 'square', 0.028); break;
      case 'power': NOEL.beep(300, 0.18, 'square', 0.05, 900); break;
      case 'ghost': NOEL.beep(220, 0.16, 'square', 0.06, 880); break;
      case 'brick': NOEL.beep(520, 0.04, 'square', 0.035); break;
      case 'paddle': NOEL.beep(330, 0.05, 'square', 0.035); break;
      case 'shoot': NOEL.beep(900, 0.04, 'square', 0.02, 400); break;
      case 'boom': NOEL.beep(160, 0.16, 'sawtooth', 0.05, 50); break;
      case 'hit': NOEL.beep(180, 0.3, 'sawtooth', 0.07, 60); break;
      case 'bonus': NOEL.beep(660, 0.1, 'square', 0.05, 1320); break;
      case 'win': NOEL.beep(660, 0.12, 'square', 0.06); setTimeout(() => NOEL.beep(880, 0.12, 'square', 0.06), 110); setTimeout(() => NOEL.beep(1320, 0.22, 'square', 0.06), 220); break;
      case 'lose': NOEL.beep(440, 0.2, 'sawtooth', 0.06, 110); break;
      default: break;
    }
  };

  // ---------- Texte canvas ----------
  NOEL.text = function (ctx, txt, x, y, size, color, align) {
    ctx.save();
    ctx.font = size + "px 'Press Start 2P', monospace";
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#fff';
    ctx.fillText(txt, x, y);
    ctx.restore();
  };

  // ---------- Entrées : clavier + tactile ----------
  NOEL.input = function (canvas, opts) {
    opts = opts || {};
    const keys = new Set();
    const norm = k => (k && k.length === 1 ? k.toLowerCase() : k);
    const kd = e => {
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === ' ') {
        if (e.target === document.body || e.target === canvas) e.preventDefault();
      }
      keys.add(norm(k));
      if (opts.onKey) opts.onKey(k);
    };
    const ku = e => keys.delete(norm(e.key));
    window.addEventListener('keydown', kd, { passive: false });
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', () => keys.clear());

    const toLocal = e => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return { x: 0, y: 0 };
      return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
    };
    let sw = null;
    const pd = e => {
      const p = toLocal(e);
      sw = { x: p.x, y: p.y, t: Date.now(), moved: false };
      if (opts.onPointerDown) opts.onPointerDown(p);
      if (opts.onPointerMove) opts.onPointerMove(p);
    };
    const pm = e => {
      if (!sw) return;
      const p = toLocal(e);
      if (Math.hypot(p.x - sw.x, p.y - sw.y) > 14) sw.moved = true;
      if (opts.onPointerMove) opts.onPointerMove(p);
    };
    const pu = e => {
      if (!sw) return;
      const p = toLocal(e);
      const dx = p.x - sw.x, dy = p.y - sw.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 26 && Date.now() - sw.t < 500) {
        if (opts.onTap) opts.onTap(p);
      } else if (opts.onSwipe) {
        if (Math.abs(dx) > Math.abs(dy)) opts.onSwipe(dx > 0 ? 'right' : 'left');
        else opts.onSwipe(dy > 0 ? 'down' : 'up');
      }
      sw = null;
    };
    const pc = () => { sw = null; };
    canvas.addEventListener('pointerdown', pd);
    canvas.addEventListener('pointermove', pm);
    canvas.addEventListener('pointerup', pu);
    canvas.addEventListener('pointercancel', pc);

    return {
      keys,
      axisX() {
        const l = keys.has('ArrowLeft') || keys.has('a') || keys.has('q');
        const r = keys.has('ArrowRight') || keys.has('d');
        return (l ? -1 : 0) + (r ? 1 : 0);
      },
      axisY() {
        const u = keys.has('ArrowUp') || keys.has('w') || keys.has('z');
        const d = keys.has('ArrowDown') || keys.has('s');
        return (u ? -1 : 0) + (d ? 1 : 0);
      },
      destroy() {
        window.removeEventListener('keydown', kd);
        window.removeEventListener('keyup', ku);
        canvas.removeEventListener('pointerdown', pd);
        canvas.removeEventListener('pointermove', pm);
        canvas.removeEventListener('pointerup', pu);
        canvas.removeEventListener('pointercancel', pc);
      },
    };
  };

  // ---------- Dessin pixel ----------
  NOEL.gift = function (ctx, cx, cy, s, c1, c2) {
    // cadeau pixel 8 bits centré en (cx, cy), taille s
    const u = s / 8;
    ctx.fillStyle = c1 || '#ff3b5c';
    ctx.fillRect(cx - 4 * u, cy - 2 * u, 8 * u, 6 * u);
    ctx.fillRect(cx - 4.5 * u, cy - 3 * u, 9 * u, 1.6 * u);
    ctx.fillStyle = c2 || '#ffcc4d';
    ctx.fillRect(cx - 0.75 * u, cy - 3 * u, 1.5 * u, 7 * u);
    ctx.fillRect(cx - 4.5 * u, cy - 2.4 * u, 9 * u, 1.2 * u);
    ctx.fillRect(cx - 2.2 * u, cy - 4.4 * u, 2 * u, 1.6 * u);
    ctx.fillRect(cx + 0.2 * u, cy - 4.4 * u, 2 * u, 1.6 * u);
  };
})();
