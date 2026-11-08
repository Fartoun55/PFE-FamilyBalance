const { sendDueNewsletters } = require('../services/educationService');

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // vérification toutes les heures
const FIRST_CHECK_DELAY_MS = 60 * 1000;

/**
 * Envoi périodique de la newsletter aux parents abonnés (hebdomadaire ou mensuelle).
 * Désactivable avec NEWSLETTER_SCHEDULER=off (tests, environnement sans e-mail).
 */
const startNewsletterScheduler = () => {
  if (process.env.NEWSLETTER_SCHEDULER === 'off' || process.env.NODE_ENV === 'test') return null;

  const run = async () => {
    try {
      const sent = await sendDueNewsletters();
      if (sent) {
        // eslint-disable-next-line no-console
        console.log(`[newsletter] ${sent} newsletter(s) envoyée(s).`);
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('[newsletter] Échec de l’envoi périodique :', error.message);
    }
  };

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref();
  return setInterval(run, CHECK_INTERVAL_MS).unref();
};

module.exports = { startNewsletterScheduler };
