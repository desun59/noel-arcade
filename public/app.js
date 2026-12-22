/* NOËL ARCADE — logique côté joueur */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtEur = n => {
    const r = Math.round(n * 100) / 100;
    return r.toLocaleString('fr-FR', { minimumFractionDigits: Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const app = { data: null, me: null, view: 'join', game: null, es: null };
  const LS_KEY = 'noel_arcade_player_v1';

  async function api(path, body) {
    const opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const r = await fetch(path, opts);
    let data = null;
    try { data = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((data && data.error) || ('Erreur ' + r.status));
    return data;
  }

  function loadMe() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveMe(m) {
    if (m) localStorage.setItem(LS_KEY, JSON.stringify(m));
    else localStorage.removeItem(LS_KEY);
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // ---------- Rendu ----------
  function setScreen(name) {
    $('screen-join').classList.toggle('active', name === 'join');
    $('screen-lobby').classList.toggle('active', name === 'lobby');
  }

  function render() {
    if (!app.data) return;
    const c = app.data.config;
    $('brandTitle').textContent = c.title || 'NOËL ARCADE';
    $('potBadge').textContent = 'CAGNOTTE ' + Math.round(c.pot) + ' €';
    if (app.view === 'game') return;
    if (!app.me) { app.view = 'join'; setScreen('join'); return; }
    app.view = 'lobby';
    setScreen('lobby');
    renderLobby();
  }

  function payoutNote(d) {
    const c = d.config;
    const pot = Math.round(c.pot);
    if (c.payoutMode === 'envelopes') {
      const per = c.envelopePerGame != null ? c.envelopePerGame : Math.round(pot / Math.max(1, c.games.length));
      return '💰 ' + pot + ' € en jeu : le meilleur score de chaque épreuve remporte son enveloppe de ' + per + ' € (partagée en cas d\'égalité).';
    }
    if (c.payoutMode === 'podium') {
      const p = (c.podium || []).map((v, i) => v + ' € au ' + (i + 1) + (i === 0 ? 'er' : 'e')).join(', ');
      return '💰 ' + pot + ' € en jeu : ' + p + '.';
    }
    return '💰 ' + pot + ' € répartis au prorata des points.';
  }

  function renderBoard(players, games, myId) {
    let h = '<div class="board">';
    h += '<div class="board-row head"><div>#</div><div>JOUEUR</div>' +
      games.map(g => '<div class="c">' + esc(g.id.toUpperCase()) + '</div>').join('') +
      '<div class="c">TOTAL</div><div class="c">DUE</div></div>';
    if (!players.length) {
      h += '<div class="empty">Personne pour l\'instant… Sois le premier à jouer !</div>';
    }
    for (const p of players) {
      h += '<div class="board-row' + (p.id === myId ? ' me' : '') + '">';
      h += '<div class="rk' + (p.rank <= 3 ? ' r' + p.rank : '') + '">' + p.rank + '</div>';
      h += '<div class="nm">' + esc(p.name) + (p.id === myId ? '<span class="you">TOI</span>' : '') + '</div>';
      for (const g of games) {
        const pt = p.points[g.id] || 0;
        h += '<div class="c' + (pt ? '' : ' zero') + '">' + (p.scores[g.id] != null ? pt : '·') + '</div>';
      }
      h += '<div class="c tot">' + p.total + '</div>';
      h += '<div class="c gain' + (p.gain ? '' : ' zero') + '">' + (p.gain ? fmtEur(p.gain) : '—') + '</div>';
      h += '</div>';
    }
    h += '</div>';
    return h;
  }

  function renderLobby() {
    const d = app.data;
    const games = d.config.games;
    const players = d.players;
    const meP = players.find(p => p.id === app.me.id);
    if (!meP) return;
    const closed = d.config.status !== 'open';
    const n = players.length;

    let html = '';
    if (closed) html += '<div class="msg err" style="margin-bottom:12px">⏸ TOURNOI EN PAUSE — l\'organisateur va reprendre la partie.</div>';
    if (meP.played >= games.filter(g => g.enabled).length && meP.played > 0) {
      html += '<div class="msg ok" style="margin-bottom:12px">🏆 Toutes tes épreuves sont jouées. Croise les doigts !</div>';
    }

    html += '<div class="player-head">' +
      '<div><div class="name pixel">SALUT ' + esc(meP.name).toUpperCase() + '</div>' +
      '<div class="sub">#' + meP.rank + ' / ' + n + ' · ' + meP.played + '/' + games.length + ' ÉPREUVES</div></div>' +
      '<div class="player-score"><div class="big">' + meP.total + '</div><div class="pts">POINTS / ' + games.length * 100 + '</div>' +
      '<div class="gain">' + (meP.gain > 0 ? '💰 ' + fmtEur(meP.gain) : '—') + '</div></div></div>' +
      '<div style="text-align:right;margin-top:8px"><button class="mini" id="btnSwitch" style="font-family:\'Press Start 2P\', monospace;font-size:7px;padding:7px 8px;border-radius:6px;border:2px solid var(--line);background:transparent;color:var(--dim);cursor:pointer">CHANGER DE JOUEUR</button></div>';

    html += '<div class="section-title pixel">TES ÉPREUVES</div><div class="games-grid">';
    for (const g of games) {
      const sc = meP.scores[g.id];
      const done = sc != null;
      const disabled = done || closed || !g.enabled;
      html += '<button class="game-card' + (done ? ' done' : '') + '" data-game="' + g.id + '"' + (disabled ? ' disabled' : '') + '>' +
        '<div class="top"><span class="emoji">' + g.emoji + '</span><span class="gname">' + esc(g.name) + '</span></div>' +
        '<div class="gdesc">' + esc(g.tagline) + '</div>' +
        (done
          ? '<div class="result"><span>SCORE <span class="val">' + sc + '</span></span><span class="pt">' + meP.points[g.id] + ' PTS</span></div>'
          : '<div class="meta"><span>' + g.duration + ' S · OBJ. ' + g.target + '</span><span class="go">' + (closed ? 'EN PAUSE' : (g.enabled ? 'JOUER ▸' : 'OFF')) + '</span></div>') +
        '</button>';
    }
    html += '</div>';
    html += '<div class="note">' + payoutNote(d) + '</div>';

    html += '<div class="section-title pixel">CLASSEMENT LIVE</div>' + renderBoard(players, games, app.me.id);
    html += '<div class="note" style="text-align:center">Mis à jour en direct · ' + n + ' joueur' + (n > 1 ? 's' : '') + '</div>';

    $('lobbyContent').innerHTML = html;

    const sw = $('btnSwitch');
    if (sw) sw.addEventListener('click', () => { app.me = null; saveMe(null); app.view = 'join'; $('joinMsg').textContent = ''; $('nameInput').value = ''; render(); });

    $('lobbyContent').querySelectorAll('.game-card').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const gdef = app.data.config.games.find(g => g.id === btn.getAttribute('data-game'));
        if (gdef) startGame(gdef);
      });
    });
  }

  // ---------- Jeu ----------
  function showOverlay(html) {
    const ov = $('gameOverlay');
    ov.innerHTML = html;
    ov.classList.remove('hidden');
  }
  function hideOverlay() {
    const ov = $('gameOverlay');
    ov.classList.add('hidden');
    ov.innerHTML = '';
  }

  function makeGameApi(g) {
    return {
      duration: g.duration,
      get started() { return g.started && !g.finished; },
      get paused() { return g.paused || g.finished; },
      hud(score, lives) {
        g.score = score; g.lives = lives;
        const key = score + '|' + lives;
        if (key === g.lastHud) return;
        g.lastHud = key;
        $('hudScore').textContent = score;
        const h = Math.max(0, Math.min(3, lives | 0));
        $('hudLives').textContent = '♥'.repeat(h) + '♡'.repeat(3 - h);
      },
      time(left) {
        g.timeLeft = left;
        const r = Math.ceil(left);
        if (r !== g.lastTime) {
          g.lastTime = r;
          $('hudTime').textContent = r;
          $('timerBar').firstElementChild.style.width = Math.max(0, Math.min(100, (left / g.duration) * 100)) + '%';
          $('timerBar').classList.toggle('low', left <= 10);
        }
      },
      finish(score) { onGameFinish(g, score); },
    };
  }

  function startGame(gdef) {
    if (app.game) return;
    const mod = window.NOEL.games[gdef.id];
    if (!mod) { toast('Jeu indisponible'); return; }
    window.NOEL.initAudio();

    const canvas = $('gameCanvas');
    const frame = $('gameFrame');
    canvas.width = mod.w; canvas.height = mod.h;
    frame.style.setProperty('--arw', mod.w);
    frame.style.setProperty('--arh', mod.h);
    frame.style.setProperty('--ar', (mod.w / mod.h).toFixed(4));

    $('gameTitle').textContent = gdef.emoji + ' ' + gdef.name;
    $('gameHint').textContent = mod.hint;
    $('hudScore').textContent = '0';
    $('hudLives').textContent = '♥♥♥';
    $('hudTime').textContent = gdef.duration;
    $('timerBar').classList.remove('low');
    $('timerBar').firstElementChild.style.width = '100%';

    $('screen-game').classList.add('active');
    document.body.style.overflow = 'hidden';

    const g = {
      def: gdef, mod, canvas, ctx: canvas.getContext('2d'),
      duration: gdef.duration, score: 0, lives: 3, timeLeft: gdef.duration,
      started: false, paused: false, finished: false, submitting: false,
      lastHud: '', lastTime: -1, controller: null,
    };
    app.game = g;
    app.view = 'game';

    showOverlay('<div class="mid">' + esc(gdef.emoji + ' ' + gdef.name) + '</div><div class="small">' + esc(mod.hint) + '</div>');
    g.controller = mod.create(canvas, g.ctx, makeGameApi(g));
    setTimeout(() => { if (app.game === g) runCountdown(g); }, 1100);
  }

  async function runCountdown(g) {
    const seq = ['3', '2', '1', 'GO !'];
    for (const t of seq) {
      if (app.game !== g) return;
      showOverlay('<div class="big"' + (t === 'GO !' ? ' style="color:#36e07a"' : '') + '>' + t + '</div><div class="small">' + esc(g.def.name) + '</div>');
      window.NOEL.sfx(t === 'GO !' ? 'go' : 'tick');
      await sleep(t === 'GO !' ? 420 : 520);
    }
    if (app.game !== g) return;
    hideOverlay();
    g.started = true;
  }

  function onGameFinish(g, raw) {
    if (g.finished) return;
    g.finished = true;
    g.started = false;
    g.rawScore = Math.max(0, Math.floor(Number(raw) || 0));
    submitRun(g);
  }

  async function submitRun(g) {
    if (g.submitting) return;
    g.submitting = true;
    showOverlay('<div class="mid">ENVOI DU SCORE…</div>');
    const gid = g.def.id, raw = g.rawScore;
    try {
      const duration = Math.max(0, g.duration - g.timeLeft);
      const res = await api('api/score', { playerId: app.me.id, token: app.me.token, game: gid, score: raw, duration });
      g.submitting = false;
      app.data = await api('api/state');
      const meP = app.data.players.find(p => p.id === app.me.id);
      const pts = meP ? meP.points[gid] : 0;
      const total = meP ? meP.total : 0;
      const rank = meP ? meP.rank : '?';
      const n = app.data.players.length;
      const gainTxt = meP && meP.gain > 0 ? ' Gain actuel : ' + fmtEur(meP.gain) + '.' : '';
      showOverlay(
        '<div class="mid" style="color:#36e07a">ÉPREUVE TERMINÉE !</div>' +
        '<div class="result-stats">' +
          '<div class="st"><div class="lb">SCORE</div><div class="vl gold">' + raw + '</div></div>' +
          '<div class="st"><div class="lb">POINTS</div><div class="vl green">' + pts + '/100</div></div>' +
          '<div class="st"><div class="lb">TOTAL</div><div class="vl">' + total + '</div></div>' +
        '</div>' +
        '<div class="small">' + rank + (rank === 1 ? 'er' : 'e') + ' sur ' + n + '.' + gainTxt + '</div>' +
        '<button class="btn" id="btnBackLobby">RETOUR AU LOBBY</button>'
      );
      $('btnBackLobby').addEventListener('click', closeGame);
      render();
    } catch (e) {
      g.submitting = false;
      showOverlay(
        '<div class="mid" style="color:#ff3b5c">SCORE NON ENREGISTRÉ</div>' +
        '<div class="small">' + esc(e.message || 'Erreur réseau') + '</div>' +
        '<div class="row"><button class="btn small" id="btnRetry">RÉESSAYER</button><button class="btn ghost" id="btnBackLobby">RETOUR</button></div>'
      );
      $('btnRetry').addEventListener('click', () => submitRun(g));
      $('btnBackLobby').addEventListener('click', closeGame);
    }
  }

  function closeGame() {
    if (app.game) {
      try { app.game.controller && app.game.controller.destroy && app.game.controller.destroy(); } catch (e) {}
      app.game = null;
    }
    hideOverlay();
    $('screen-game').classList.remove('active');
    document.body.style.overflow = '';
    app.view = 'lobby';
    setScreen('lobby');
    if (app.data) renderLobby();
  }

  function togglePause(force) {
    const g = app.game;
    if (!g || g.finished || !g.started) return;
    g.paused = force != null ? force : !g.paused;
    if (g.paused) {
      showOverlay('<div class="big" style="font-size:32px">PAUSE</div><div class="small">Temps figé. Reprends quand tu veux.</div><button class="btn" id="btnResume">REPRENDRE</button>');
      $('btnResume').addEventListener('click', () => togglePause(false));
    } else {
      hideOverlay();
    }
  }

  // ---------- Événements ----------
  function bindEvents() {
    $('joinForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('nameInput').value.trim().replace(/\s+/g, ' ');
      if (name.length < 2) { $('joinMsg').className = 'msg err'; $('joinMsg').textContent = 'Prénom trop court (2 lettres min).'; return; }
      submitJoin(name, false);
    });

    $('btnPause').addEventListener('click', () => togglePause());
    $('btnQuit').addEventListener('click', () => {
      const g = app.game;
      if (!g || g.finished) return;
      if (!g.started) { closeGame(); return; }
      g.paused = true;
      showOverlay(
        '<div class="mid">ABANDONNER ?</div>' +
        '<div class="small">Ton essai sera perdu : le score actuel (' + g.score + ') sera enregistré.</div>' +
        '<div class="row"><button class="btn red small" id="btnConfirmQuit">ABANDONNER</button><button class="btn ghost" id="btnContinue">CONTINUER</button></div>'
      );
      $('btnContinue').addEventListener('click', () => { g.paused = false; hideOverlay(); });
      $('btnConfirmQuit').addEventListener('click', () => { if (g.finished) return; g.paused = false; onGameFinish(g, g.score); });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && app.game && app.game.started && !app.game.finished && !app.game.paused) togglePause(true);
    });
  }

  async function submitJoin(name, reclaim) {
    const msg = $('joinMsg');
    window.NOEL.initAudio();
    $('joinBtn').disabled = true;
    msg.className = 'msg'; msg.textContent = reclaim ? 'Reprise de ta partie…' : 'Connexion au tournoi…';
    try {
      const res = await api('api/join', reclaim ? { name, reclaim: true } : { name });
      app.me = { id: res.player.id, token: res.player.token, name: res.player.name };
      saveMe(app.me);
      app.data = await api('api/state');
      render();
    } catch (err) {
      msg.className = 'msg err';
      if (!reclaim && /déjà inscrit/i.test(err.message || '')) {
        msg.innerHTML = esc(err.message) + ' <button class="mini" id="btnReclaim" style="margin-top:8px">C\'EST MOI, REPRENDRE MA PARTIE</button>';
        const b = $('btnReclaim');
        if (b) b.addEventListener('click', () => submitJoin(name, true));
      } else {
        msg.textContent = err.message || 'Erreur inconnue';
      }
    }
    $('joinBtn').disabled = false;
  }

  function connectStream() {
    try {
      const es = new EventSource('api/stream');
      app.es = es;
      es.onmessage = ev => {
        try {
          app.data = JSON.parse(ev.data);
          if (app.me && !app.data.players.some(p => p.id === app.me.id)) {
            app.me = null; saveMe(null);
            if (app.view === 'game') closeGame();
            toast('Ton inscription a été supprimée par l’organisateur.');
          }
          render();
        } catch (e) {}
      };
    } catch (e) {}
  }

  async function init() {
    bindEvents();
    try { app.data = await api('api/state'); }
    catch (e) { document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#070b14;color:#fff;z-index:99;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center">Impossible de joindre le tournoi. Vérifie ta connexion et recharge la page.</div>'); return; }
    app.me = loadMe();
    if (app.me && !app.data.players.some(p => p.id === app.me.id)) { app.me = null; saveMe(null); }
    render();
    connectStream();
    // état sain : si la page est rechargée pendant une partie, on revient au lobby
    window.addEventListener('pageshow', ev => { if (ev.persisted && app.game) closeGame(); });
  }

  init();
})();
