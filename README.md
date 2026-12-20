# Runpier Dashboard

Portail **Material You** (BeerCSS + Material Dynamic Colors) tout-HTTPS pour **Raspberry Pi 4**, propulsé par **Tailscale Serve**.

## Philosophie & Fonctionnalités

- **Deux vues complémentaires** :
  - **Vue simple (par défaut)** : uniquement vos applications centrées sur un dégradé atmosphérique Material You avec texture de bruit (grain SVG), sans encombrement visuel.
  - **Vue complète (à la demande)** : télémétrie matérielle du RPi 4 (CPU, température, RAM, stockage, uptime), état du réseau Tailscale, palette dynamique Material You, détection des services actifs et gestion des proxies HTTPS.
- **Politique 100 % HTTPS & Gestionnaire Tailscale Serve** :
  - Le dashboard écoute uniquement en local (`127.0.0.1:3080`) derrière le proxy TLS Tailscale Serve (`https://<votre-noeud>.ts.net`).
  - Chaque application utilise automatiquement son proxy HTTPS Tailscale Serve lorsqu'il existe.
  - Toute application dépourvue de HTTPS est automatiquement désactivée/verrouillée tant qu'un proxy HTTPS ne lui est pas associé.
  - **Interface dédiée aux proxies HTTPS** : création, modification et suppression en direct des routes `tailscale serve` depuis la vue complète.
- **Recherche de logos via API & Auto-découverte** :
  - Recherche instantanée dans `selfh.st/icons` et `Iconify` + extraction du favicon local.
  - Scan des ports TCP, conteneurs Docker et processus PM2 non enregistrés avec ajout + création de proxy HTTPS en un clic.

## Développement local

```bash
npm install
npm run dev
```

## Production (derrière Tailscale Serve HTTPS)

```bash
npm install
npm run build
HOST=127.0.0.1 PORT=3080 npm start
```
