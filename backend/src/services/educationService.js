const crypto = require('crypto');
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const EducationalResource = require('../models/EducationalResource');
const LearningProgress = require('../models/LearningProgress');
const ParentToolkitItem = require('../models/ParentToolkitItem');
const NewsletterDigest = require('../models/NewsletterDigest');
const NewsletterSubscription = require('../models/NewsletterSubscription');
const ResourceFavorite = require('../models/ResourceFavorite');
const User = require('../models/User');
const { deleteUploadedFile, verifyUploadedFileSignature } = require('../middleware/uploadMiddleware');
const { notifyResourcePublished, notifyContractToSign } = require('./notificationService');
const { sendNewsletterEmail } = require('./mailService');
const { buildAppUrl } = require('../config/env');
const { LEARNING_LEVELS, PASS_PERCENT } = require('../data/learningLevels');
const { CONTRACT_RULE_TEMPLATES, DAYS, DEFAULT_SCREEN_PLAN } = require('../data/parentToolkit');
const { NEWSLETTER_THEMES, AGE_BANDS, TIPS, FREQUENCIES } = require('../data/newsletterContent');

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// `contentUrl` est un virtuel du schéma EducationalResource (fileUrl || externalUrl),
// mais .lean() — utilisé partout ici pour la performance — n'applique PAS les virtuels
// par défaut : le champ `virtuals: true` passé à .lean() ne fonctionne QUE si le plugin
// `mongoose-lean-virtuals` est enregistré sur le schéma, ce qui n'est pas le cas ici, donc
// il est silencieusement ignoré. On calcule donc contentUrl explicitement après coup :
// c'est ce champ manquant qui rendait une vidéo pourtant publiée totalement inaccessible
// côté Parent (le lien n'apparaissait simplement jamais dans la réponse API).
const withContentUrl = (resource) => ({ ...resource, contentUrl: resource.fileUrl || resource.externalUrl || null });

const LEVELS = ['debutant', 'intermediaire', 'avance'];

