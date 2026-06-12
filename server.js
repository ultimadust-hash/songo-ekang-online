/**
 * SONGO EKANG - Serveur Multijoueur en Ligne
 * By Franck Olongo Ondoa (20U2977) — adaptation multijoueur
 *
 * Architecture : API REST + Polling AJAX (Long-Polling simplifié)
 * Dépendances  : express, cors
 * Installation : npm install express cors
 * Lancement    : node server.js
 */

const express = require('express');
const cors    = require('cors');
const path    = require('path');
const crypto  = require('crypto');

const app  = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // Sert les fichiers statiques (HTML, CSS)

// Redirige la racine vers la page du jeu (évite l'erreur "Cannot GET /")
app.get('/', (req, res) => {
    res.redirect('/songo-online.html');
});

// ─────────────────────────────────────────────
// STOCKAGE EN MÉMOIRE DES SALLES
// ─────────────────────────────────────────────
const salles = {};   // { idSalle: objetSalle }

function creerSalle() {
    const id = crypto.randomBytes(3).toString('hex').toUpperCase(); // ex: "A3F2B1"
    salles[id] = {
        id,
        joueurs: {},        // { tokenJoueur: 'A' | 'B' }
        tablier: Array(14).fill(5),
        JoueurActuel: 'A',
        scores: { A: 0, B: 0 },
        FINPARTIE: false,
        Messagefin: '',
        derniereCaseJouee: null,
        log: [],
        version: 0,         // Incrémenté à chaque coup → le client détecte un changement
        createdAt: Date.now()
    };
    return salles[id];
}

// Nettoyage automatique des salles inactives depuis > 2h
setInterval(() => {
    const now = Date.now();
    for (const id in salles) {
        if (now - salles[id].createdAt > 2 * 3600 * 1000) {
            delete salles[id];
        }
    }
}, 10 * 60 * 1000);

// ─────────────────────────────────────────────
// LOGIQUE DU JEU (portée côté serveur)
// ─────────────────────────────────────────────
const CHEMIN_CIRCULAIRE = [6, 5, 4, 3, 2, 1, 0, 7, 8, 9, 10, 11, 12, 13];

function obtenirCoupsValides(salle, joueur) {
    const t = salle.tablier;
    const debutCamp      = joueur === 'A' ? 0 : 7;
    const finCamp        = joueur === 'A' ? 6 : 13;
    const debutAdversaire = joueur === 'A' ? 7 : 0;
    const finAdversaire   = joueur === 'A' ? 13 : 6;

    let adversaireVide = true;
    for (let i = debutAdversaire; i <= finAdversaire; i++) {
        if (t[i] > 0) { adversaireVide = false; break; }
    }

    let simulations = [];
    for (let i = debutCamp; i <= finCamp; i++) {
        if (t[i] === 0) continue;
        let graines = t[i];
        let pos = CHEMIN_CIRCULAIRE.indexOf(i);
        let sup13 = graines > 13;
        let grainesTransmises = 0;
        while (graines > 0) {
            pos = (pos + 1) % 14;
            let cible = CHEMIN_CIRCULAIRE[pos];
            if (cible === i) continue;
            const estChezAdversaire = (joueur === 'A') ? (cible >= 7 && cible <= 13) : (cible >= 0 && cible <= 6);
            if (sup13 && graines < 13 && !estChezAdversaire) continue;
            if (estChezAdversaire) grainesTransmises++;
            graines--;
        }
        simulations.push({ index: i, transmises: grainesTransmises });
    }

    if (!adversaireVide) return simulations.map(s => s.index);

    let coupsAuMoins7 = simulations.filter(s => s.transmises >= 7);
    if (coupsAuMoins7.length > 0) return coupsAuMoins7.map(s => s.index);
    let maxGraines = Math.max(...simulations.map(s => s.transmises), 0);
    if (maxGraines > 0) return simulations.filter(s => s.transmises === maxGraines).map(s => s.index);
    return [];
}

