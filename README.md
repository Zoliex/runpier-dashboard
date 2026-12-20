# Runpier Dashboard

Portail et centre de contrôle sécurisé **100 % HTTPS** pour **Raspberry Pi 4**, propulsé par **Vite + React + Tailwind v4**, **Express** et **Tailscale Serve**.

## Fonctionnalités principales

- **Authentification & Sécurité durcie** :
  - Page de connexion obligatoire (avec initialisation sécurisée du compte administrateur au premier lancement).
  - Hachage de mot de passe **Scrypt** (`N=16384, r=8, p=1`, sel CSPRNG 256 bits, comparaison à temps constant `timingSafeEqual` anti-énumération).
  - Sessions serveur hachées en **SHA-256** (`0600`), cookie `HttpOnly; SameSite=Strict; Secure`, protection anti-CSRF (`X-Requested-With` + vérification `Origin`/`Sec-Fetch-Site`), verrouillage anti-bruteforce (5 essais / 15 min) et `Content-Security-Policy` stricte.
- **Deux modes d’interface** :
  - **Vue simple (par défaut)** : uniquement vos applications centrées sur un dégradé atmosphérique avec grain de bruit, et barre flottante discrète.
  - **Mode complet avec Sidebar latérale à 6 onglets** et bandeau supérieur épuré avec **Popover** de thème (Clair/Sombre + couleurs d’accentuation) :
    1. **Applications** : télémétrie RPi 4, statut Tailscale, ajout/édition/suppression, recherche de logos par API (`selfh.st` & `Iconify` + favicon local) et détection automatique des ports actifs.
    2. **Carte Réseau** : carte mentale interactive (pan/zoom, flux animés, inspecteur de nœuds) reliant appareils Tailnet, LAN, RPi 4, passerelle TLS et services.
    3. **Conteneurs Docker** : liste complète, état, ports, projets Compose, actions **Démarrer / Redémarrer / Arrêter** et visionneuse de **Logs**.
    4. **Processus PM2** : supervision CPU / RAM / Uptime / Redémarrages des applications Node.js, actions **Démarrer / Redémarrer / Arrêter** et **Logs**.
    5. **Proxies HTTPS** : création, édition et suppression en direct des routes `tailscale serve` TLS (les applications sans HTTPS sont automatiquement verrouillées).
    6. **Système & Sécurité** : vérification et **mise à jour APT du Raspberry Pi en 1 clic** avec console temps réel, **Audit de sécurité en direct** (`/100`), modification du mot de passe et révocation des sessions.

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