const ageOf = (birthDate, now = new Date()) => {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;
  let age = now.getFullYear() - birth.getFullYear();
  if (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
  return age;
};

const linkedChildren = (parentId) =>
  User.find({ role: 'adolescent', 'adolescentProfile.parentId': parentId }, 'firstName lastName adolescentProfile.birthDate')
    .sort({ firstName: 1 })
    .lean();

// Bibliothèque exposée au Parent/Adolescent : uniquement les ressources publiées par
// un administrateur. Filtres : âge précis (`age`) ou tranche d'âge (`ageFrom`–`ageTo`),
// catégorie, niveau (difficulté) et recherche plein texte.
const getResourceLibrary = async ({ age, ageFrom, ageTo, category, search, level }) => {
  const query = { status: 'published' };

  if (typeof age === 'number' && !Number.isNaN(age)) {
    query.ageMin = { $lte: age };
    query.ageMax = { $gte: age };
  } else if (Number.isFinite(ageFrom) && Number.isFinite(ageTo)) {
    // Tranche d'âge : toute ressource dont la plage chevauche la tranche demandée.
    query.ageMin = { $lte: ageTo };
    query.ageMax = { $gte: ageFrom };
  }

  if (category) {
    query.category = { $regex: new RegExp(`^${escapeRegex(category)}$`, 'i') };
  }

  if (level && LEVELS.includes(level)) {
    query.difficulty = level;
  }

  if (search) {
    const safeSearch = escapeRegex(search);
    query.$or = [
      { title: { $regex: safeSearch, $options: 'i' } },
      { description: { $regex: safeSearch, $options: 'i' } },
      { category: { $regex: safeSearch, $options: 'i' } },
      { themes: { $regex: safeSearch, $options: 'i' } },
    ];
  }

  const results = await EducationalResource.find(query).sort({ createdAt: -1 }).lean();
  return results.map(withContentUrl);
};

// --- Favoris -------------------------------------------------------------------------

const listFavorites = async (user) => {
  const favorites = await ResourceFavorite.find({ user: user._id }).sort({ createdAt: -1 }).populate('resource').lean();
  // Une ressource dépubliée ou supprimée disparaît des favoris affichés.
  const resources = favorites.map((f) => f.resource).filter((r) => r && r.status === 'published').map(withContentUrl);
  return { ids: resources.map((r) => String(r._id)), resources };
};

const addFavorite = async (user, resourceId) => {
  const resource = await EducationalResource.findOne({ _id: resourceId, status: 'published' }, '_id').lean();
  if (!resource) {
    throw new AppError('Ressource introuvable.', 404);
  }
  await ResourceFavorite.updateOne({ user: user._id, resource: resource._id }, { $setOnInsert: { user: user._id, resource: resource._id } }, { upsert: true });
};

const removeFavorite = async (user, resourceId) => {
  if (!mongoose.isValidObjectId(resourceId)) {
    throw new AppError('Identifiant ou valeur invalide.', 400);
  }
  await ResourceFavorite.deleteOne({ user: user._id, resource: resourceId });
};

const getPublishedCategories = async () => {
  const categories = await EducationalResource.distinct('category', { status: 'published' });
  return categories.sort((a, b) => a.localeCompare(b, 'fr'));
};

// --- Gestion administrateur (CRUD + publication) ---------------------------------

const listAllResourcesForAdmin = async () => {
  const results = await EducationalResource.find({}).sort({ createdAt: -1 }).lean();
  return results.map(withContentUrl);
};

const parseThemesInput = (raw) => {
  if (Array.isArray(raw)) return raw.map((t) => String(t).trim()).filter(Boolean);
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
};

const buildResourcePayload = (body, file, existing) => {
  const contentType = body.contentType || existing?.contentType;

  const payload = {
    title: body.title ?? existing?.title,
    description: body.description ?? existing?.description,
    category: body.category ?? existing?.category,
    ageMin: body.ageMin !== undefined ? Number(body.ageMin) : existing?.ageMin,
    ageMax: body.ageMax !== undefined ? Number(body.ageMax) : existing?.ageMax,
    contentType,
    themes: body.themes !== undefined ? parseThemesInput(body.themes) : existing?.themes,
    estimatedMinutes:
      body.estimatedMinutes !== undefined ? Number(body.estimatedMinutes) : existing?.estimatedMinutes,
    difficulty: body.difficulty ?? existing?.difficulty,
  };

  if (['image', 'pdf'].includes(contentType)) {
    if (file) {
      payload.fileUrl = `/uploads/education/${file.filename}`;
    } else if (existing?.contentType === contentType) {
      payload.fileUrl = existing.fileUrl;
    }
    payload.externalUrl = undefined;
  } else if (['video', 'link'].includes(contentType)) {
    payload.externalUrl = body.externalUrl ?? (existing?.contentType === contentType ? existing.externalUrl : undefined);
    payload.fileUrl = undefined;
  }

  return payload;
};

const rejectIfFileSignatureMismatch = (file) => {
  if (!file) return;

  if (!verifyUploadedFileSignature(file.path, file.mimetype)) {
    deleteUploadedFile(`/uploads/education/${file.filename}`);
    throw new AppError(
      "Le contenu du fichier ne correspond pas au type annoncé (l'en-tête binaire ne correspond pas). Fichier rejeté.",
      400
    );
  }
};

const createResource = async (adminUser, body, file) => {
  rejectIfFileSignatureMismatch(file);
  const payload = buildResourcePayload(body, file, null);

  if (!payload.title || !payload.description || !payload.category) {
    if (file) deleteUploadedFile(`/uploads/education/${file.filename}`);
    throw new AppError('Titre, description et catégorie sont obligatoires.', 400);
  }

  const resource = new EducationalResource({
    ...payload,
    status: 'draft',
    createdBy: adminUser._id,
  });

  try {
    await resource.save();
  } catch (error) {
    if (file) deleteUploadedFile(`/uploads/education/${file.filename}`);
    if (error.name === 'ValidationError') {
      throw new AppError(Object.values(error.errors)[0]?.message || 'Ressource invalide.', 400);
    }
    // Le hook pre('validate') du modèle lève un Error nu (ex. tranche d'âge invalide,
    // fichier/URL manquant) pour interrompre la sauvegarde : mongoose ne l'enveloppe pas
    // dans un ValidationError, il remonte tel quel. C'est toujours une erreur de saisie
    // à ce stade (400), jamais une panne serveur — sauf si c'est déjà une AppError connue.
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(error.message || 'Ressource invalide.', 400);
  }

  return resource.toJSON();
};

const updateResource = async (id, body, file) => {
  rejectIfFileSignatureMismatch(file);
  const existing = await EducationalResource.findById(id);
  if (!existing) {
    if (file) deleteUploadedFile(`/uploads/education/${file.filename}`);
    throw new AppError('Ressource introuvable.', 404);
  }

  const previousFileUrl = existing.fileUrl;
  const payload = buildResourcePayload(body, file, existing);

  Object.assign(existing, payload);

  try {
    await existing.save();
  } catch (error) {
    if (file) deleteUploadedFile(`/uploads/education/${file.filename}`);
    if (error.name === 'ValidationError') {
      throw new AppError(Object.values(error.errors)[0]?.message || 'Ressource invalide.', 400);
    }
    // Le hook pre('validate') du modèle lève un Error nu (ex. tranche d'âge invalide,
    // fichier/URL manquant) pour interrompre la sauvegarde : mongoose ne l'enveloppe pas
    // dans un ValidationError, il remonte tel quel. C'est toujours une erreur de saisie
    // à ce stade (400), jamais une panne serveur — sauf si c'est déjà une AppError connue.
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(error.message || 'Ressource invalide.', 400);
  }

  // Un nouveau fichier remplace l'ancien : on ne garde pas un fichier orphelin sur le disque.
  if (file && previousFileUrl && previousFileUrl !== existing.fileUrl) {
    deleteUploadedFile(previousFileUrl);
  }

  return existing.toJSON();
};

const deleteResource = async (id) => {
  const resource = await EducationalResource.findById(id);
  if (!resource) {
    throw new AppError('Ressource introuvable.', 404);
  }

  await resource.deleteOne();
  await ResourceFavorite.deleteMany({ resource: resource._id });
  deleteUploadedFile(resource.fileUrl);
};

const setResourceStatus = async (id, status) => {
  const resource = await EducationalResource.findById(id);
  if (!resource) {
    throw new AppError('Ressource introuvable.', 404);
  }

  const wasPublished = resource.status === 'published';
  resource.status = status;
  resource.publishedAt = status === 'published' ? new Date() : resource.publishedAt;
  await resource.save();

  if (status === 'published' && !wasPublished) {
    notifyResourcePublished(resource);
  }

  return resource.toJSON();
};

// --- Parcours e-learning par niveau ----------------------------------------------------

const percentOf = (score, total) => (total ? Math.round((score / total) * 100) : 0);

// Les bonnes réponses ne sont jamais envoyées avant que l'utilisateur ait répondu.
const toPublicCourse = (course, result, completed) => ({
  id: course.id,
  title: course.title,
  durationMinutes: course.durationMinutes,
  summary: course.summary,
  content: course.content,
  keyPoints: course.keyPoints,
  resourceSearch: course.resourceSearch,
  quiz: course.quiz.map((q) => ({ question: q.question, options: q.options })),
  completed,
  result: result
    ? {
        bestScore: result.bestScore,
        lastScore: result.lastScore,
        total: result.total,
        bestPercent: percentOf(result.bestScore, result.total),
        attempts: result.attempts,
      }
    : null,
});

const summarizeLevel = (level, progress) => {
  const completed = progress?.completedStepIds || [];
  const results = progress?.quizResults || [];
  const attempted = results.filter((r) => level.courses.some((c) => c.id === r.courseId));
  return {
    completedCourses: completed.length,
    totalCourses: level.courses.length,
    progressPercent: Math.round((completed.length / level.courses.length) * 100),
    // Taux de réussite : moyenne des meilleurs scores des quiz tentés.
    successRate: attempted.length
      ? Math.round(attempted.reduce((sum, r) => sum + percentOf(r.bestScore, r.total), 0) / attempted.length)
      : null,
  };
};

const getLearningLevels = async (user) => {
  const progressRecords = await LearningProgress.find({ user: user._id, pathId: { $in: LEARNING_LEVELS.map((l) => l.id) } }).lean();
  const progressMap = new Map(progressRecords.map((p) => [p.pathId, p]));

  // Niveau conseillé : selon l'âge de l'adolescent, ou de chacun des enfants du parent.
  let people = [];
  if (user.role === 'adolescent') {
    people = [{ firstName: user.firstName, age: ageOf(user.adolescentProfile?.birthDate) }];
  } else if (user.role === 'parent') {
    people = (await linkedChildren(user._id)).map((c) => ({ firstName: c.firstName, age: ageOf(c.adolescentProfile?.birthDate) }));
  }

  const levels = LEARNING_LEVELS.map((level) => {
    const progress = progressMap.get(level.id);
    const resultMap = new Map((progress?.quizResults || []).map((r) => [r.courseId, r]));
    const completed = progress?.completedStepIds || [];
    return {
      id: level.id,
      order: level.order,
      title: level.title,
      ageLabel: level.ageLabel,
      difficulty: level.difficulty,
      description: level.description,
      recommendedFor: people.filter((p) => p.age !== null && p.age >= level.ageMin && p.age <= level.ageMax).map((p) => p.firstName),
      courses: level.courses.map((course) => toPublicCourse(course, resultMap.get(course.id), completed.includes(course.id))),
      ...summarizeLevel(level, progress),
    };
  });

  const totalCourses = levels.reduce((n, l) => n + l.totalCourses, 0);
  const completedCourses = levels.reduce((n, l) => n + l.completedCourses, 0);
  const rates = levels.map((l) => l.successRate).filter((r) => r !== null);

  return {
    levels,
    passPercent: PASS_PERCENT,
    summary: {
      totalCourses,
      completedCourses,
      progressPercent: totalCourses ? Math.round((completedCourses / totalCourses) * 100) : 0,
      successRate: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null,
    },
  };
};

const submitQuiz = async (user, levelId, courseId, answers) => {
  const level = LEARNING_LEVELS.find((l) => l.id === levelId);
  const course = level?.courses.find((c) => c.id === courseId);
  if (!course) {
    throw new AppError('Cours introuvable.', 404);
  }

  const total = course.quiz.length;
  if (!Array.isArray(answers) || answers.length !== total) {
    throw new AppError(`Répondez aux ${total} questions avant de valider.`, 400);
  }
  const parsed = answers.map(Number);
  if (parsed.some((a, i) => !Number.isInteger(a) || a < 0 || a >= course.quiz[i].options.length)) {
    throw new AppError('Une ou plusieurs réponses sont invalides.', 400);
  }

  const corrections = course.quiz.map((q, i) => ({
    correct: parsed[i] === q.answerIndex,
    correctIndex: q.answerIndex,
    explanation: q.explanation,
  }));
  const score = corrections.filter((c) => c.correct).length;
  const percent = percentOf(score, total);
  const passed = percent >= PASS_PERCENT;
  const now = new Date();

  const progress =
    (await LearningProgress.findOne({ user: user._id, pathId: level.id })) ||
    new LearningProgress({ user: user._id, pathId: level.id, completedStepIds: [], badges: [], quizResults: [] });

  const existing = progress.quizResults.find((r) => r.courseId === course.id);
  if (existing) {
    existing.lastScore = score;
    existing.bestScore = Math.max(existing.bestScore, score);
    existing.attempts += 1;
    existing.lastAttemptAt = now;
    if (passed && !existing.passedAt) existing.passedAt = now;
  } else {
    progress.quizResults.push({ courseId: course.id, total, lastScore: score, bestScore: score, attempts: 1, lastAttemptAt: now, passedAt: passed ? now : undefined });
  }

  const newlyCompleted = passed && !progress.completedStepIds.includes(course.id);
  if (newlyCompleted) {
    progress.completedStepIds.push(course.id);
    progress.lastCompletedAt = now;
  }
  progress.progressPercent = Math.round((progress.completedStepIds.length / level.courses.length) * 100);
  progress.badges = progress.progressPercent === 100 ? [`${level.title} validé`] : [];
  await progress.save();

  const result = progress.quizResults.find((r) => r.courseId === course.id);
  return {
    score,
    total,
    percent,
    passed,
    passPercent: PASS_PERCENT,
    newlyCompleted,
    bestScore: result.bestScore,
    attempts: result.attempts,
    corrections,
    level: summarizeLevel(level, progress),
  };
};

// --- Boîte à outils familiale -----------------------------------------------------------

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const MAX_RULES = 20;

const cleanText = (value, maxLength, label) => {
  const text = String(value ?? '').trim();
  if (text.length > maxLength) {
    throw new AppError(`${label} : ${maxLength} caractères maximum.`, 400);
  }
  return text;
};

const ensureParentRole = (user) => {
  if (user.role !== 'parent') {
    throw new AppError('Action réservée aux parents.', 403);
  }
};

const resolveChild = async (parent, childId) => {
  if (!childId) return null;
  if (!mongoose.isValidObjectId(childId)) {
    throw new AppError('Enfant invalide.', 400);
  }
  const child = await User.findOne({ _id: childId, role: 'adolescent', 'adolescentProfile.parentId': parent._id }, '_id').lean();
  if (!child) {
    throw new AppError("Cet enfant n'est pas rattaché à votre compte.", 404);
  }
  return child._id;
};

const buildContractFields = async (parent, payload) => {
  const title = cleanText(payload.title, 120, 'Titre');
  if (!title) throw new AppError('Le titre du contrat est requis.', 400);

  const rawRules = Array.isArray(payload.rules) ? payload.rules : [];
  if (rawRules.length > MAX_RULES) throw new AppError(`Un contrat contient au maximum ${MAX_RULES} règles.`, 400);
  const rules = rawRules
    .map((r) => ({ rule: cleanText(r?.rule, 80, 'Règle'), engagement: cleanText(r?.engagement, 240, 'Engagement') }))
    .filter((r) => r.rule || r.engagement);
  if (rules.some((r) => !r.rule || !r.engagement)) {
    throw new AppError('Chaque règle doit avoir un intitulé et un engagement.', 400);
  }
  if (!rules.length) throw new AppError('Ajoutez au moins une règle au contrat.', 400);

  return {
    title,
    content: cleanText(payload.content, 1000, 'Préambule'),
    rules,
    child: await resolveChild(parent, payload.childId),
  };
};

const buildScheduleFields = async (parent, payload) => {
  const title = cleanText(payload.title, 120, 'Titre');
  if (!title) throw new AppError('Le titre du planning est requis.', 400);

  const rawDays = Array.isArray(payload.days) ? payload.days : [];
  const seen = new Set();
  const days = rawDays.map((d) => {
    const day = Number(d?.day);
    if (!Number.isInteger(day) || day < 0 || day > 6 || seen.has(day)) {
      throw new AppError('Jour du planning invalide ou en double.', 400);
    }
    seen.add(day);
    const slots = (Array.isArray(d.slots) ? d.slots : []).map((s) => {
      const start = String(s?.start || '');
      const end = String(s?.end || '');
      if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end) || toMinutes(end) <= toMinutes(start)) {
        throw new AppError(`${DAYS[day]} : chaque plage doit avoir une heure de début avant l'heure de fin (HH:MM).`, 400);
      }
      return { start, end };
    });
    slots.sort((a, b) => a.start.localeCompare(b.start));
    if (slots.some((s, i) => i > 0 && toMinutes(s.start) < toMinutes(slots[i - 1].end))) {
      throw new AppError(`${DAYS[day]} : les plages horaires se chevauchent.`, 400);
    }
    const allowed = slots.reduce((n, s) => n + toMinutes(s.end) - toMinutes(s.start), 0);
    const maxMinutes = d.maxMinutes === undefined || d.maxMinutes === null || d.maxMinutes === '' ? allowed : Number(d.maxMinutes);
    if (!Number.isInteger(maxMinutes) || maxMinutes < 0) {
      throw new AppError(`${DAYS[day]} : durée maximale invalide.`, 400);
    }
    if (maxMinutes > allowed) {
      throw new AppError(`${DAYS[day]} : la durée maximale dépasse les horaires autorisés.`, 400);
    }
    return { day, slots, maxMinutes };
  });
  if (!days.length) throw new AppError('Définissez au moins un jour dans le planning.', 400);
  days.sort((a, b) => a.day - b.day);

  return {
    title,
    content: cleanText(payload.content, 1000, 'Remarque'),
    days,
    child: await resolveChild(parent, payload.childId),
  };
};

