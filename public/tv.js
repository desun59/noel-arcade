/* NOËL ARCADE — écran TV */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtEur = n => { const r = Math.round(n * 100) / 100; return r.toLocaleString('fr-FR', { minimumFractionDigits: Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0, maximumFractionDigits: 2 }) + ' €'; };
  let data = null, lastAt = 0;

  function render() {
    if (!data) return;
    const c = data.config;
    const games = c.games;
    $('tvPot').innerHTML = 'CAGNOTTE<br>' + Math.round(c.pot) + ' €';
    $('tvUrl').textContent = location.origin + location.pathname.replace(/tv\.html$/, '');
    $('tvCount').textContent = data.players.length + ' JOUEUR' + (data.players.length > 1 ? 'S' : '');
    $('tvMode').textContent = (c.payoutMode === 'envelopes' ? 'ENVELOPPES PAR ÉPREUVE' : c.payoutMode === 'podium' ? 'PODIUM' : 'RÉPARTITION PROPORTIONNELLE');

    let h = '<div class="tv-row head"><div>#</div><div>JOUEUR</div>' +
      games.map(g => '<div class="c">' + esc(g.id.toUpperCase()) + '</div>').join('') +
      '<div class="c">TOTAL</div><div class="c">DUE</div></div>';
    if (!data.players.length) {
      h += '<div class="empty" style="font-size:2vw">Personne pour l\'instant… Scanne le QR code pour entrer dans l\'arène !</div>';
    }
    for (const p of data.players) {
      h += '<div class="tv-row' + (p.rank <= 3 ? ' r' + p.rank : '') + '">' +
        '<div class="rk">' + p.rank + '</div>' +
        '<div class="nm">' + esc(p.name) + '</div>' +
        games.map(g => {
          const pt = p.points[g.id] || 0;
          return '<div class="c' + (pt ? '' : ' zero') + '">' + (p.scores[g.id] != null ? pt : '·') + '</div>';
        }).join('') +
        '<div class="c tot">' + p.total + '</div>' +
        '<div class="c gain' + (p.gain ? '' : ' zero') + '">' + (p.gain ? fmtEur(p.gain) : '—') + '</div>' +
        '</div>';
    }
    $('tvBoard').innerHTML = h;

    // derniers scores
    const runs = [];
    for (const p of data.players) for (const g of games) {
      const sc = p.scores[g.id];
      if (sc) runs.push({ name: p.name, game: g, at: sc.at || 0, score: sc.score, pts: p.points[g.id] });
    }
    runs.sort((a, b) => b.at - a.at);
    const recent = runs.slice(0, 6);
    let nx = '<div class="t">DERNIERS SCORES</div>';
    if (!recent.length) nx += '<div style="font-size:.9em;opacity:.7">Aucun score pour l\'instant.</div>';
    for (const r of recent) nx += '<div class="line"><span>' + r.game.emoji + ' ' + esc(r.name) + '</span><span>' + r.score + ' · ' + r.pts + ' PTS</span></div>';
    $('tvNext').innerHTML = nx;

    // petite animation si changement
    if (data.updatedAt !== lastAt) {
      lastAt = data.updatedAt;
      const board = $('tvBoard');
      board.style.transition = 'none';
      board.style.filter = 'brightness(1.6)';
      requestAnimationFrame(() => { board.style.transition = 'filter .8s'; board.style.filter = 'brightness(1)'; });
    }
  }

  async function load() {
    try { data = await (await fetch('api/state')).json(); render(); } catch (e) {}
  }
  load();
  try {
    const es = new EventSource('api/stream');
    es.onmessage = ev => { try { data = JSON.parse(ev.data); render(); } catch (e) {} };
    es.onerror = () => { es.close(); setTimeout(() => { location.reload(); }, 4000); };
  } catch (e) {}
  setInterval(load, 30000);
})();
