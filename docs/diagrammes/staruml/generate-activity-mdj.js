// Génère FamilyBalance-Activites.mdj (StarUML) contenant les 4 diagrammes d'activité.
// Usage : node generate-activity-mdj.js
const fs = require('fs');
const path = require('path');

let seq = 0;
const id = () => 'FBACT' + (++seq).toString(36).padStart(6, '0') + Math.random().toString(36).slice(2, 8);
const ref = (o) => ({ $ref: o._id });

// ---------------------------------------------------------------------------
// Définition des processus
// n(type, id, lane, label) ; e(from, to, guard)
// types : init, final, action, decision, merge, fork, join
// ---------------------------------------------------------------------------
function proc(name, lanes, build) {
  const nodes = [], edges = [];
  const n = (type, key, lane, label = '') => nodes.push({ type, key, lane, label });
  const e = (from, to, guard = '') => edges.push({ from, to, guard });
  build(n, e);
  return { name, lanes, nodes, edges };
}

const processes = [
  proc('Inscription et connexion (MFA)', ['Utilisateur', 'Système'], (n, e) => {
    const U = 'Utilisateur', S = 'Système';
    n('init', 'i', U);
    n('decision', 'd1', U);
    n('action', 'a1', U, "Remplir le formulaire d'inscription (parent ou spécialiste)");
    n('decision', 'd2', S);
    n('action', 'a2', S, 'Afficher les erreurs de saisie');
    n('final', 'f1', S);
    n('action', 'a3', S, 'Chiffrer le mot de passe (bcrypt) et créer le compte non vérifié');
    n('action', 'a4', S, 'Envoyer le lien de confirmation (usage unique, 24 h)');
    n('action', 'a5', U, "Cliquer sur le lien reçu par e-mail");
    n('decision', 'd3', S);
    n('action', 'a6', S, 'Afficher « lien invalide ou expiré »');
    n('final', 'f2', S);
    n('action', 'a7', S, 'Activer le compte');
    n('merge', 'm1', U);
    n('action', 'a8', U, 'Saisir e-mail et mot de passe');
    n('decision', 'd4', S);
    n('action', 'a9', S, 'Refuser la connexion (limite : 120 requêtes / 15 min)');
    n('final', 'f3', S);
    n('action', 'a10', S, "Générer un code MFA à 6 chiffres (10 min) et l'envoyer par e-mail");
    n('merge', 'm2', U);
    n('action', 'a11', U, 'Saisir le code MFA');
    n('action', 'a12', S, 'Vérifier le code');
    n('decision', 'd5', S);
    n('action', 'a13', S, "Créer le jeton d'accès JWT (15 min) et le jeton de rafraîchissement (7 j, cookie HttpOnly)");
    n('action', 'a14', S, 'Rediriger vers l\'espace selon le rôle');
    n('action', 'a15', U, 'Accéder à son tableau de bord');
    n('final', 'f4', U);
    n('action', 'a16', S, 'Bloquer le challenge MFA');
    n('final', 'f5', S);

    e('i', 'd1');
    e('d1', 'a1', 'nouvel utilisateur');
    e('d1', 'm1', 'compte existant');
    e('a1', 'd2');
    e('d2', 'a2', 'données invalides');
    e('a2', 'f1');
    e('d2', 'a3', 'données valides');
    e('a3', 'a4'); e('a4', 'a5'); e('a5', 'd3');
    e('d3', 'a6', 'lien invalide ou expiré');
    e('a6', 'f2');
    e('d3', 'a7', 'lien valide');
    e('a7', 'm1');
    e('m1', 'a8'); e('a8', 'd4');
    e('d4', 'a9', 'identifiants incorrects ou compte non vérifié');
    e('a9', 'f3');
    e('d4', 'a10', 'identifiants corrects');
    e('a10', 'm2'); e('m2', 'a11'); e('a11', 'a12'); e('a12', 'd5');
    e('d5', 'm2', 'code incorrect et < 5 essais');
    e('d5', 'a13', 'code valide');
    e('a13', 'a14'); e('a14', 'a15'); e('a15', 'f4');
    e('d5', 'a16', 'code expiré ou 5 essais');
    e('a16', 'f5');
  }),

  proc('Questionnaire adaptatif et calcul du score', ['Parent / Adolescent', 'Système'], (n, e) => {
    const P = 'Parent / Adolescent', S = 'Système';
    n('init', 'i', P);
    n('action', 'a1', P, 'Ouvrir le module « Questionnaire »');
    n('decision', 'd1', P);
    n('action', 'a2', P, 'Choisir la personne évaluée (soi-même ou un enfant rattaché)');
    n('merge', 'm1', P);
    n('action', 'a3', P, "Choisir le domaine (Émotions, Comportements, Social, Temps d'écran)");
    n('decision', 'd2', S);
    n('action', 'a4', S, "Refuser l'accès");
    n('final', 'f1', S);
    n('action', 'a5', S, "Déterminer la tranche d'âge (3-6, 7-11, 12-15, 16-18 ans)");
    n('decision', 'd3', S);
    n('action', 'a6', S, 'Reprendre la session et ses réponses enregistrées');
    n('action', 'a7', S, 'Créer une nouvelle session');
    n('merge', 'm2', S);
    n('merge', 'm3', S);
    n('action', 'a8', S, 'Afficher la question suivante (âge, domaine, règles de branchement)');
    n('action', 'a9', P, 'Répondre à la question');
    n('action', 'a10', S, 'Enregistrer la réponse et la progression');
    n('decision', 'd4', S);
    n('action', 'a11', P, 'Terminer le questionnaire');
    n('action', 'a12', S, 'Combiner le dernier questionnaire de chaque domaine (90 derniers jours)');
    n('action', 'a13', S, 'Calculer les 4 sous-scores (comportemental, émotionnel, social, parental)');
    n('action', 'a14', S, "Appliquer la pondération selon l'âge et calculer le score global / 100");
    n('action', 'a15', S, 'Enregistrer le ScoreRecord');
    n('decision', 'd5', S);
    n('action', 'a16', S, 'Niveau vert : équilibre sain');
    n('action', 'a17', S, 'Niveau orange : vigilance légère');
    n('action', 'a18', S, 'Niveau orange : risque modéré');
    n('action', 'a19', S, 'Niveau rouge : risque élevé');
    n('action', 'a20', S, 'Créer une alerte (RiskAlert) et notifier le parent (Socket.IO)');
    n('merge', 'm4', S);
    n('action', 'a21', S, 'Générer les recommandations (sous-scores les plus faibles)');
    n('action', 'a22', P, "Consulter les résultats, les domaines à compléter et l'historique");
    n('decision', 'd6', P);
    n('action', 'a23', S, 'Générer le bilan PDF');
    n('action', 'a24', P, 'Télécharger le bilan PDF');
    n('merge', 'm5', P);
    n('final', 'f2', P);

    e('i', 'a1'); e('a1', 'd1');
    e('d1', 'a2', 'parent');
    e('d1', 'm1', 'adolescent');
    e('a2', 'm1'); e('m1', 'a3'); e('a3', 'd2');
    e('d2', 'a4', 'enfant non rattaché au parent');
    e('a4', 'f1');
    e('d2', 'a5', 'accès autorisé');
    e('a5', 'd3');
    e('d3', 'a6', 'session en cours');
    e('d3', 'a7', 'aucune session');
    e('a6', 'm2'); e('a7', 'm2'); e('m2', 'm3');
    e('m3', 'a8'); e('a8', 'a9'); e('a9', 'a10'); e('a10', 'd4');
    e('d4', 'm3', 'questions restantes');
    e('d4', 'a11', 'toutes les questions répondues');
    e('a11', 'a12'); e('a12', 'a13'); e('a13', 'a14'); e('a14', 'a15'); e('a15', 'd5');
    e('d5', 'a16', 'score ≥ 75');
    e('d5', 'a17', '50 ≤ score < 75');
    e('d5', 'a18', '25 ≤ score < 50');
    e('d5', 'a19', 'score < 25');
    e('a19', 'a20');
    e('a16', 'm4'); e('a17', 'm4'); e('a18', 'm4'); e('a20', 'm4');
    e('m4', 'a21'); e('a21', 'a22'); e('a22', 'd6');
    e('d6', 'a23', 'export demandé');
    e('a23', 'a24'); e('a24', 'm5');
    e('d6', 'm5', 'sans export');
    e('m5', 'f2');
  }),

  proc('Téléconsultation', ['Patient (parent / adolescent)', 'Système', 'Spécialiste'], (n, e) => {
    const P = 'Patient (parent / adolescent)', S = 'Système', Sp = 'Spécialiste';
    n('init', 'i', P);
    n('action', 'a1', P, "Consulter l'annuaire des spécialistes");
    n('action', 'a2', P, 'Filtrer (spécialisation, ville, tarif maximum en DT)');
    n('action', 'a3', P, 'Choisir un spécialiste');
    n('action', 'a4', S, 'Calculer les créneaux disponibles (disponibilités hebdomadaires, 30 min)');
    n('action', 'a5', P, 'Choisir un créneau et réserver');
    n('decision', 'd1', S);
    n('action', 'a6', S, 'Refuser la réservation (pas de double réservation)');
    n('final', 'f1', S);
    n('action', 'a7', S, 'Créer le rendez-vous et notifier le spécialiste (Socket.IO)');
    n('decision', 'd2', P);
    n('action', 'a8', P, 'Partager le bilan FamilyBalance');
    n('action', 'a9', S, 'Rendre le bilan visible au spécialiste');
    n('merge', 'm1', Sp);
    n('action', 'a10', Sp, 'Consulter la demande (et le bilan s\'il est partagé)');
    n('decision', 'd3', Sp);
    n('action', 'a11', S, 'Mettre à jour le rendez-vous et notifier le patient');
    n('final', 'f2', S);
    n('fork', 'fk1', S);
    n('action', 'a12', P, 'Échanger par messagerie sécurisée');
    n('action', 'a13', Sp, 'Répondre par messagerie sécurisée');
    n('join', 'jn1', S);
    n('action', 'a14', S, 'Chiffrer les messages (AES-256-GCM) et notifier le destinataire');
    n('action', 'a15', S, 'Ouvrir la salle Jitsi Meet du rendez-vous');
    n('fork', 'fk2', S);
    n('action', 'a16', P, 'Rejoindre la visioconférence');
    n('action', 'a17', Sp, 'Rejoindre la visioconférence');
    n('join', 'jn2', S);
    n('action', 'a18', Sp, 'Mener la consultation');
    n('action', 'a19', Sp, 'Suivre le patient dans son tableau de bord (scores, alertes)');
    n('final', 'f3', Sp);

    e('i', 'a1'); e('a1', 'a2'); e('a2', 'a3'); e('a3', 'a4'); e('a4', 'a5'); e('a5', 'd1');
    e('d1', 'a6', 'créneau déjà réservé');
    e('a6', 'f1');
    e('d1', 'a7', 'créneau libre');
    e('a7', 'd2');
    e('d2', 'a8', 'partage du bilan');
    e('a8', 'a9'); e('a9', 'm1');
    e('d2', 'm1', 'sans partage');
    e('m1', 'a10'); e('a10', 'd3');
    e('d3', 'a11', 'annulation ou déplacement');
    e('a11', 'f2');
    e('d3', 'fk1', 'rendez-vous confirmé');
    e('fk1', 'a12'); e('fk1', 'a13');
    e('a12', 'jn1'); e('a13', 'jn1');
    e('jn1', 'a14'); e('a14', 'a15'); e('a15', 'fk2');
    e('fk2', 'a16'); e('fk2', 'a17');
    e('a16', 'jn2'); e('a17', 'jn2');
    e('jn2', 'a18'); e('a18', 'a19'); e('a19', 'f3');
  }),

  proc('Gestion des ressources éducatives', ['Administrateur', 'Système', 'Parent / Adolescent'], (n, e) => {
    const A = 'Administrateur', S = 'Système', F = 'Parent / Adolescent';
    n('init', 'i', A);
    n('action', 'a1', A, 'Ouvrir la gestion des ressources');
    n('action', 'a2', A, "Saisir la ressource (article, vidéo, guide PDF ou lien ; catégorie, âge, niveau)");
    n('decision', 'd1', S);
    n('action', 'a3', S, 'Afficher les erreurs');
    n('final', 'f1', S);
    n('action', 'a4', S, 'Enregistrer la ressource en brouillon');
    n('decision', 'd2', A);
    n('action', 'a10', A, 'Laisser en brouillon (invisible pour les familles)');
    n('final', 'f3', A);
    n('action', 'a5', S, 'Passer la ressource à « publiée »');
    n('action', 'a6', S, 'Notifier les familles (Socket.IO)');
    n('action', 'a7', F, 'Rechercher et filtrer (mot-clé, catégorie, format, âge, niveau)');
    n('action', 'a8', F, 'Consulter / télécharger la ressource');
    n('decision', 'd3', F);
    n('action', 'a9', S, 'Enregistrer le favori');
    n('merge', 'm1', F);
    n('final', 'f2', F);

    e('i', 'a1'); e('a1', 'a2'); e('a2', 'd1');
    e('d1', 'a3', 'données invalides (fichier non conforme, lien non http/https)');
    e('a3', 'f1');
    e('d1', 'a4', 'données valides');
    e('a4', 'd2');
    e('d2', 'a5', 'publier');
    e('d2', 'a10', 'garder en brouillon');
    e('a10', 'f3');
    e('a5', 'a6'); e('a6', 'a7'); e('a7', 'a8'); e('a8', 'd3');
    e('d3', 'a9', 'ajout aux favoris');
    e('d3', 'm1', 'sans favori');
    e('a9', 'm1'); e('m1', 'f2');
  }),
];