const POPULATE_PEOPLE = [
  { path: 'child', select: 'firstName lastName' },
  { path: 'parent', select: 'firstName lastName' },
];

const withTotals = (item) => ({
  ...item,
  weeklyMinutes: (item.days || []).reduce((n, d) => n + (d.maxMinutes || 0), 0),
  fullyValidated: item.itemType === 'contract' && !!item.parentValidatedAt && (!item.child || !!item.childValidatedAt),
});

// Parent : ses contrats et plannings. Adolescent : ceux qui le concernent (lecture et validation).
const getToolbox = async (user) => {
  let filter;
  if (user.role === 'parent') filter = { parent: user._id };
  else if (user.role === 'adolescent') filter = { child: user._id };
  else throw new AppError('Boîte à outils réservée aux familles.', 403);

  const items = await ParentToolkitItem.find(filter).populate(POPULATE_PEOPLE).sort({ createdAt: -1 }).lean();
  return items.map(withTotals);
};

const getToolboxTemplates = () => ({
  contractRules: CONTRACT_RULE_TEMPLATES,
  days: DAYS,
  defaultPlan: DEFAULT_SCREEN_PLAN,
});

const findOwnItem = async (parent, id) => {
  const item = await ParentToolkitItem.findOne({ _id: id, parent: parent._id });
  if (!item) throw new AppError('Élément introuvable dans votre boîte à outils.', 404);
  return item;
};

