const asyncHandler = require('../utils/asyncHandler');
const {
  getResourceLibrary,
  getPublishedCategories,
  listAllResourcesForAdmin,
  createResource,
  updateResource,
  deleteResource,
  setResourceStatus,
  listFavorites,
  addFavorite,
  removeFavorite,
  getLearningLevels,
  submitQuiz,
  getToolbox,
  getToolboxTemplates,
  createDigitalContract,
  createScreenSchedule,
  updateToolboxItem,
  deleteToolboxItem,
  validateContract,
  getNewsletterSettings,
  updateNewsletterSubscription,
  generateNewsletterPreview,
  getNewsletterHistory,
  getNewsletterById,
  sendNewsletterNow,
  unsubscribeByToken,
} = require('../services/educationService');

const optionalNumber = (value) => (value === undefined || value === '' ? undefined : Number(value));

const resources = asyncHandler(async (req, res) => {
  const library = await getResourceLibrary({
    age: optionalNumber(req.query.age),
    ageFrom: optionalNumber(req.query.ageFrom),
    ageTo: optionalNumber(req.query.ageTo),
    category: req.query.category ? String(req.query.category) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    level: req.query.level ? String(req.query.level) : undefined,
  });

  res.status(200).json({
    status: 'success',
    count: library.length,
    resources: library,
  });
});

const categories = asyncHandler(async (_req, res) => {
  const list = await getPublishedCategories();

  res.status(200).json({
    status: 'success',
    categories: list,
  });
});

const favorites = asyncHandler(async (req, res) => {
  const result = await listFavorites(req.user);

  res.status(200).json({ status: 'success', ...result });
});

const favoriteAdd = asyncHandler(async (req, res) => {
  await addFavorite(req.user, req.params.id);

  res.status(200).json({ status: 'success', message: 'Ressource ajoutée aux favoris.' });
});

const favoriteRemove = asyncHandler(async (req, res) => {
  await removeFavorite(req.user, req.params.id);

  res.status(200).json({ status: 'success', message: 'Ressource retirée des favoris.' });
});

// --- Administration des ressources ------------------------------------------------

const adminListResources = asyncHandler(async (_req, res) => {
  const list = await listAllResourcesForAdmin();

  res.status(200).json({
    status: 'success',
    count: list.length,
    resources: list,
  });
});

const adminCreateResource = asyncHandler(async (req, res) => {
  const resource = await createResource(req.user, req.body, req.file);

  res.status(201).json({
    status: 'success',
    message: 'Ressource créée en brouillon.',
    resource,
  });
});

const adminUpdateResource = asyncHandler(async (req, res) => {
  const resource = await updateResource(req.params.id, req.body, req.file);

  res.status(200).json({
    status: 'success',
    message: 'Ressource mise à jour.',
    resource,
  });
});

const adminDeleteResource = asyncHandler(async (req, res) => {
  await deleteResource(req.params.id);

  res.status(200).json({
    status: 'success',
    message: 'Ressource supprimée.',
  });
});

const adminPublishResource = asyncHandler(async (req, res) => {
  const resource = await setResourceStatus(req.params.id, 'published');

  res.status(200).json({
    status: 'success',
    message: 'Ressource publiée.',
    resource,
  });
});

const adminUnpublishResource = asyncHandler(async (req, res) => {
  const resource = await setResourceStatus(req.params.id, 'draft');

  res.status(200).json({
    status: 'success',
    message: 'Ressource repassée en brouillon.',
    resource,
  });
});

// --- Parcours e-learning ------------------------------------------------------------

const learningLevels = asyncHandler(async (req, res) => {
  const result = await getLearningLevels(req.user);

  res.status(200).json({ status: 'success', ...result });
});

const quizSubmit = asyncHandler(async (req, res) => {
  const result = await submitQuiz(req.user, req.params.levelId, req.params.courseId, req.body?.answers);

  res.status(200).json({
    status: 'success',
    message: result.passed ? 'Quiz réussi, cours terminé.' : 'Quiz non réussi : relisez le cours et réessayez.',
    ...result,
  });
});

// --- Boîte à outils familiale ---------------------------------------------------------

const toolbox = asyncHandler(async (req, res) => {
  const items = await getToolbox(req.user);

  res.status(200).json({
    status: 'success',
    count: items.length,
    items,
  });
});

