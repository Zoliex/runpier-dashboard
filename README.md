# Runpier Dashboard

Portail minimaliste auto-hébergé pour **Raspberry Pi 4** centralisant l'accès à toutes vos applications locales et Tailscale sur le **port 80** (et HTTPS Tailscale Serve).

## Fonctionnalités

- **État du Raspberry Pi 4 en direct** : charge CPU, température thermique (`°C`), état d'alimentation (`vcgencmd`), mémoire RAM, stockage disque, IP LAN et uptime.
- **État Tailscale intégré** : statut de connexion du nœud, IP Tailscale, domaine MagicDNS (`*.ts.net`), liste des appareils connectés au Tailnet et routes HTTPS `tailscale serve`.
- **Gestion complète des applications** : ajout, modification, catégorisation et suppression d'applications persistées côté serveur (`data/apps.json`, séparé de `data/apps.default.json` pour préserver vos ajouts lors des `git pull`).
- **Vérification d'état en temps réel** : ping HTTP/TCP automatique et latence en millisecondes sur chaque carte.
- **Recherche de logos via API** : recherche instantanée dans les catalogues `selfh.st/icons` et `Iconify` (avec variantes clair/sombre/couleurs) + extraction en 1 clic du favicon réel de l'application active.
- **Détection des applications non enregistrées** : scan en direct des ports TCP ouverts, conteneurs Docker et processus PM2 non référencés pour les ajouter en un clic (ou ignorer des ports techniques).
- **Routage intelligent LAN / Tailscale** : adaptation automatique des liens selon que vous accédez au dashboard via l'IP locale, l'IP Tailscale ou le domaine HTTPS `*.ts.net`.

## Développement local (Vite + Express)

```bash
npm install
npm run dev
```

- Frontend Vite : `http://localhost:5173`
- API Backend : `http://localhost:3080`

## Production (Port 80 sur Raspberry Pi)

```bash
npm install
npm run build
PORT=80 npm start
```