const serializeItem = async (item) => withTotals((await item.populate(POPULATE_PEOPLE)).toObject());

const createDigitalContract = async (user, payload) => {
  ensureParentRole(user);
  const item = await ParentToolkitItem.create({ parent: user._id, itemType: 'contract', ...(await buildContractFields(user, payload)) });
  notifyContractToSign(item);
  return serializeItem(item);
};

const createScreenSchedule = async (user, payload) => {
  ensureParentRole(user);
  const item = await ParentToolkitItem.create({ parent: user._id, itemType: 'schedule', ...(await buildScheduleFields(user, payload)) });
  return serializeItem(item);
};

const updateToolboxItem = async (user, id, payload) => {
  ensureParentRole(user);
  const item = await findOwnItem(user, id);
  if (item.itemType === 'contract') {
    Object.assign(item, await buildContractFields(user, payload));
    // Un contrat modifié doit être relu et validé à nouveau par chacun.
    item.parentValidatedAt = undefined;
    item.childValidatedAt = undefined;
  } else {
    Object.assign(item, await buildScheduleFields(user, payload));
    item.activities = [];
  }
  await item.save();
  if (item.itemType === 'contract') notifyContractToSign(item);
  return serializeItem(item);
};

const deleteToolboxItem = async (user, id) => {
  ensureParentRole(user);
  const item = await findOwnItem(user, id);
  await item.deleteOne();
};

