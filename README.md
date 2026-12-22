# NOËL ARCADE 2026 — tournoi de jeux 8 bits

- **Joueurs :** https://ego-strategy-partner.com/noel/
- **Écran TV (projection) :** https://ego-strategy-partner.com/noel/tv.html
- **Console organisateur :** https://ego-strategy-partner.com/noel/admin.html — code admin dans `data/state.json` (champ `config.adminKey`, généré au premier démarrage ; non versionné)

## Le concept

Noël 2026 : pas de cadeaux individuels. 4 épreuves rétro, 60 s chacune, 1 seul essai par épreuve.
Chaque épreuve rapporte des points : `points = min(100, round(score / objectif × 100))`. Total sur 400.
Cagnotte : **100 €**.

Répartition par défaut : **4 enveloppes de 25 €** — le meilleur score brut de chaque épreuve remporte son enveloppe (partagée en cas d'égalité).
Modes disponibles dans l'admin : `envelopes` (défaut), `podium` (50/30/20), `proportional` (au prorata des points).

## Déroulé

1. Chacun ouvre le lien sur son téléphone → prénom → JOUER.
2. 4 cartes d'épreuves ; une épreuve jouée est verrouillée côté serveur (impossible de rejouer).
3. Classement live (SSE) sur le téléphone, et écran TV avec QR code à projeter.
4. Admin : pause / réouverture, réouvrir une épreuve (↺), corriger un score, ajouter / supprimer un joueur,
   changer cagnotte, mode, objectifs, durées, activer/désactiver une épreuve, tout réinitialiser.

## Jeux et contrôles

| Épreuve | Contrôles | Vies | Particularités |
|---|---|---|---|
| 🍒 PAC-XMAS | glisser le doigt / flèches / ZQSD | 3 | labyrinthe 28×31, 4 fantômes, super pastilles, cadeau bonus 100 pts |
| 🧱 ARKANOÏD | glisser le doigt pour la raquette, toucher = lancer | 3 | briques, niveaux, cadeaux bonus (raquette large, multi-balles, ralenti, +150) |
| 👾 INVADERS | glisser le doigt pour viser, tir automatique | 3 | vagues, soucoupe 150 pts, bombes |
| 🐍 SNAKE | glisser le doigt / flèches / ZQSD | 3 | cadeaux +10, dorés +30 tous les 5, vitesse croissante |

## Objectifs 100 pts (par défaut)

pac **1200** · ark **2000** · inv **1500** · snk **250** — modifiables dans l'admin.

## Technique

- Dossier : `/root/.openclaw/workspace/noel-arcade/`
  - `server.js` — serveur Node sans dépendance (API, SSE, statique, admin)
  - `public/` — index.html, app.js, style.css, admin.html, tv.html, games/*.js, qr.png, police pixel
  - `data/state.json` — toute la donnée (joueurs, scores, config, clé admin)
- Service : `noel-arcade.service` (systemd, port 3110, `/usr/bin/node`, `Restart=always`)
- Nginx : bloc `location /noel/` dans `/etc/nginx/sites-enabled/openclaw` (proxy 127.0.0.1:3110, `proxy_buffering off` pour le SSE)
- Aucun npm nécessaire. Dev local : `cd noel-arcade && node server.js` → http://127.0.0.1:3110
- Sauvegarde : copier `data/state.json`. Reset complet : admin → « Supprimer tous les joueurs »,
  ou arrêter le service et supprimer `data/state.json` (régénère une clé admin aléatoire).

## Règles / garde-fous

- 1 essai par épreuve : verrouillé côté serveur (refus 409 si déjà joué).
- Score plausible borné par jeu ; partie terminée par le chrono, la perte des vies ou l'abandon
  (le score courant est alors enregistré).
- Pause automatique si l'onglet passe en arrière-plan ; reprise par bouton.
- « Changer de joueur » sur le lobby (appareil partagé) ; reprise possible via « C'est moi, reprendre ma partie »
  (prénom + confirmation) si le stockage du téléphone est perdu.
- Les prénoms sont uniques (insensible à la casse).

## Fichiers de référence

- QR code : `public/qr.png` → pointe sur https://ego-strategy-partner.com/noel/
- Sauvegarde nginx avant ajout : `/root/.openclaw/workspace/backups/nginx-openclaw.bak_avant_noel_20261222_223126`
