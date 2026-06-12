# 🎮 Songo Ekang — Édition En Ligne

Une adaptation web multijoueur du **Songo** (jeu traditionnel camerounais de la famille des *Awalé/Mancala*), jouable en ligne entre deux personnes distantes via une interface web.

**Auteur :** Franck Olongo Ondoa (20U2977)

---

## 📋 Table des matières

- [Aperçu](#aperçu)
- [Fonctionnalités](#fonctionnalités)
- [Structure du projet](#structure-du-projet)
- [Règles du jeu](#règles-du-jeu)
- [Installation](#installation)
- [Lancement du serveur](#lancement-du-serveur)
- [Utilisation](#utilisation)
- [Fonctionnement technique](#fonctionnement-technique)
- [API REST](#api-rest)
- [Déploiement en ligne](#déploiement-en-ligne)
- [Limitations connues](#limitations-connues)

---

## Aperçu

Le projet permet à deux joueurs, situés sur des machines différentes, de s'affronter à une partie de Songo en temps quasi réel. Un joueur crée une **salle** et reçoit un **code à 6 caractères** qu'il transmet à son adversaire. Celui-ci entre ce code pour rejoindre la partie. Le serveur fait ensuite respecter les règles du jeu et synchronise l'état du plateau entre les deux navigateurs.

---

## Fonctionnalités

- 🎲 Création de salle avec code de partage unique
- 🌍 Connexion de deux joueurs distants (SUD / NORD)
- 🧠 Logique du jeu entièrement vérifiée côté serveur (anti-triche)
- 🔄 Synchronisation automatique du plateau (AJAX, sondage toutes les secondes)
- ✨ Mise en surbrillance des coups jouables, selon la règle de **Solidarité**
- 🟠 Indication visuelle de la dernière case jouée
- 📜 Journal d'événements en temps réel (historique de la partie)
- 🏁 Détection automatique de fin de partie et calcul du vainqueur
- 🔁 Bouton de réinitialisation pour relancer une nouvelle partie

---

## Structure du projet

```
songo-ekang-online/
├── server.js                 # Serveur Node.js / Express — logique du jeu + API REST
├── songo-online.html         # Page principale (lobby + plateau de jeu)
├── songo-online-style.css    # Feuille de style
├── package.json              # Dépendances et script de démarrage
└── README.md                 # Cette documentation
```

---

## Règles du jeu

Le plateau comporte **14 cases** (numérotées 0 à 13) :

- Cases **0 à 6** : camp du joueur **SUD (A)**
- Cases **7 à 13** : camp du joueur **NORD (B)**

Chaque case démarre avec **5 graines**. Le but est d'atteindre **40 graines capturées** (sur un total de 70).

### Distribution des graines

Le joueur choisit une de ses cases non vides et distribue les graines une par une dans les cases suivantes, en suivant le **sens inverse des aiguilles d'une montre**, en sautant la case de départ.

> **Règle des cases ≥ 13 graines** : si une case contient 13 graines ou plus, la case de départ est sautée *et* ne reçoit aucune graine pendant tout le tour, et — tant qu'il reste plus de 13 graines à distribuer — seules les cases du camp adverse reçoivent des graines.

### Capture

- Si la **dernière graine** distribuée tombe dans une case adverse contenant alors **2, 3 ou 4 graines**, ces graines sont **capturées**.
- La capture se propage ensuite **en arrière** (case précédente) tant que les cases adverses successives contiennent également 2 à 4 graines.
- **Interdiction d'affamer l'adversaire** : une capture est annulée si elle viderait complètement le camp adverse.

### Règle spéciale « Case 7 »

Si la case de départ est la **première case du camp adverse côté capture** (case A1/index 0 pour SUD, case B7/index 13 pour NORD) et qu'elle ne contient que **1 ou 2 graines**, ces graines sont directement données au score de l'adversaire (sans distribution).

### Règle de Solidarité

Si le camp adverse est **totalement vide**, le joueur **doit obligatoirement** jouer un coup qui réapprovisionne ce camp :
- Priorité aux coups envoyant **au moins 7 graines** chez l'adversaire
- Sinon, le ou les coups envoyant le **maximum de graines possible** chez l'adversaire

Ces coups (et eux seuls) sont mis en **surbrillance dorée** sur le plateau.

### Fin de partie

La partie se termine quand :
- Un joueur atteint **40 graines** → victoire immédiate
- Le joueur dont c'est le tour **n'a aucun coup valide** → toutes les graines restantes sont attribuées à leurs propriétaires respectifs, et le score final départage le vainqueur (ou match nul)

---

## Installation

### Prérequis

- [Node.js](https://nodejs.org/) (version 16 ou supérieure recommandée)
- npm (installé avec Node.js)

### Étapes

```bash
# 1. Cloner ou télécharger le projet
git clone https://github.com/votre-nom/songo-ekang-online.git
cd songo-ekang-online

# 2. Installer les dépendances
npm install
```

---

## Lancement du serveur

```bash
node server.js
```

Vous devriez voir :

```
🎮 Serveur Songo Ekang démarré sur http://localhost:3000
   Ouvrez songo-online.html dans votre navigateur.
```

Ouvrez ensuite **http://localhost:3000/** dans votre navigateur (redirige automatiquement vers la page du jeu).

---

## Utilisation

### Joueur 1 (créateur de la partie)

1. Cliquer sur **« Créer une nouvelle salle »**
2. Un **code à 6 caractères** s'affiche (ex: `A3F2B1`)
3. Transmettre ce code au second joueur (par message, oral, etc.)
4. Attendre que le second joueur rejoigne

### Joueur 2

1. Entrer le code reçu dans le champ **« CODE »**
2. Cliquer sur **« Rejoindre »**

### Pendant la partie

- Le joueur **SUD** joue les cases du bas (A1 à A7)
- Le joueur **NORD** joue les cases du haut (B1 à B7)
- Seules les cases jouables de **votre tour** sont surlignées
- Le panneau latéral affiche l'historique de tous les coups joués
- Le bouton **« Nouvelle partie »** réinitialise le plateau pour les deux joueurs

---

## Fonctionnement technique

### Architecture générale

```
┌─────────────────────┐        AJAX (fetch)        ┌──────────────────────┐
│  Navigateur Joueur 1 │ ◄─────────────────────────► │                      │
│  songo-online.html   │                              │   server.js          │
└─────────────────────┘     Sondage (polling) 1s     │   (Node.js / Express) │
┌─────────────────────┐ ◄─────────────────────────► │   État en mémoire     │
│  Navigateur Joueur 2 │                              │                      │
│  songo-online.html   │                              └──────────────────────┘
└─────────────────────┘
```

### Principe de synchronisation (AJAX Polling)

1. Chaque navigateur interroge `GET /api/salle/:id/etat` **toutes les secondes**, en envoyant le numéro de **version** de son dernier état connu.
2. Le serveur compare cette version à sa propre version interne.
3. Si elles diffèrent (`changed: true`), le client met à jour le plateau, les scores et le journal.
4. Lorsqu'un joueur joue un coup (`POST /api/salle/:id/coup`), le serveur **valide le coup**, met à jour l'état du jeu et **incrémente la version** — l'adversaire récupère automatiquement le changement au prochain sondage.

> Ce mécanisme évite l'usage de WebSockets tout en restant simple à héberger sur n'importe quelle plateforme supportant Node.js.

### Sécurité / anti-triche

- Chaque joueur reçoit un **token** unique à la connexion (rôle SUD ou NORD lié à ce token)
- Le serveur **rejette** :
  - les coups joués hors tour
  - les coups sur des cases ne respectant pas la règle de Solidarité
  - les tokens invalides ou inconnus
  - les coups dans une salle déjà terminée

---

## API REST

| Méthode | Route | Description | Corps de la requête |
|---|---|---|---|
| `POST` | `/api/salle/creer` | Crée une nouvelle salle | — |
| `POST` | `/api/salle/rejoindre` | Rejoint une salle existante | `{ idSalle }` |
| `GET` | `/api/salle/:id/etat?version=N` | Récupère l'état courant de la partie | — |
| `POST` | `/api/salle/:id/coup` | Joue un coup | `{ token, index }` |
| `POST` | `/api/salle/:id/reinit` | Réinitialise la partie | `{ token }` |

### Exemple de réponse — `GET /api/salle/:id/etat`

```json
{
  "version": 5,
  "tablier": [4,5,5,5,5,5,6, 5,5,5,5,5,5,0],
  "JoueurActuel": "B",
  "scores": { "A": 1, "B": 0 },
  "FINPARTIE": false,
  "Messagefin": "",
  "derniereCaseJouee": 0,
  "log": [ { "time": "14:32:10", "msg": "Joueur SUD joue A1 (5 graines).", "type": "A" } ],
  "nbJoueurs": 2,
  "changed": true
}
```

---

## Déploiement en ligne

Ce projet étant un serveur **Node.js/Express**, il nécessite une plateforme d'hébergement supportant l'exécution de processus Node (et non un hébergement PHP/Apache classique comme XAMPP en l'état).

Plateformes recommandées (offres gratuites disponibles) :

- **Render** — déploiement simple via dépôt GitHub
- **Railway** — crédit gratuit mensuel, déploiement en un clic
- **Glitch** — idéal pour démonstrations rapides
- **Fly.io** — généreux plan gratuit, configuration via CLI

### Étapes générales

1. Pousser le projet sur **GitHub**
2. Connecter le dépôt à la plateforme choisie
3. La plateforme exécute automatiquement `npm install` puis `npm start`
4. Mettre à jour la constante `API` dans `songo-online.html` avec l'URL publique fournie (ex: `https://songo-ekang.onrender.com/api`)

---

## Limitations connues

- **État en mémoire** : les salles et parties sont stockées en RAM. Un redémarrage du serveur (ex: mise en veille sur un plan gratuit) efface toutes les parties en cours.
- **Pas de comptes utilisateurs** : l'identification repose uniquement sur un token de session généré à la connexion.
- **Nettoyage automatique** : les salles inactives depuis plus de **2 heures** sont automatiquement supprimées de la mémoire du serveur.
- **Polling, pas de WebSockets** : un léger délai (jusqu'à 1 seconde) peut s'écouler avant qu'un joueur ne voie le coup de son adversaire.

---

## Licence

Projet académique réalisé dans le cadre d'un cours de développement web.