// Validation du contrat : le parent pour lui-même, l'adolescent pour les contrats qui le concernent.
const validateContract = async (user, id) => {
  let item;
  if (user.role === 'parent') {
    item = await findOwnItem(user, id);
  } else if (user.role === 'adolescent') {
    item = await ParentToolkitItem.findOne({ _id: id, child: user._id });
    if (!item) throw new AppError('Contrat introuvable.', 404);
  } else {
    throw new AppError('Action réservée aux familles.', 403);
  }
  if (item.itemType !== 'contract') {
    throw new AppError('Seul un contrat numérique peut être validé.', 400);
  }

  const field = user.role === 'parent' ? 'parentValidatedAt' : 'childValidatedAt';
  if (!item[field]) {
    item[field] = new Date();
    await item.save();
  }
  return serializeItem(item);
};

// --- Newsletter personnalisée ------------------------------------------------------------

const THEME_KEYS = NEWSLETTER_THEMES.map((t) => t.key);
const SEND_COOLDOWN_MS = 2 * 60 * 1000;

const bandFor = (age) => AGE_BANDS.find((b) => age !== null && age >= b.min && age <= b.max) || null;

// Repères de durée d'écran de loisir par tranche d'âge, présentés comme des repères et non des règles.
const SCREEN_TIME_MARKERS = {
  '3-5': 'Repère : moins d’une heure par jour, toujours accompagné.',
  '6-10': 'Repère : environ 1 h de loisir les jours d’école, avec des horaires fixes.',
  '11-13': 'Repère : 1 h 30 à 2 h de loisir, et aucun écran dans la chambre la nuit.',
  '14-17': 'Repère : un temps choisi avec l’adolescent, qui préserve 8 à 9 h de sommeil.',
};

