// Thèmes de la newsletter et conseils adaptés à chaque tranche d'âge.
// `keywords` sert à retrouver les ressources de la bibliothèque liées au thème.
const NEWSLETTER_THEMES = [
  { key: 'temps-ecran', label: 'Équilibre du temps d’écran', keywords: ['écran', 'ecran', 'temps', 'sommeil', 'equilibre', 'équilibre'] },
  { key: 'reseaux-sociaux', label: 'Réseaux sociaux', keywords: ['réseau', 'reseau', 'social', 'sociaux'] },
  { key: 'cyberharcelement', label: 'Cyberharcèlement', keywords: ['harcèlement', 'harcelement', 'cyber'] },
  { key: 'jeux-video', label: 'Jeux vidéo', keywords: ['jeu', 'jeux', 'gaming', 'pegi'] },
  { key: 'securite', label: 'Sécurité et vie privée', keywords: ['sécurité', 'securite', 'privée', 'privee', 'données', 'mot de passe', 'identité'] },
  { key: 'controle-parental', label: 'Contrôle parental', keywords: ['contrôle', 'controle', 'parental'] },
];

const AGE_BANDS = [
  { key: '3-5', label: '3 à 5 ans', min: 3, max: 5 },
  { key: '6-10', label: '6 à 10 ans', min: 6, max: 10 },
  { key: '11-13', label: '11 à 13 ans', min: 11, max: 13 },
  { key: '14-17', label: '14 à 17 ans', min: 14, max: 18 },
];

// TIPS[thème][tranche d'âge] : un conseil concret et actionnable.
const TIPS = {
  'temps-ecran': {
    '3-5': 'Avant 6 ans, privilégiez des moments d’écran courts, toujours accompagnés, et jamais le matin ni avant la sieste.',
    '6-10': 'Fixez des horaires réguliers (par exemple 1 h après les devoirs) et gardez le repas et le coucher sans écran.',
    '11-13': 'Construisez ensemble un planning de la semaine : l’enfant comprend mieux une règle qu’il a aidé à fixer.',
    '14-17': 'Encouragez votre adolescent à consulter lui-même ses statistiques de temps d’écran et à se fixer ses propres objectifs.',
  },
  'reseaux-sociaux': {
    '3-5': 'À cet âge, pas de réseau social : évitez aussi de publier trop de photos de votre enfant.',
    '6-10': 'Expliquez que la plupart des réseaux sociaux sont interdits avant 13 ans, et pourquoi.',
    '11-13': 'Si votre enfant ouvre un compte, paramétrez-le ensemble en mode privé et parlez des contenus qu’il voit.',
    '14-17': 'Parlez de l’image de soi : les photos parfaites des influenceurs sont souvent retouchées ou mises en scène.',
  },
  cyberharcelement: {
    '3-5': 'Habituez votre enfant à vous raconter ce qu’il voit sur les écrans, sans crainte d’être grondé.',
    '6-10': 'Apprenez à votre enfant à fermer une page et à venir vous voir dès qu’un message le met mal à l’aise.',
    '11-13': 'Rappelez les bons réflexes : ne pas répondre, faire des captures d’écran, bloquer, signaler et en parler.',
    '14-17': 'Assurez votre adolescent qu’en parler ne sera jamais puni : la peur de perdre son téléphone pousse au silence.',
  },
  'jeux-video': {
    '3-5': 'Choisissez des jeux PEGI 3, courts, et jouez avec votre enfant.',
    '6-10': 'Vérifiez le logo PEGI et désactivez les achats intégrés et le chat avec des inconnus.',
    '11-13': 'Intéressez-vous aux jeux de votre enfant : jouer une partie avec lui ouvre le dialogue.',
    '14-17': 'Discutez des achats dans les jeux (« loot boxes ») et fixez ensemble un budget.',
  },
  securite: {
    '3-5': 'Utilisez des applications adaptées aux jeunes enfants et gardez la tablette en mode avion.',
    '6-10': 'Apprenez à votre enfant à ne jamais donner son nom, son adresse ou son école en ligne.',
    '11-13': 'Aidez votre enfant à créer des mots de passe longs et différents pour chaque compte.',
    '14-17': 'Vérifiez ensemble les autorisations des applications et la géolocalisation du téléphone.',
  },
  'controle-parental': {
    '3-5': 'Activez le contrôle parental intégré à la tablette ou à la console avant la première utilisation.',
    '6-10': 'Le contrôle parental filtre les contenus, mais il ne remplace pas le dialogue : expliquez pourquoi il existe.',
    '11-13': 'Réglez le contrôle parental avec votre enfant et allégez-le progressivement quand la confiance s’installe.',
    '14-17': 'Privilégiez la confiance et des règles discutées plutôt qu’une surveillance cachée.',
  },
};

const FREQUENCIES = { weekly: 7, monthly: 30 };

module.exports = { NEWSLETTER_THEMES, AGE_BANDS, TIPS, FREQUENCIES };
