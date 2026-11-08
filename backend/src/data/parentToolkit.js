// Modèles proposés dans la boîte à outils familiale. Le parent les reprend en un clic,
// puis les personnalise librement.

// Contrat numérique : une règle (le domaine) et l'engagement correspondant.
const CONTRACT_RULE_TEMPLATES = [
  { rule: 'Temps d’écran', engagement: 'Maximum 2 heures par jour, selon l’âge.' },
  { rule: 'Pendant les repas', engagement: 'Aucun téléphone ni écran à table.' },
  { rule: 'Avant de dormir', engagement: 'Arrêter les écrans 1 heure avant le coucher.' },
  { rule: 'La nuit', engagement: 'Le téléphone dort hors de la chambre.' },
  { rule: 'Réseaux sociaux', engagement: 'Respecter les règles de sécurité et garder un compte privé.' },
  { rule: 'Internet', engagement: 'Ne pas partager ses informations personnelles.' },
  { rule: 'Jeux vidéo', engagement: 'Respecter l’âge PEGI et aucun achat sans accord.' },
  { rule: 'Devoirs', engagement: 'Les devoirs passent avant les loisirs sur écran.' },
  { rule: 'En cas de problème', engagement: 'Parler à un parent de tout ce qui choque ou inquiète en ligne.' },
  { rule: 'Exemple des parents', engagement: 'Les parents respectent aussi les règles du contrat.' },
];

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// Planning type : horaires autorisés et durée maximale par jour (0 = lundi).
const DEFAULT_SCREEN_PLAN = [
  { day: 0, slots: [{ start: '17:00', end: '18:00' }], maxMinutes: 60 },
  { day: 1, slots: [{ start: '17:00', end: '18:00' }], maxMinutes: 60 },
  { day: 2, slots: [{ start: '14:00', end: '16:00' }], maxMinutes: 120 },
  { day: 3, slots: [{ start: '17:00', end: '18:00' }], maxMinutes: 60 },
  { day: 4, slots: [{ start: '17:00', end: '19:00' }], maxMinutes: 120 },
  { day: 5, slots: [{ start: '10:00', end: '12:00' }], maxMinutes: 120 },
  { day: 6, slots: [{ start: '15:00', end: '17:00' }], maxMinutes: 120 },
];

module.exports = { CONTRACT_RULE_TEMPLATES, DAYS, DEFAULT_SCREEN_PLAN };