const ensureNewsletterRole = (user) => {
  if (user.role !== 'parent') {
    throw new AppError('La newsletter est réservée aux parents.', 403);
  }
};

const findOrCreateSubscription = async (user) => {
  const existing = await NewsletterSubscription.findOne({ user: user._id });
  if (existing) return existing;
  return NewsletterSubscription.create({
    user: user._id,
    subscribed: false,
    themes: THEME_KEYS,
    frequency: 'weekly',
    unsubscribeToken: crypto.randomBytes(24).toString('hex'),
  });
};

const serializeSubscription = (sub) => ({
  subscribed: sub.subscribed,
  themes: sub.themes,
  frequency: sub.frequency,
  subscribedAt: sub.subscribedAt || null,
  lastSentAt: sub.lastSentAt || null,
  nextSendAt: sub.subscribed ? new Date((sub.lastSentAt || sub.subscribedAt || new Date()).getTime() + FREQUENCIES[sub.frequency] * 864e5) : null,
});

const getNewsletterSettings = async (user) => {
  ensureNewsletterRole(user);
  const sub = await findOrCreateSubscription(user);
  return { subscription: serializeSubscription(sub), themes: NEWSLETTER_THEMES.map(({ key, label }) => ({ key, label })) };
};

const updateNewsletterSubscription = async (user, payload) => {
  ensureNewsletterRole(user);
  const sub = await findOrCreateSubscription(user);

  if (payload.themes !== undefined) {
    if (!Array.isArray(payload.themes) || payload.themes.some((t) => !THEME_KEYS.includes(t))) {
      throw new AppError('Thème de newsletter inconnu.', 400);
    }
    sub.themes = [...new Set(payload.themes)];
  }
  if (payload.frequency !== undefined) {
    if (!FREQUENCIES[payload.frequency]) throw new AppError('Fréquence invalide.', 400);
    sub.frequency = payload.frequency;
  }
  if (payload.subscribed !== undefined) {
    const subscribed = payload.subscribed === true;
    if (subscribed && !sub.subscribed) sub.subscribedAt = new Date();
    if (!subscribed && sub.subscribed) sub.unsubscribedAt = new Date();
    sub.subscribed = subscribed;
  }
  if (sub.subscribed && !sub.themes.length) {
    throw new AppError('Choisissez au moins un thème.', 400);
  }

  await sub.save();
  return serializeSubscription(sub);
};