function distribuer(salle, indexDepart, joueur) {
    let pions = salle.tablier[indexDepart];
    salle.tablier[indexDepart] = 0;
    let pos = CHEMIN_CIRCULAIRE.indexOf(indexDepart);
    let sup13 = pions > 13;
    let indexActuel = -1;

    // Règle case 7
    const estCase7 = (joueur === 'A' && indexDepart === 0) || (joueur === 'B' && indexDepart === 13);
    if (estCase7 && (pions === 1 || pions === 2)) {
        const adversaire = joueur === 'A' ? 'B' : 'A';
        salle.scores[adversaire] += pions;
        ajouterLog(salle, `Règle Case 7 : ${pions} graine(s) données à l'adversaire.`, 'system');
        return { indexFinal: indexDepart, sup13: false, casSpecialCase7: true };
    }

    while (pions > 0) {
        pos = (pos + 1) % 14;
        indexActuel = CHEMIN_CIRCULAIRE[pos];
        if (indexActuel === indexDepart) continue;
        const estCampAdverse = (joueur === 'A') ? (indexActuel >= 7 && indexActuel <= 13) : (indexActuel >= 0 && indexActuel <= 6);
        if (sup13 && pions < 13 && !estCampAdverse) continue;
        salle.tablier[indexActuel]++;
        pions--;
    }
    return { indexFinal: indexActuel, sup13, casSpecialCase7: false };
}

function capturer(salle, resultat, joueur) {
    if (resultat.casSpecialCase7) return;
    const lastIndex = resultat.indexFinal;
    const chemin = CHEMIN_CIRCULAIRE;
    let pos = chemin.indexOf(lastIndex);
    const premiereCaseAdverse = (joueur === 'A') ? 7 : 6;
    let tablierCopie = [...salle.tablier];
    let recolte = 0;

    if (lastIndex === premiereCaseAdverse && resultat.sup13) {
        salle.scores[joueur] += 1;
        salle.tablier[lastIndex] -= 1;
        ajouterLog(salle, `Joueur ${joueur === 'A' ? 'SUD' : 'NORD'} capture 1 graine (tour complet).`, joueur);
        return;
    }
    if (lastIndex === premiereCaseAdverse && !resultat.sup13) return;

    while (pos >= 0) {
        let idx = chemin[pos];
        const estAdverse = (joueur === 'A') ? (idx >= 7 && idx <= 13) : (idx >= 0 && idx <= 6);
        if (!estAdverse) break;
        let g = tablierCopie[idx];
        if (g >= 2 && g <= 4) {
            recolte += g;
            tablierCopie[idx] = 0;
            pos--;
        } else break;
    }

    if (recolte > 0) {
        const debutAdv = joueur === 'A' ? 7 : 0;
        const finAdv   = joueur === 'A' ? 13 : 6;
        let totalAdv = 0;
        for (let i = debutAdv; i <= finAdv; i++) totalAdv += tablierCopie[i];

        if (totalAdv > 0) {
            salle.tablier = [...tablierCopie];
            salle.scores[joueur] += recolte;
            ajouterLog(salle, `Joueur ${joueur === 'A' ? 'SUD' : 'NORD'} capture ${recolte} graine(s).`, joueur);
        } else {
            ajouterLog(salle, "Coup annulé : interdit d'affamer l'adversaire.", 'system');
        }
    }
}

function verifierFinPartie(salle) {
    if (salle.scores.A >= 40) {
        salle.FINPARTIE = true;
        salle.Messagefin = "Victoire du Joueur SUD (A) !";
        return;
    }
    if (salle.scores.B >= 40) {
        salle.FINPARTIE = true;
        salle.Messagefin = "Victoire du Joueur NORD (B) !";
        return;
    }
    const coups = obtenirCoupsValides(salle, salle.JoueurActuel);
    if (coups.length === 0) {
        salle.FINPARTIE = true;
        const restA = salle.tablier.slice(0, 7).reduce((a, v) => a + v, 0);
        const restB = salle.tablier.slice(7, 14).reduce((a, v) => a + v, 0);
        salle.scores.A += restA;
        salle.scores.B += restB;
        salle.tablier = Array(14).fill(0);
        if      (salle.scores.A > salle.scores.B) salle.Messagefin = `Solidarité impossible. Victoire SUD (${salle.scores.A} vs ${salle.scores.B})`;
        else if (salle.scores.B > salle.scores.A) salle.Messagefin = `Solidarité impossible. Victoire NORD (${salle.scores.B} vs ${salle.scores.A})`;
        else                                       salle.Messagefin = `Match Nul (${salle.scores.A} vs ${salle.scores.B})`;
    }
}

function ajouterLog(salle, msg, type) {
    const now = new Date().toLocaleTimeString('fr-FR', { hour12: false });
    salle.log.push({ time: now, msg, type });
    if (salle.log.length > 100) salle.log.shift();
}

// ─────────────────────────────────────────────
// ROUTES API
// ─────────────────────────────────────────────