const toolboxTemplates = asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', templates: getToolboxTemplates() });
});

const createContract = asyncHandler(async (req, res) => {
  const item = await createDigitalContract(req.user, req.body);

  res.status(201).json({
    status: 'success',
    message: 'Contrat numérique créé.',
    item,
  });
});

const createSchedule = asyncHandler(async (req, res) => {
  const item = await createScreenSchedule(req.user, req.body);

  res.status(201).json({
    status: 'success',
    message: 'Planning d\'utilisation des écrans créé.',
    item,
  });
});

const updateToolboxEntry = asyncHandler(async (req, res) => {
  const item = await updateToolboxItem(req.user, req.params.id, req.body);

  res.status(200).json({
    status: 'success',
    message: item.itemType === 'contract' ? 'Contrat mis à jour : il doit être validé à nouveau.' : 'Planning mis à jour.',
    item,
  });
});

const deleteToolboxEntry = asyncHandler(async (req, res) => {
  await deleteToolboxItem(req.user, req.params.id);

  res.status(200).json({ status: 'success', message: 'Élément supprimé.' });
});

const validateToolboxContract = asyncHandler(async (req, res) => {
  const item = await validateContract(req.user, req.params.id);

  res.status(200).json({ status: 'success', message: 'Contrat validé.', item });
});

// --- Newsletter personnalisée -------------------------------------------------------

const newsletterSettings = asyncHandler(async (req, res) => {
  const result = await getNewsletterSettings(req.user);

  res.status(200).json({ status: 'success', ...result });
});

const newsletterSubscriptionUpdate = asyncHandler(async (req, res) => {
  const subscription = await updateNewsletterSubscription(req.user, req.body || {});

  res.status(200).json({
    status: 'success',
    message: subscription.subscribed ? 'Préférences de newsletter enregistrées.' : 'Vous êtes désabonné de la newsletter.',
    subscription,
  });
});

const newsletterPreview = asyncHandler(async (req, res) => {
  const newsletter = await generateNewsletterPreview(req.user);

  res.status(200).json({ status: 'success', newsletter });
});

const newsletterHistory = asyncHandler(async (req, res) => {
  const history = await getNewsletterHistory(req.user);

  res.status(200).json({ status: 'success', count: history.length, history });
});

const newsletterById = asyncHandler(async (req, res) => {
  const newsletter = await getNewsletterById(req.user, req.params.id);

  res.status(200).json({ status: 'success', newsletter });
});

const newsletterSend = asyncHandler(async (req, res) => {
  const result = await sendNewsletterNow(req.user);

  res.status(200).json({
    status: 'success',
    message: result.sent
      ? `Newsletter envoyée à ${result.email}.`
      : "La newsletter a été générée, mais l'e-mail n'a pas pu être envoyé (serveur d'envoi non configuré).",
    ...result,
  });
});

// Lien public des e-mails : répond par une page HTML simple, sans connexion.
const newsletterUnsubscribe = asyncHandler(async (req, res) => {
  const done = await unsubscribeByToken(req.query.token);
  const message = done
    ? 'Vous êtes désabonné de la newsletter FamilyBalance. Vous pouvez vous réabonner à tout moment depuis votre espace éducatif.'
    : 'Ce lien de désabonnement est invalide ou a expiré.';

  res
    .status(done ? 200 : 400)
    .type('html')
    .send(
      `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Newsletter FamilyBalance</title></head>` +
        `<body style="font-family:Arial,sans-serif;max-width:560px;margin:60px auto;padding:0 16px;color:#1f2937;line-height:1.6">` +
        `<h1 style="color:#0b57d0;font-size:22px">Newsletter FamilyBalance</h1><p>${message}</p></body></html>`
    );
});

module.exports = {
  resources,
  categories,
  favorites,
  favoriteAdd,
  favoriteRemove,
  adminListResources,
  adminCreateResource,
  adminUpdateResource,
  adminDeleteResource,
  adminPublishResource,
  adminUnpublishResource,
  learningLevels,
  quizSubmit,
  toolbox,
  toolboxTemplates,
  createContract,
  createSchedule,
  updateToolboxEntry,
  deleteToolboxEntry,
  validateToolboxContract,
  newsletterSettings,
  newsletterSubscriptionUpdate,
  newsletterPreview,
  newsletterHistory,
  newsletterById,
  newsletterSend,
  newsletterUnsubscribe,
};