const themeRegex = (theme) => new RegExp(theme.keywords.map(escapeRegex).join('|'), 'i');

const toNewsletterResource = (r) => ({
  _id: r._id,
  title: r.title,
  category: r.category,
  contentType: r.contentType,
  contentUrl: r.fileUrl || r.externalUrl || null,
  ageMin: r.ageMin,
  ageMax: r.ageMax,
  publishedAt: r.publishedAt || r.createdAt,
});

const buildNewsletter = async (user, sub) => {
  const children = (await linkedChildren(user._id)).map((c) => {
    const age = ageOf(c.adolescentProfile?.birthDate);
    return { id: c._id, firstName: c.firstName, age, band: bandFor(age) };
  });
  const bands = [...new Map(children.filter((c) => c.band).map((c) => [c.band.key, c.band])).values()];
  const ages = children.map((c) => c.age).filter((a) => a !== null);
  const ageFilter = ages.length ? { $or: ages.map((a) => ({ ageMin: { $lte: a }, ageMax: { $gte: a } })) } : {};
  // Sans enfant rattaché, les conseils généraux de la tranche 11–13 ans sont proposés.
  const tipBands = bands.length ? bands : [AGE_BANDS[2]];
  const selected = NEWSLETTER_THEMES.filter((t) => sub.themes.includes(t.key));

  const themes = [];
  for (const theme of selected) {
    const regex = themeRegex(theme);
    // eslint-disable-next-line no-await-in-loop
    const resources = await EducationalResource.find({
      status: 'published',
      ...ageFilter,
      $and: [{ $or: [{ title: regex }, { description: regex }, { category: regex }, { themes: regex }] }],
    })
      .sort({ createdAt: -1 })
      .limit(2)
      .lean();
    themes.push({
      key: theme.key,
      label: theme.label,
      tips: tipBands.map((band) => ({ ageLabel: band.label, text: TIPS[theme.key][band.key] })),
      resources: resources.map(toNewsletterResource),
    });
  }

  const since = sub.lastSentAt || new Date(Date.now() - 30 * 864e5);
  const newResources = await EducationalResource.find({ status: 'published', publishedAt: { $gte: since }, ...ageFilter })
    .sort({ publishedAt: -1 })
    .limit(5)
    .lean();

  const levels = LEARNING_LEVELS.map((l) => ({
    id: l.id,
    title: l.title,
    ageLabel: l.ageLabel,
    courses: l.courses.length,
    recommendedFor: children.filter((c) => c.age !== null && c.age >= l.ageMin && c.age <= l.ageMax).map((c) => c.firstName),
  }));

  const now = new Date();
  return {
    subject: `Newsletter FamilyBalance du ${now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    greeting: `Bonjour ${user.firstName || ''},`.replace(' ,', ','),
    intro: children.length
      ? `Voici vos conseils pour ${children.map((c) => (c.age !== null ? `${c.firstName} (${c.age} ans)` : c.firstName)).join(', ')}, selon les thèmes que vous avez choisis.`
      : 'Voici vos conseils selon les thèmes choisis. Ajoutez vos enfants depuis le tableau de bord famille pour recevoir des conseils adaptés à leur âge.',
    children: children.map((c) => ({ firstName: c.firstName, age: c.age, ageLabel: c.band?.label || null })),
    themes,
    screenTime: tipBands.map((band) => ({ ageLabel: band.label, text: SCREEN_TIME_MARKERS[band.key] })),
    newResources: newResources.map(toNewsletterResource),
    learning: levels,
    // Champs historiques conservés pour la compatibilité.
    profileInsights: [],
    scoreInsights: [],
    recommendations: newResources.map((r) => r.title),
    suggestedThemes: selected.map((t) => t.key),
  };
};

const saveDigest = (user, content) =>
  NewsletterDigest.create({
    user: user._id,
    subject: content.subject,
    recommendations: content.recommendations,
    content,
  });

const serializeDigest = (digest) => ({
  ...(digest.content || {
    subject: digest.subject,
    profileInsights: digest.profileInsights,
    scoreInsights: digest.scoreInsights,
    recommendations: digest.recommendations,
  }),
  newsletterId: digest._id,
  createdAt: digest.createdAt,
  emailedAt: digest.emailedAt || null,
});

const generateNewsletterPreview = async (user) => {
  ensureNewsletterRole(user);
  const sub = await findOrCreateSubscription(user);
  const digest = await saveDigest(user, await buildNewsletter(user, sub));
  return serializeDigest(digest.toObject());
};

const getNewsletterHistory = async (user) => {
  ensureNewsletterRole(user);
  const digests = await NewsletterDigest.find({ user: user._id }, 'subject createdAt emailedAt').sort({ createdAt: -1 }).limit(10).lean();
  return digests.map((d) => ({ newsletterId: d._id, subject: d.subject, createdAt: d.createdAt, emailedAt: d.emailedAt || null }));
};

const getNewsletterById = async (user, id) => {
  ensureNewsletterRole(user);
  const digest = await NewsletterDigest.findOne({ _id: id, user: user._id }).lean();
  if (!digest) throw new AppError('Newsletter introuvable.', 404);
  return serializeDigest(digest);
};

const unsubscribeUrlFor = (sub) => buildAppUrl(`/api/education/newsletter/unsubscribe?token=${sub.unsubscribeToken}`);

const deliverNewsletter = async (user, sub) => {
  const content = await buildNewsletter(user, sub);
  const digest = await saveDigest(user, content);
  const result = await sendNewsletterEmail(user.email, content, unsubscribeUrlFor(sub));
  if (result.sent) {
    digest.emailedAt = new Date();
    await digest.save();
  }
  return { sent: result.sent, digest };
};

// Envoi immédiat demandé par le parent (« Recevoir maintenant par e-mail »).
const sendNewsletterNow = async (user) => {
  ensureNewsletterRole(user);
  const recent = await NewsletterDigest.findOne({ user: user._id, emailedAt: { $gte: new Date(Date.now() - SEND_COOLDOWN_MS) } }).lean();
  if (recent) {
    throw new AppError('Une newsletter vient d’être envoyée. Patientez deux minutes avant un nouvel envoi.', 429);
  }
  const sub = await findOrCreateSubscription(user);
  const { sent, digest } = await deliverNewsletter(user, sub);
  return { sent, email: user.email, newsletter: serializeDigest(digest.toObject()) };
};

// Lien « se désabonner » des e-mails : fonctionne sans connexion grâce au jeton personnel.
const unsubscribeByToken = async (token) => {
  if (!token || typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return false;
  const sub = await NewsletterSubscription.findOne({ unsubscribeToken: token });
  if (!sub) return false;
  if (sub.subscribed) {
    sub.subscribed = false;
    sub.unsubscribedAt = new Date();
    await sub.save();
  }
  return true;
};

// Envoi périodique : chaque abonnement dont la dernière édition est plus ancienne que sa
// fréquence reçoit une nouvelle newsletter. La réservation atomique (findOneAndUpdate sur
// lastSentAt) évite un double envoi si plusieurs instances du backend tournent en parallèle.
const sendDueNewsletters = async (now = new Date()) => {
  let sentCount = 0;
  for (const [frequency, days] of Object.entries(FREQUENCIES)) {
    const threshold = new Date(now.getTime() - days * 864e5);
    const dueFilter = { subscribed: true, frequency, $or: [{ lastSentAt: null }, { lastSentAt: { $lte: threshold } }] };
    // eslint-disable-next-line no-await-in-loop
    const due = await NewsletterSubscription.find(dueFilter, '_id').limit(200).lean();
    for (const { _id } of due) {
      // eslint-disable-next-line no-await-in-loop
      const sub = await NewsletterSubscription.findOneAndUpdate({ _id, ...dueFilter }, { $set: { lastSentAt: now } }, { new: true });
      if (!sub) continue;
      // eslint-disable-next-line no-await-in-loop
      const user = await User.findOne({ _id: sub.user, role: 'parent', isActive: true });
      if (!user) continue;
      try {
        // eslint-disable-next-line no-await-in-loop
        const { sent } = await deliverNewsletter(user, sub);
        if (sent) sentCount += 1;
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error(`[newsletter] Échec pour ${user.email} : ${error.message}`);
      }
    }
  }
  return sentCount;
};

module.exports = {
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
  sendDueNewsletters,
};