processes.push(
  proc('Gestion des questionnaires', ['Administrateur', 'Système', 'Parent / Adolescent'], (n, e) => {
    const A = 'Administrateur', S = 'Système', F = 'Parent / Adolescent';
    n('init', 'i', A);
    n('action', 'a1', A, 'Ouvrir la page « Questionnaires »');
    n('action', 'a2', S, "Afficher les questions et le tableau tranche d'âge × dimension");
    n('decision', 'd1', A);
    n('action', 'c1', S, 'Afficher le détail : réponses et scores, enchaînement, nombre de réponses');
    n('final', 'fc', S);
    n('merge', 'm0', A);
    n('action', 'a3', A, "Saisir la dimension, les tranches d'âge, le type et l'intitulé");
    n('decision', 'd2', A);
    n('action', 'a4', A, 'Saisir les réponses et leur score (0 à 100)');
    n('action', 'a5', A, "Indiquer si l'échelle est inversée");
    n('merge', 'm1', A);
    n('decision', 'd3', S);
    n('action', 'a6', S, 'Afficher les erreurs par champ');
    n('action', 'a7', S, 'Enregistrer la question (placée à la fin par défaut)');
    n('decision', 'd5', S);
    n('action', 'a8', S, "Refuser : au moins une question active par tranche d'âge et dimension");
    n('final', 'f1', S);
    n('action', 'a9', S, 'Désactiver la question (elle n\'est plus posée)');
    n('decision', 'd6', S);
    n('action', 'a10', S, "Refuser : au moins une question active par tranche d'âge et dimension");
    n('final', 'f2', S);
    n('action', 'a11', S, 'Retirer la question (les réponses déjà données restent dans les bilans)');
    n('merge', 'm2', S);
    n('action', 'a12', S, 'Mettre à jour le tableau de suivi');
    n('action', 'a13', F, "Répondre au questionnaire (questions actives de sa tranche d'âge)");
    n('action', 'a14', S, 'Enregistrer le score de chaque réponse et calculer les sous-scores');
    n('final', 'f3', S);

    e('i', 'a1'); e('a1', 'a2'); e('a2', 'd1');
    e('d1', 'c1', 'consulter');
    e('c1', 'fc');
    e('d1', 'm0', 'ajouter ou modifier');
    e('m0', 'a3'); e('a3', 'd2');
    e('d2', 'a4', 'choix unique');
    e('d2', 'a5', 'échelle de 1 à 5');
    e('d2', 'm1', 'réponse libre');
    e('a4', 'm1'); e('a5', 'm1');
    e('m1', 'd3');
    e('d3', 'a6', 'données invalides');
    e('a6', 'm0');
    e('d3', 'a7', 'données valides');
    e('a7', 'm2');
    e('d1', 'd5', 'désactiver');
    e('d5', 'a8', 'dernière question active de la dimension');
    e('a8', 'f1');
    e('d5', 'a9', 'autre question active');
    e('a9', 'm2');
    e('d1', 'd6', 'supprimer');
    e('d6', 'a10', 'dernière question active de la dimension');
    e('a10', 'f2');
    e('d6', 'a11', 'autre question active');
    e('a11', 'm2');
    e('m2', 'a12'); e('a12', 'a13'); e('a13', 'a14'); e('a14', 'f3');
  })
);

