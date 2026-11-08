// Remplace les liens d'exemple (familybalance.example.com, domaine inexistant) des ressources
// éducatives de démonstration par de vraies pages d'organismes reconnus.
// Le script ne touche qu'aux ressources qui ont encore l'ancien lien : il peut être relancé
// sans risque, et ne modifie jamais une ressource déjà corrigée par l'administrateur.
//   npm run fix:resources
//   kubectl -n familybalance exec deploy/familybalance-backend -- node src/scripts/fix-resource-links.js
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const EducationalResource = require('../models/EducationalResource');

const FIXES = [
  {
    oldUrl: 'https://familybalance.example.com/articles/regles-ecrans',
    externalUrl: 'https://jeprotegemonenfant.gouv.fr/ecrans/',
    description: 'Plateforme officielle « Je protège mon enfant » : repères par âge et conseils pour fixer ensemble des règles d’écrans en famille.',
  },
  {
    oldUrl: 'https://familybalance.example.com/activities/pause-active',
    externalUrl: 'https://www.quebec.ca/sante/conseils-et-prevention/saines-habitudes-de-vie/utilisation-saine-des-ecrans-chez-les-jeunes',
    description: 'Repères pour une utilisation saine des écrans chez les jeunes : pauses régulières, activité physique et sommeil.',
  },
  {
    oldUrl: 'https://familybalance.example.com/videos/sommeil-smartphone',
    externalUrl: 'https://www.e-sante.fr/sommeil-pourquoi-pas-ecrans-avant-dormir/actualite/1185',
    description: 'Pourquoi éteindre les écrans avant de dormir : effet de la lumière bleue sur l’endormissement et conseils pour une routine du soir.',
    category: 'Fiches pratiques',
  },
  {
    oldUrl: 'https://familybalance.example.com/worksheets/social-media-responsable',
    externalUrl: 'https://www.cnil.fr/fr/5-conseils-pour-proteger-ma-vie-privee-sur-les-reseaux-sociaux',
    description: 'Les 5 conseils de la CNIL pour protéger sa vie privée sur les réseaux sociaux.',
  },
  {
    oldUrl: 'https://familybalance.example.com/podcasts/cyberharcelement',
    externalUrl: 'https://www.sante.fr/node/1239885',
    description: 'Fiche Santé.fr : reconnaître le cyberharcèlement, réagir (captures d’écran, signalement, 3018) et soutenir son enfant.',
    category: 'Fiches pratiques',
  },
  {
    oldUrl: 'https://familybalance.example.com/articles/gestion-crise-numerique',
    externalUrl: 'https://e-enfance.org/',
    description: 'Association e-Enfance et ligne 3018 : aide gratuite et confidentielle en cas de cyberharcèlement, de chantage ou de contenu choquant.',
  },
  {
    oldUrl: 'https://familybalance.example.com/challenges/sans-notifications',
    externalUrl: 'https://pausetonecran.com/',
    description: 'Le défi PAUSE : relever un défi sans écran et suivre une démarche en trois étapes pour un usage plus conscient.',
  },
];

const main = async () => {
  await connectDB();
  let fixed = 0;

  for (const fix of FIXES) {
    const update = { externalUrl: fix.externalUrl, description: fix.description };
    if (fix.category) update.category = fix.category;
    // eslint-disable-next-line no-await-in-loop
    const result = await EducationalResource.updateMany({ externalUrl: fix.oldUrl }, { $set: update });
    fixed += result.modifiedCount;
  }

  const remaining = await EducationalResource.countDocuments({ externalUrl: /example\.(com|org|net)/i });
  console.log(`${fixed} ressource(s) corrigée(s). Liens d'exemple restants : ${remaining}.`);
  await mongoose.disconnect();
};

main().catch(async (error) => {
  console.error('Correction impossible :', error.message);
  await mongoose.disconnect();
  process.exit(1);
});
