/* NOËL ARCADE — console organisateur */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY_STORE = 'noel_arcade_admin_key';
  let key = localStorage.getItem(KEY_STORE) || '';
  let data = null;
  let es = null;

  async function api(path, body, withKey) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (withKey) headers['x-admin-key'] = key;
    const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let d = null;
    try { d = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((d && d.error) || ('Erreur ' + r.status));
    return d;
  }
  async function admin(action, payload) {
    return api('api/admin', Object.assign({ action }, payload || {}), true);
  }

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  async function refresh() {
    const st = await api('api/state');
    data = st;
    render();
  }

  function render() {
    if (!data) return;
    const c = data.config;
    const games = c.games;
    const players = data.players;
    const closed = c.status !== 'open';
    let h = '';

    // --- Statut ---
    h += '<div class="card" style="margin-bottom:14px"><h2>STATUT DU TOURNOI</h2>' +
      '<div class="row"><span class="status-pill ' + (closed ? 'closed' : 'open') + '">' + (closed ? 'EN PAUSE' : 'OUVERT') + '</span>' +
      '<button class="btn small ' + (closed ? '' : 'red') + '" id="btnToggleStatus">' + (closed ? 'RÉOUVRIR LE TOURNOI' : 'METTRE EN PAUSE') + '</button>' +
      '<button class="btn ghost" id="btnRefresh">RAFRAÎCHIR</button></div>' +
      '<div class="row" style="margin-top:14px">' +
      '<div class="kv" style="flex:1"><span>Joueurs inscrits</span><b>' + players.length + '</b></div>' +
      '<div class="kv" style="flex:1"><span>Cagnotte</span><b>' + Math.round(c.pot) + ' €</b></div>' +
      '<div class="kv" style="flex:1"><span>Épreuves jouées</span><b>' + players.reduce((s, p) => s + p.played, 0) + ' / ' + players.length * games.length + '</b></div>' +
      '</div></div>';

    // --- Lien / QR ---
    const url = location.origin + location.pathname.replace(/admin\.html$/, '');
    h += '<div class="card" style="margin-bottom:14px"><h2>LIEN À PARTAGER</h2><div class="linkbox">' +
      '<img class="qr" src="qr.png" alt="QR" onerror="this.style.display=\'none\'">' +
      '<div><div style="font-family:\'Press Start 2P\', monospace;font-size:9px;color:#fff;margin-bottom:8px">' + esc(url) + '</div>' +
      '<div>Scanne le QR code ou ouvre le lien sur ton téléphone.</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn ghost small" id="btnCopyLink">COPIER LE LIEN</button></div></div></div></div>';

    // --- Config ---
    h += '<div class="card" style="margin-bottom:14px"><h2>RÉGLAGES CAGNOTTE</h2>' +
      '<div class="row">' +
      '<div class="field"><label>Cagnotte (€)</label><input type="number" id="cfgPot" value="' + c.pot + '" min="0" step="1"></div>' +
      '<div class="field"><label>Mode de répartition</label><select id="cfgMode">' +
      '<option value="envelopes"' + (c.payoutMode === 'envelopes' ? ' selected' : '') + '>Enveloppes par épreuve</option>' +
      '<option value="podium"' + (c.payoutMode === 'podium' ? ' selected' : '') + '>Podium (1er / 2e / 3e)</option>' +
      '<option value="proportional"' + (c.payoutMode === 'proportional' ? ' selected' : '') + '>Proportionnel aux points</option>' +
      '</select></div>' +
      '<div class="field"><label>Montant par enveloppe (€)</label><input type="number" id="cfgEnv" value="' + c.envelopePerGame + '" min="0" step="1"></div>' +
      '<div class="field"><label>Podium (1er, 2e, 3e en €)</label><input type="text" id="cfgPodium" value="' + (c.podium || []).join(', ') + '"></div>' +
      '</div>' +
      '<div class="row" style="margin-top:6px"><button class="btn small" id="btnSaveCfg">ENREGISTRER LES RÉGLAGES</button></div>' +
      '<h2 style="margin-top:18px">ÉPREUVES</h2>' +
      '<div class="table-wrap"><table><thead><tr><th>JEU</th><th>DURÉE (S)</th><th>OBJECTIF 100 PTS</th><th>ACTIVE</th></tr></thead><tbody>';
    for (const g of games) {
      h += '<tr><td>' + g.emoji + ' ' + esc(g.name) + '</td>' +
        '<td><input type="number" class="gDur" data-id="' + g.id + '" value="' + g.duration + '" min="10" max="300"></td>' +
        '<td><input type="number" class="gTar" data-id="' + g.id + '" value="' + g.target + '" min="1"></td>' +
        '<td><input type="checkbox" class="gEn" data-id="' + g.id + '"' + (g.enabled ? ' checked' : '') + '></td></tr>';
    }
    h += '</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn small" id="btnSaveGames">ENREGISTRER LES ÉPREUVES</button></div></div>';

    // --- Joueurs ---
    h += '<div class="card" style="margin-bottom:14px"><h2>JOUEURS & SCORES</h2>' +
      '<div class="table-wrap"><table><thead><tr><th>#</th><th>JOUEUR</th>' +
      games.map(g => '<th>' + esc(g.id.toUpperCase()) + '</th>').join('') +
      '<th>TOTAL</th><th>GAIN</th><th></th></tr></thead><tbody>';
    if (!players.length) h += '<tr><td colspan="' + (games.length + 5) + '" style="color:var(--dim);text-align:center;padding:18px">Aucun joueur inscrit.</td></tr>';
    for (const p of players) {
      h += '<tr><td>' + p.rank + '</td><td><b>' + esc(p.name) + '</b></td>';
      for (const g of games) {
        h += '<td><input class="scoreIn" data-p="' + p.id + '" data-g="' + g.id + '" value="' + (p.scores[g.id] != null ? p.scores[g.id] : '') + '" placeholder="—">' +
          (p.scores[g.id] != null ? '<button class="mini" data-clear="1" data-p="' + p.id + '" data-g="' + g.id + '" title="Réouvrir cette épreuve">↺</button>' : '') + '</td>';
      }
      h += '<td><b>' + p.total + '</b></td><td>' + (p.gain ? p.gain + ' €' : '—') + '</td>' +
        '<td><button class="mini red" data-del="' + p.id + '">SUPPR</button></td></tr>';
    }
    h += '</tbody></table></div>' +
      '<div class="row" style="margin-top:10px"><input type="text" id="addName" placeholder="Ajouter un prénom…" style="max-width:220px;padding:9px 10px;font-size:14px"><button class="btn small" id="btnAdd">AJOUTER</button></div>' +
      '<div class="row" style="margin-top:16px">' +
      '<button class="btn ghost" id="btnResetAll">RÉINITIALISER LES SCORES (garde les joueurs)</button>' +
      '<button class="btn ghost" id="btnPurge" style="border-color:#5a2233;color:var(--red)">SUPPRIMER TOUS LES JOUEURS</button>' +
      '</div></div>';

    $('adminContent').innerHTML = h;
    bind();
  }

  function bind() {
    const c = data.config;
    $('btnToggleStatus').onclick = async () => {
      try { await admin('setConfig', { config: { status: c.status === 'open' ? 'closed' : 'open' } }); await refresh(); toast(c.status === 'open' ? 'Tournoi en pause' : 'Tournoi réouvert'); } catch (e) { toast(e.message); }
    };
    $('btnRefresh').onclick = refresh;
    $('btnCopyLink').onclick = () => {
      const url = location.origin + location.pathname.replace(/admin\.html$/, '');
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Lien copié'), () => toast(url));
      else toast(url);
    };
    $('btnSaveCfg').onclick = async () => {
      const pot = Number($('cfgPot').value);
      const podium = $('cfgPodium').value.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n));
      try {
        await admin('setConfig', { config: { pot, payoutMode: $('cfgMode').value, envelopePerGame: Number($('cfgEnv').value), podium } });
        await refresh(); toast('Réglages enregistrés');
      } catch (e) { toast(e.message); }
    };
    $('btnSaveGames').onclick = async () => {
      const durations = {}, targets = {}, enabled = {};
      document.querySelectorAll('.gDur').forEach(i => { durations[i.dataset.id] = Number(i.value); });
      document.querySelectorAll('.gTar').forEach(i => { targets[i.dataset.id] = Number(i.value); });
      document.querySelectorAll('.gEn').forEach(i => { enabled[i.dataset.id] = i.checked; });
      try { await admin('setConfig', { config: { durations, targets, enabled } }); await refresh(); toast('Épreuves enregistrées'); } catch (e) { toast(e.message); }
    };
    document.querySelectorAll('.scoreIn').forEach(inp => {
      inp.onchange = async () => {
        const v = inp.value.trim();
        try { await admin('setScore', { playerId: inp.dataset.p, game: inp.dataset.g, score: v === '' ? '' : Number(v) }); await refresh(); toast('Score mis à jour'); } catch (e) { toast(e.message); }
      };
    });
    document.querySelectorAll('[data-clear]').forEach(b => {
      b.onclick = async () => {
        if (!confirm('Autoriser ce joueur à rejouer cette épreuve ?')) return;
        try { await admin('resetScore', { playerId: b.dataset.p, game: b.dataset.g }); await refresh(); toast('Épreuve réouverte'); } catch (e) { toast(e.message); }
      };
    });
    document.querySelectorAll('[data-del]').forEach(b => {
      b.onclick = async () => {
        if (!confirm('Supprimer ce joueur et tous ses scores ?')) return;
        try { await admin('deletePlayer', { playerId: b.dataset.del }); await refresh(); toast('Joueur supprimé'); } catch (e) { toast(e.message); }
      };
    });
    $('btnAdd').onclick = async () => {
      const name = $('addName').value.trim();
      if (!name) return;
      try { const r = await admin('addPlayer', { name }); await refresh(); toast('Joueur ajouté'); } catch (e) { toast(e.message); }
    };
    $('btnResetAll').onclick = async () => {
      if (!confirm('Effacer TOUS les scores (les joueurs restent inscrits) ?')) return;
      try { await admin('resetAll', { confirm: 'RESET' }); await refresh(); toast('Scores réinitialisés'); } catch (e) { toast(e.message); }
    };
    $('btnPurge').onclick = async () => {
      if (!confirm('Supprimer TOUS les joueurs et leurs scores ? Action irréversible.')) return;
      try { await admin('purgePlayers', { confirm: 'PURGE' }); await refresh(); toast('Joueurs supprimés'); } catch (e) { toast(e.message); }
    };
  }

  async function tryLogin(k) {
    key = k;
    try {
      await admin('ping');
      localStorage.setItem(KEY_STORE, key);
      $('login').style.display = 'none';
      $('adminApp').style.display = 'block';
      await refresh();
      if (!es) {
        es = new EventSource('api/stream');
        es.onmessage = ev => { try { data = JSON.parse(ev.data); render(); } catch (e) {} };
      }
      return true;
    } catch (e) {
      $('loginMsg').textContent = e.message || 'Code invalide';
      return false;
    }
  }

  $('btnLogin').onclick = () => tryLogin($('keyInput').value.trim().toUpperCase());
  $('keyInput').addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin($('keyInput').value.trim().toUpperCase()); });

  if (key) {
    tryLogin(key).then(ok => { if (!ok) { $('login').style.display = 'block'; $('adminApp').style.display = 'none'; } });
  }
})();