// Créer une nouvelle salle
app.post('/api/salle/creer', (req, res) => {
    const salle = creerSalle();
    const token = crypto.randomBytes(8).toString('hex');
    salle.joueurs[token] = 'A';   // Le créateur est SUD (A)
    ajouterLog(salle, 'Salle créée. En attente du joueur NORD…', 'system');
    res.json({ idSalle: salle.id, token, role: 'A' });
});

// Rejoindre une salle existante
app.post('/api/salle/rejoindre', (req, res) => {
    const { idSalle } = req.body;
    const salle = salles[idSalle];
    if (!salle) return res.status(404).json({ erreur: 'Salle introuvable.' });

    const nbJoueurs = Object.keys(salle.joueurs).length;
    if (nbJoueurs >= 2) return res.status(400).json({ erreur: 'Salle déjà complète.' });

    const token = crypto.randomBytes(8).toString('hex');
    salle.joueurs[token] = 'B';   // Le second joueur est NORD (B)
    ajouterLog(salle, 'Le joueur NORD a rejoint la partie !', 'system');
    salle.version++;
    res.json({ idSalle: salle.id, token, role: 'B' });
});

// Polling : récupérer l'état courant (le client appelle cette route toutes les ~1s)
app.get('/api/salle/:id/etat', (req, res) => {
    const salle = salles[req.params.id];
    if (!salle) return res.status(404).json({ erreur: 'Salle introuvable.' });

    const clientVersion = parseInt(req.query.version) || 0;

    // Réponse immédiate si une mise à jour existe
    res.json({
        version:          salle.version,
        tablier:          salle.tablier,
        JoueurActuel:     salle.JoueurActuel,
        scores:           salle.scores,
        FINPARTIE:        salle.FINPARTIE,
        Messagefin:       salle.Messagefin,
        derniereCaseJouee: salle.derniereCaseJouee,
        log:              salle.log,
        nbJoueurs:        Object.keys(salle.joueurs).length,
        changed:          salle.version > clientVersion
    });
});

// Jouer un coup
app.post('/api/salle/:id/coup', (req, res) => {
    const salle = salles[req.params.id];
    if (!salle) return res.status(404).json({ erreur: 'Salle introuvable.' });

    const { token, index } = req.body;
    const roleJoueur = salle.joueurs[token];

    if (!roleJoueur)
        return res.status(403).json({ erreur: 'Token invalide.' });
    if (salle.FINPARTIE)
        return res.status(400).json({ erreur: 'Partie terminée.' });
    if (roleJoueur !== salle.JoueurActuel)
        return res.status(400).json({ erreur: "Ce n'est pas votre tour." });
    if (Object.keys(salle.joueurs).length < 2)
        return res.status(400).json({ erreur: "En attente du second joueur…" });

    const coupsValides = obtenirCoupsValides(salle, roleJoueur);
    if (!coupsValides.includes(index))
        return res.status(400).json({ erreur: 'Coup invalide.' });

    // Application du coup
    const nomCase = index < 7 ? 'A' + (7 - index) : 'B' + (index - 6);
    ajouterLog(salle, `Joueur ${roleJoueur === 'A' ? 'SUD' : 'NORD'} joue ${nomCase} (${salle.tablier[index]} graines).`, roleJoueur);
    salle.derniereCaseJouee = index;
    const res_distrib = distribuer(salle, index, roleJoueur);
    capturer(salle, res_distrib, roleJoueur);
    salle.JoueurActuel = roleJoueur === 'A' ? 'B' : 'A';
    verifierFinPartie(salle);
    salle.version++;

    res.json({ ok: true });
});

// Réinitialiser la partie (n'importe quel joueur peut le faire)
app.post('/api/salle/:id/reinit', (req, res) => {
    const salle = salles[req.params.id];
    if (!salle) return res.status(404).json({ erreur: 'Salle introuvable.' });
    const { token } = req.body;
    if (!salle.joueurs[token]) return res.status(403).json({ erreur: 'Token invalide.' });

    salle.tablier = Array(14).fill(5);
    salle.JoueurActuel = 'A';
    salle.scores = { A: 0, B: 0 };
    salle.FINPARTIE = false;
    salle.Messagefin = '';
    salle.derniereCaseJouee = null;
    salle.log = [];
    ajouterLog(salle, 'Nouvelle partie lancée.', 'system');
    salle.version++;
    res.json({ ok: true });
});

// ─────────────────────────────────────────────
// DÉMARRAGE
// ─────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n🎮 Serveur Songo Ekang démarré sur http://localhost:${PORT}`);
    console.log(`   Ouvrez songo-online.html dans votre navigateur.\n`);
});
