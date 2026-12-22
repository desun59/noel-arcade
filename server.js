'use strict';
/* NOËL ARCADE — serveur de tournoi (Node, zéro dépendance) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.NOEL_PORT || 3110);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const GAME_DEFS = [
  { id: 'pac', name: 'PAC-XMAS', emoji: '🍒', tagline: 'Amasse les cadeaux, fuis les fantômes', duration: 60, target: 1200, max: 15000 },
  { id: 'ark', name: 'ARKANOÏD', emoji: '🧱', tagline: 'Casse les briques, ne perds pas la balle', duration: 60, target: 2000, max: 30000 },
  { id: 'inv', name: 'INVADERS', emoji: '👾', tagline: 'Décime l\'armée de Noël', duration: 60, target: 1500, max: 20000 },
  { id: 'snk', name: 'SNAKE', emoji: '🐍', tagline: 'Mange les cadeaux, grandis, survis', duration: 60, target: 250, max: 5000 },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function randomKey() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += abc[crypto.randomInt(abc.length)];
  return s;
}

function defaultState() {
  return {
    config: {
      title: 'NOËL ARCADE 2026',
      subtitle: '4 épreuves. 100 € de cagnotte. Un seul champion.',
      pot: 100,
      payoutMode: 'envelopes', // envelopes | podium | proportional
      podium: [50, 30, 20],
      envelopePerGame: 25,
      status: 'open', // open | closed
      adminKey: randomKey(),
      targets: {},
      durations: {},
      enabled: {},
    },
    players: [],
    updatedAt: Date.now(),
  };
}

let state;
function loadState() {
  try {
    state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (!state.config) throw new Error('bad state');
  } catch (e) {
    state = defaultState();
    saveState();
  }
  if (!state.players) state.players = [];
}
function saveState() {
  state.updatedAt = Date.now();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

function gamesConfig() {
  return GAME_DEFS.map(g => ({
    ...g,
    duration: Number(state.config.durations?.[g.id] || g.duration),
    target: Number(state.config.targets?.[g.id] || g.target),
    enabled: state.config.enabled?.[g.id] !== false,
  }));
}

function gamePoints(score, target) {
  if (score == null || !target) return 0;
  return Math.max(0, Math.min(100, Math.round((score / target) * 100)));
}

function round2(n) { return Math.round(n * 100) / 100; }

function computeBoard() {
  const games = gamesConfig();
  const players = state.players.map(p => {
    const points = {}, scores = {};
    let total = 0, rawSum = 0, played = 0;
    for (const g of games) {
      const sc = p.scores && p.scores[g.id];
      scores[g.id] = sc ? sc.score : null;
      points[g.id] = sc ? gamePoints(sc.score, g.target) : 0;
      total += points[g.id];
      if (sc) { rawSum += sc.score; played++; }
    }
    return { id: p.id, name: p.name, points, scores, total, rawSum, played, wins: 0 };
  });

  const gameWinners = {};
  for (const g of games) {
    const scored = players.filter(p => p.scores[g.id] != null);
    if (!scored.length) { gameWinners[g.id] = null; continue; }
    const top = Math.max(...scored.map(p => p.scores[g.id]));
    const winners = scored.filter(p => p.scores[g.id] === top);
    gameWinners[g.id] = { score: top, winners: winners.map(w => w.id) };
    winners.forEach(w => { w.wins++; });
  }

  players.sort((a, b) => b.total - a.total || b.wins - a.wins || b.played - a.played || a.name.localeCompare(b.name, 'fr'));
  players.forEach((p, i) => { p.rank = i + 1; });

  // Gains
  const cfg = state.config;
  const pot = Number(cfg.pot) || 0;
  const gains = {};
  players.forEach(p => { gains[p.id] = 0; });

  let mode = cfg.payoutMode || 'envelopes';
  if (mode === 'envelopes') {
    const per = Number(cfg.envelopePerGame) || (games.length ? pot / games.length : 0);
    for (const g of games) {
      const w = gameWinners[g.id];
      if (!w || !w.winners.length) continue;
      const share = per / w.winners.length;
      w.winners.forEach(id => { gains[id] = (gains[id] || 0) + share; });
    }
  } else if (mode === 'podium') {
    const podium = (Array.isArray(cfg.podium) && cfg.podium.length ? cfg.podium : [50, 30, 20]).map(Number);
    let i = 0;
    while (i < players.length) {
      let j = i;
      while (j + 1 < players.length && players[j + 1].total === players[i].total) j++;
      let sum = 0;
      for (let k = i; k <= j; k++) if (k < podium.length) sum += podium[k];
      const n = j - i + 1;
      for (let k = i; k <= j; k++) gains[players[k].id] = sum / n;
      i = j + 1;
    }
  } else if (mode === 'proportional') {
    const sumTotals = players.reduce((s, p) => s + p.total, 0);
    if (sumTotals > 0) players.forEach(p => { gains[p.id] = (pot * p.total) / sumTotals; });
  }
  players.forEach(p => { p.gain = round2(gains[p.id] || 0); });

  let awarded = 0;
  players.forEach(p => { awarded += p.gain; });

  return { players, gameWinners, payout: { mode, pot, awarded: round2(awarded) } };
}

function publicState() {
  const { adminKey, ...cfg } = state.config;
  return {
    config: { ...cfg, games: gamesConfig() },
    ...computeBoard(),
    updatedAt: state.updatedAt || 0,
    now: Date.now(),
  };
}

// ---------- SSE ----------
const sseClients = new Set();
function broadcast() {
  const payload = 'data: ' + JSON.stringify(publicState()) + '\n\n';
  for (const res of sseClients) {
    try { res.write(payload); } catch (e) { sseClients.delete(res); }
  }
}
setInterval(() => {
  for (const res of sseClients) {
    try { res.write(': ping\n\n'); } catch (e) { sseClients.delete(res); }
  }
}, 15000).unref();

// ---------- HTTP helpers ----------
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => {
      data += c;
      if (data.length > 200000) { reject(new Error('too big')); req.destroy(); }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch (e) { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

function cleanName(n) {
  return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, 18);
}

function adminOk(req) {
  return req.headers['x-admin-key'] === state.config.adminKey;
}

// ---------- API ----------
async function handleApi(req, res, url) {
  const p = url.pathname;

  if (req.method === 'GET' && p === '/api/state') {
    return sendJson(res, 200, publicState());
  }

  if (req.method === 'GET' && p === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });
    res.write('retry: 2000\n\n');
    res.write('data: ' + JSON.stringify(publicState()) + '\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && p === '/api/join') {
    const body = await readBody(req);
    const name = cleanName(body.name);
    if (name.length < 2) return sendJson(res, 400, { error: 'Prénom trop court (2 caractères min).' });
    if ((state.config.status || 'open') !== 'open') return sendJson(res, 403, { error: 'Les inscriptions sont fermées.' });
    const exists = state.players.find(pl => pl.name.toLowerCase() === name.toLowerCase());
    if (exists && body.reclaim === true) {
      return sendJson(res, 200, { ok: true, reclaimed: true, player: { id: exists.id, name: exists.name, token: exists.token } });
    }
    if (exists) return sendJson(res, 409, { error: 'Ce prénom est déjà inscrit. Choisis un autre prénom ou demande à l\'organisateur.' });
    const player = { id: crypto.randomBytes(6).toString('hex'), token: crypto.randomBytes(12).toString('hex'), name, createdAt: Date.now(), scores: {} };
    state.players.push(player);
    saveState();
    broadcast();
    return sendJson(res, 200, { ok: true, player: { id: player.id, name: player.name, token: player.token } });
  }

  if (req.method === 'POST' && p === '/api/score') {
    const body = await readBody(req);
    if ((state.config.status || 'open') !== 'open') return sendJson(res, 403, { error: 'Le tournoi est en pause.' });
    const player = state.players.find(pl => pl.id === body.playerId);
    if (!player || player.token !== body.token) return sendJson(res, 401, { error: 'Session invalide. Réinscris-toi.' });
    const game = gamesConfig().find(g => g.id === body.game);
    if (!game) return sendJson(res, 404, { error: 'Épreuve inconnue.' });
    if (!game.enabled) return sendJson(res, 403, { error: 'Épreuve désactivée.' });
    if (player.scores && player.scores[game.id]) return sendJson(res, 409, { error: 'Épreuve déjà jouée. Un seul essai par épreuve !' });
    let score = Math.floor(Number(body.score));
    if (!isFinite(score) || score < 0) score = 0;
    const dur = Math.max(0, Number(body.duration) || 0);
    if (dur > game.duration + 8) return sendJson(res, 400, { error: 'Durée de partie invalide.' });
    if (score > game.max) return sendJson(res, 400, { error: 'Score invraisemblable.' });
    player.scores = player.scores || {};
    player.scores[game.id] = { score, at: Date.now(), duration: Math.round(dur) };
    saveState();
    broadcast();
    const board = computeBoard();
    const me = board.players.find(x => x.id === player.id);
    return sendJson(res, 200, { ok: true, result: { game: game.id, score, points: me.points[game.id] } });
  }

  if (req.method === 'POST' && p === '/api/admin') {
    if (!adminOk(req)) return sendJson(res, 401, { error: 'Code admin invalide.' });
    const body = await readBody(req);
    const action = body.action;
    if (action === 'ping') return sendJson(res, 200, { ok: true });
    if (action === 'setConfig') {
      const c = body.config || {};
      if (c.title != null) state.config.title = String(c.title).slice(0, 60);
      if (c.subtitle != null) state.config.subtitle = String(c.subtitle).slice(0, 140);
      if (c.pot != null) state.config.pot = Math.max(0, Number(c.pot) || 0);
      if (c.payoutMode && ['envelopes', 'podium', 'proportional'].includes(c.payoutMode)) state.config.payoutMode = c.payoutMode;
      if (Array.isArray(c.podium)) state.config.podium = c.podium.map(x => Math.max(0, Number(x) || 0)).slice(0, 10);
      if (c.envelopePerGame != null) state.config.envelopePerGame = Math.max(0, Number(c.envelopePerGame) || 0);
      if (c.status && ['open', 'closed'].includes(c.status)) state.config.status = c.status;
      if (c.targets) { state.config.targets = state.config.targets || {}; for (const k of Object.keys(c.targets)) state.config.targets[k] = Math.max(1, Number(c.targets[k]) || 1); }
      if (c.durations) { state.config.durations = state.config.durations || {}; for (const k of Object.keys(c.durations)) state.config.durations[k] = Math.max(10, Number(c.durations[k]) || 60); }
      if (c.enabled) { state.config.enabled = state.config.enabled || {}; for (const k of Object.keys(c.enabled)) state.config.enabled[k] = !!c.enabled[k]; }
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'deletePlayer') {
      state.players = state.players.filter(pl => pl.id !== body.playerId);
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'resetScore') {
      const pl = state.players.find(x => x.id === body.playerId);
      if (pl && pl.scores) delete pl.scores[body.game];
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'setScore') {
      const pl = state.players.find(x => x.id === body.playerId);
      if (!pl) return sendJson(res, 404, { error: 'Joueur inconnu.' });
      pl.scores = pl.scores || {};
      const g = gamesConfig().find(x => x.id === body.game);
      if (!g) return sendJson(res, 400, { error: 'Jeu inconnu.' });
      if (body.score === '' || body.score == null) delete pl.scores[g.id];
      else pl.scores[g.id] = { score: Math.max(0, Math.floor(Number(body.score) || 0)), at: Date.now(), duration: g.duration, manual: true };
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'renamePlayer') {
      const pl = state.players.find(x => x.id === body.playerId);
      const name = cleanName(body.name);
      if (!pl || name.length < 2) return sendJson(res, 400, { error: 'Nom invalide.' });
      pl.name = name;
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'addPlayer') {
      const name = cleanName(body.name);
      if (name.length < 2) return sendJson(res, 400, { error: 'Nom invalide.' });
      if (state.players.some(pl => pl.name.toLowerCase() === name.toLowerCase())) return sendJson(res, 409, { error: 'Déjà inscrit.' });
      const player = { id: crypto.randomBytes(6).toString('hex'), token: crypto.randomBytes(12).toString('hex'), name, createdAt: Date.now(), scores: {} };
      state.players.push(player);
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, player: { id: player.id, name: player.name, token: player.token }, state: publicState() });
    }
    if (action === 'resetAll') {
      if (body.confirm !== 'RESET') return sendJson(res, 400, { error: 'Confirmation requise.' });
      state.players = state.players.map(pl => ({ ...pl, scores: {} }));
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    if (action === 'purgePlayers') {
      if (body.confirm !== 'PURGE') return sendJson(res, 400, { error: 'Confirmation requise.' });
      state.players = [];
      saveState(); broadcast();
      return sendJson(res, 200, { ok: true, state: publicState() });
    }
    return sendJson(res, 400, { error: 'Action inconnue.' });
  }

  return sendJson(res, 404, { error: 'Not found' });
}

// ---------- Static ----------
function serveStatic(req, res, url) {
  let p = url.pathname;
  if (p === '/') p = '/index.html';
  if (p === '/admin' || p === '/admin/') p = '/admin.html';
  if (p === '/tv' || p === '/tv/') p = '/tv.html';
  if (p === '/valid' || p === '/valid/') p = '/valid.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, p));
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (ext === '.ttf' || ext === '.woff2' || p.startsWith('/img/')) headers['Cache-Control'] = 'public, max-age=86400';
    else headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch(err => {
      console.error('API error', err);
      if (!res.headersSent) sendJson(res, 500, { error: err.message || 'server error' });
      else res.end();
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, url);
});

loadState();
server.listen(PORT, '127.0.0.1', () => {
  console.log('NOËL ARCADE listening on http://127.0.0.1:' + PORT + ' — admin key: ' + state.config.adminKey);
});