// ---------------------------------------------------------------------------
// Mise en page : rangs (plus long chemin, sans les arcs de retour), couloirs
// verticaux, jusqu'à 3 colonnes par couloir.
// ---------------------------------------------------------------------------
const SIZE = {
  init: [20, 20], final: [26, 26], decision: [30, 40], merge: [30, 40],
  fork: [160, 8], join: [160, 8], action: [210, 40],
};
const COL_W = 250, ROW_GAP = 42, TOP = 40, HEADER = 50, MARGIN = 20, MAX_SLOTS = 3;

// estimation du nombre de lignes (Arial 13 gras ≈ 7,3 px par caractère)
function textLines(text, width) {
  const max = Math.floor(width / 7.3);
  let lines = 1, cur = 0;
  for (const w of text.split(' ')) {
    if (cur && cur + 1 + w.length > max) { lines++; cur = w.length; } else cur += (cur ? 1 : 0) + w.length;
  }
  return lines;
}

function layout(p) {
  const byKey = Object.fromEntries(p.nodes.map((x) => [x.key, x]));
  const out = Object.fromEntries(p.nodes.map((x) => [x.key, []]));
  p.edges.forEach((ed) => out[ed.from].push(ed));
  // arcs de retour (boucles) par parcours en profondeur
  const state = {};
  (function dfs(k) {
    state[k] = 1;
    for (const ed of out[k]) {
      if (state[ed.to] === 1) ed.back = true;
      else if (!state[ed.to]) dfs(ed.to);
    }
    state[k] = 2;
  })(p.nodes[0].key);
  // ordre topologique
  const indeg = Object.fromEntries(p.nodes.map((x) => [x.key, 0]));
  p.edges.filter((x) => !x.back).forEach((x) => indeg[x.to]++);
  const queue = p.nodes.filter((x) => indeg[x.key] === 0).map((x) => x.key);
  const order = [];
  while (queue.length) {
    const k = queue.shift(); order.push(k);
    for (const ed of out[k]) if (!ed.back && --indeg[ed.to] === 0) queue.push(ed.to);
  }
  const occupied = {};
  for (const k of order) {
    const node = byKey[k];
    const preds = p.edges.filter((x) => !x.back && x.to === k).map((x) => byKey[x.from]);
    let rank = preds.length ? Math.max(...preds.map((x) => x.rank)) + 1 : 0;
    // une branche reste dans la colonne de son prédécesseur si possible
    const prefSlot = preds.length === 1 && preds[0].lane === node.lane ? preds[0].slot : 0;
    for (;;) {
      const slots = [prefSlot, ...[0, 1, 2].filter((s) => s !== prefSlot)];
      const free = slots.find((s) => !occupied[`${rank}|${node.lane}|${s}`]);
      if (free !== undefined && (node.type !== 'fork' && node.type !== 'join' || free === 0)) {
        node.rank = rank; node.slot = free; occupied[`${rank}|${node.lane}|${free}`] = true; break;
      }
      rank++;
    }
  }
  // largeur des couloirs selon le nombre de colonnes utilisées
  const lanes = p.lanes.map((name) => {
    const used = p.nodes.filter((x) => x.lane === name).map((x) => x.slot);
    return { name, cols: Math.min(MAX_SLOTS, Math.max(...used, 0) + 1) };
  });
  let x = MARGIN;
  for (const l of lanes) { l.left = x; l.width = l.cols * COL_W + 40; x += l.width; }
  const laneOf = Object.fromEntries(lanes.map((l) => [l.name, l]));
  const maxRank = Math.max(...p.nodes.map((x) => x.rank));
  for (const node of p.nodes) {
    let [w, h] = SIZE[node.type];
    if (node.type === 'action') h = Math.max(h, textLines(node.label, w - 12) * 15 + 18);
    node.w = w; node.h = h;
  }
  // hauteur de chaque rang = plus haut nœud du rang
  const rankY = [];
  let y = TOP + HEADER + 20;
  for (let r = 0; r <= maxRank; r++) {
    const hMax = Math.max(20, ...p.nodes.filter((x) => x.rank === r).map((x) => x.h));
    rankY[r] = y + hMax / 2;
    y += hMax + ROW_GAP;
  }
  for (const node of p.nodes) {
    const l = laneOf[node.lane];
    const cx = l.left + 20 + node.slot * COL_W + COL_W / 2;
    const cy = rankY[node.rank];
    Object.assign(node, { left: Math.round(cx - node.w / 2), top: Math.round(cy - node.h / 2), cx, cy });
  }
  const height = y - TOP + 10;
  lanes.forEach((l) => { l.top = TOP; l.height = height; });
  return { byKey, lanes };
}

// ---------------------------------------------------------------------------
// Construction du projet StarUML
// ---------------------------------------------------------------------------
const TYPES = {
  init: 'UMLInitialNode', final: 'UMLActivityFinalNode', action: 'UMLAction',
  decision: 'UMLDecisionNode', merge: 'UMLMergeNode', fork: 'UMLForkNode', join: 'UMLJoinNode',
};
const FONT = 'Arial;13;0';

const project = { _type: 'Project', _id: id(), name: 'FamilyBalance - Diagrammes d\'activité', ownedElements: [] };
const model = { _type: 'UMLModel', _id: id(), _parent: ref(project), name: 'Diagrammes d\'activité', ownedElements: [] };
project.ownedElements.push(model);

processes.forEach((p, idx) => {
  const { byKey, lanes } = layout(p);
  const activity = { _type: 'UMLActivity', _id: id(), _parent: ref(model), name: p.name, ownedElements: [], nodes: [], edges: [], groups: [] };
  model.ownedElements.push(activity);
  const diagram = { _type: 'UMLActivityDiagram', _id: id(), _parent: ref(activity), name: `DA${idx + 1} - ${p.name}`, ownedViews: [] };
  if (idx === 0) diagram.defaultDiagram = true;
  activity.ownedElements.push(diagram);

  // couloirs (partitions)
  const laneView = {};
  for (const l of lanes) {
    const part = { _type: 'UMLActivityPartition', _id: id(), _parent: ref(activity), name: l.name };
    activity.groups.push(part);
    const v = {
      _type: 'UMLSwimlaneView', _id: id(), _parent: ref(diagram), model: ref(part), font: FONT,
      left: l.left, top: l.top, width: l.width, height: l.height, isVertical: true, containedViews: [],
    };
    diagram.ownedViews.push(v);
    laneView[l.name] = v;
  }

  // nœuds
  for (const node of p.nodes) {
    const m = { _type: TYPES[node.type], _id: id(), _parent: ref(activity), name: node.label };
    activity.nodes.push(m);
    const lv = laneView[node.lane];
    const v = {
      _type: node.type === 'action' ? 'UMLActionView' : 'UMLControlNodeView',
      _id: id(), _parent: ref(diagram), model: ref(m), font: FONT,
      left: node.left, top: node.top, width: node.w, height: node.h,
      containerView: ref(lv),
    };
    if (node.type === 'action') {
      // compartiment de nom fourni avec une largeur réelle : sinon StarUML calcule
      // la hauteur du texte avec une largeur nulle (un mot par ligne).
      v.wordWrap = true;
      const nc = { _type: 'UMLNameCompartmentView', _id: id(), _parent: ref(v), model: ref(m), font: FONT, parentStyle: true,
        left: node.left, top: node.top, width: node.w, height: node.h, subViews: [] };
      const label = (text, visible) => {
        const lb = { _type: 'LabelView', _id: id(), _parent: ref(nc), font: FONT, parentStyle: true, visible,
          left: node.left + 5, top: node.top + 5, width: node.w - 10, height: visible ? node.h - 10 : 0,
          text, horizontalAlignment: 2, wordWrap: true };
        nc.subViews.push(lb);
        return ref(lb);
      };
      nc.stereotypeLabel = label('', false);
      nc.nameLabel = label(node.label, true);
      nc.namespaceLabel = label('', false);
      nc.propertyLabel = label('', false);
      v.subViews = [nc];
      v.nameCompartment = ref(nc);
    }
    lv.containedViews.push(ref(v));
    diagram.ownedViews.push(v);
    node.m = m; node.v = v;
  }

  // flux de contrôle
  for (const ed of p.edges) {
    const s = byKey[ed.from], t = byKey[ed.to];
    const flow = { _type: 'UMLControlFlow', _id: id(), _parent: ref(activity), source: ref(s.m), target: ref(t.m) };
    if (ed.guard) flow.guard = ed.guard;
    activity.edges.push(flow);
    let pts;
    if (ed.back) {
      // boucle : sortie à droite, remontée, entrée à droite de la cible
      const xr = Math.max(s.left + s.w, t.left + t.w) + 40;
      pts = [[s.left + s.w, s.cy], [xr, s.cy], [xr, t.cy], [t.left + t.w, t.cy]];
    } else if (Math.abs(s.cx - t.cx) < 1 && t.rank - s.rank > 1) {
      // même colonne mais rangs éloignés : contournement par la gauche
      const xl = s.cx - COL_W / 2 + 8;
      pts = [[s.left, s.cy], [xl, s.cy], [xl, t.cy], [t.left, t.cy]];
    } else if (Math.abs(s.cx - t.cx) < 1) {
      pts = [[s.cx, s.top + s.h], [t.cx, t.top]];
    } else if (s.type === 'decision') {
      // depuis un losange : sortie latérale puis descente
      const sx = t.cx > s.cx ? s.left + s.w : s.left;
      pts = [[sx, s.cy], [t.cx, s.cy], [t.cx, t.top]];
    } else if (t.type === 'merge' || t.type === 'join') {
      // vers une fusion : descente puis entrée latérale
      const tx = t.type === 'join' ? t.cx : (s.cx > t.cx ? t.left + t.w : t.left);
      pts = t.type === 'join'
        ? [[s.cx, s.top + s.h], [s.cx, t.top]]
        : [[s.cx, s.top + s.h], [s.cx, t.cy], [tx, t.cy]];
    } else {
      const midY = Math.round((s.top + s.h + t.top) / 2);
      pts = [[s.cx, s.top + s.h], [s.cx, midY], [t.cx, midY], [t.cx, t.top]];
    }
    diagram.ownedViews.push({
      _type: 'UMLControlFlowView', _id: id(), _parent: ref(diagram), model: ref(flow), font: FONT,
      head: ref(t.v), tail: ref(s.v), lineStyle: 0,
      points: pts.map(([x, y]) => `${Math.round(x)}:${Math.round(y)}`).join(';'),
    });
  }
});

const outFile = path.join(__dirname, 'FamilyBalance-Activites.mdj');
fs.writeFileSync(outFile, JSON.stringify(project, null, '\t'));
console.log('Écrit :', outFile);
