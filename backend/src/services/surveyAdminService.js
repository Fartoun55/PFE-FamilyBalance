const mongoose = require('mongoose');

const AppError = require('../utils/AppError');
const SurveyQuestion = require('../models/SurveyQuestion');
const SurveySession = require('../models/SurveySession');
const { domainMeta } = require('../data/surveyQuestions.seed');
const { AGE_SEGMENTS, ensureSeeded } = require('./surveyService');
const { defaultChoiceScore } = require('./scoringService');

/*
 * Gestion des questions du questionnaire par l'administrateur : consultation, ajout,
 * modification, activation / désactivation et suppression.
 *
 * Une question appartient à une dimension (émotions, comportements, social, temps d'écran) et à
 * une ou plusieurs tranches d'âge. Règles :
 *  - toutes les questions sont modifiables et supprimables, y compris les questions d'origine
 *    (source 'seed') ; une question d'origine modifiée n'est plus resynchronisée avec le seed ;
 *  - chaque couple tranche d'âge × dimension garde au moins une question active, sinon le
 *    questionnaire de cette dimension ne pourrait plus démarrer ;
 *  - la suppression est « douce » pour une question d'origine ou déjà répondue (deletedAt) : elle
 *    n'est plus posée ni listée, et les réponses déjà données restent dans les bilans ;
 *  - chaque option d'une question à choix unique porte un score de 0 à 100 utilisé par le scoring.
 */

const DOMAINS = Object.keys(domainMeta);
const SEGMENT_KEYS = AGE_SEGMENTS.map((segment) => segment.key);
const TYPES = ['single-choice', 'likert', 'text'];
const MAX_OPTIONS = 6;

const str = (value) => (typeof value === 'string' ? value.trim() : undefined);

const slugify = (label) =>
  label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'option';

const parseOptions = (options, errors) => {
  if (!Array.isArray(options) || options.length < 2 || options.length > MAX_OPTIONS) {
    errors.options = `Une question à choix unique doit proposer entre 2 et ${MAX_OPTIONS} réponses.`;
    return undefined;
  }

  const parsed = [];
  const usedValues = new Set();

  for (const [index, option] of options.entries()) {
    const label = str(option?.label);
    const score = Number(option?.score);

    if (!label || label.length > 80) {
      errors.options = `Réponse ${index + 1} : libellé obligatoire (80 caractères maximum).`;
      return undefined;
    }
    if (option?.score === '' || option?.score === null || !Number.isInteger(score) || score < 0 || score > 100) {
      errors.options = `Réponse ${index + 1} : score entier entre 0 et 100 attendu.`;
      return undefined;
    }

    // Valeur technique stable : conservée si fournie (modification), sinon dérivée du libellé.
    let value = str(option?.value) || slugify(label);
    const base = value;
    for (let n = 2; usedValues.has(value); n += 1) value = `${base}_${n}`;
    usedValues.add(value);

    parsed.push({ label, value, score });
  }

  return parsed;
};

/** Valide et normalise la saisie d'une question créée par l'administrateur. */
const parseInput = (body = {}) => {
  const errors = {};

  const domain = str(body.domain);
  if (!DOMAINS.includes(domain)) errors.domain = 'Choisissez une dimension.';

  const ageSegments = Array.isArray(body.ageSegments)
    ? Array.from(new Set(body.ageSegments.map(str).filter(Boolean)))
    : [];
  if (!ageSegments.length || ageSegments.some((key) => !SEGMENT_KEYS.includes(key))) {
    errors.ageSegments = "Choisissez au moins une tranche d'âge.";
  }

  const type = str(body.type);
  if (!TYPES.includes(type)) errors.type = 'Type de question invalide.';

  const prompt = str(body.prompt);
  if (!prompt || prompt.length < 5 || prompt.length > 300) {
    errors.prompt = "L'intitulé doit contenir entre 5 et 300 caractères.";
  }

  const helpText = str(body.helpText) || '';
  if (helpText.length > 300) errors.helpText = "L'aide doit contenir 300 caractères au maximum.";

  let order;
  if (body.order !== undefined && body.order !== null && body.order !== '') {
    order = Number(body.order);
    if (!Number.isInteger(order) || order < 1 || order > 999) {
      errors.order = "L'ordre doit être un entier entre 1 et 999.";
    }
  }

  const options = type === 'single-choice' ? parseOptions(body.options, errors) : [];

  if (Object.keys(errors).length) {
    throw new AppError('Certains champs sont invalides.', 400, errors);
  }

  return {
    domain,
    domainLabel: domainMeta[domain],
    ageSegments,
    type,
    prompt,
    helpText,
    order,
    options,
    reverseScale: type === 'likert' && body.reverseScale === true,
  };
};

const findQuestion = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Question introuvable.', 404);
  const question = await SurveyQuestion.findById(id);
  if (!question || question.deletedAt) throw new AppError('Question introuvable.', 404);
  return question;
};

/**
 * Les options des questions d'origine n'ont pas de score propre : on affiche celui que le scoring
 * leur applique par défaut, pour que l'administrateur le voie et puisse le modifier.
 */
const withScores = (question) => ({
  ...question,
  options: (question.options || []).map((option) => ({
    ...option,
    score: Number.isFinite(option.score) ? option.score : defaultChoiceScore(option.value),
  })),
});

const segmentLabel = (key) => AGE_SEGMENTS.find((segment) => segment.key === key)?.label || key;

/**
 * Vérifie que chaque couple (tranche, dimension) listé garde au moins une question active
 * une fois la question `excludeId` retirée de cet ensemble.
 */
const assertCoverage = async (pairs, excludeId) => {
  for (const { ageSegment, domain } of pairs) {
    const remaining = await SurveyQuestion.countDocuments({
      _id: { $ne: excludeId },
      active: true,
      domain,
      ageSegments: ageSegment,
    });

    if (remaining === 0) {
      throw new AppError(
        `Impossible : la dimension « ${domainMeta[domain]} » n'aurait plus aucune question active pour les ${segmentLabel(ageSegment)}. ` +
          "Ajoutez ou activez d'abord une autre question pour cette tranche d'âge.",
        409
      );
    }
  }
};

/** Couples (tranche, dimension) que la question couvre aujourd'hui et ne couvrira plus. */
const lostPairs = (question, next) =>
  question.active
    ? question.ageSegments
        .filter((key) => !next.active || next.domain !== question.domain || !next.ageSegments.includes(key))
        .map((ageSegment) => ({ ageSegment, domain: question.domain }))
    : [];

/** Nombre de réponses déjà données à une question (toutes sessions confondues). */
const countAnswers = (code) => SurveySession.countDocuments({ 'answers.questionCode': code });

/* ── Lecture ───────────────────────────────────────────────────────────── */

const listQuestions = async ({ ageSegment, domain, status, search } = {}) => {
  await ensureSeeded();

  const all = (await SurveyQuestion.find({ deletedAt: null }).sort({ domain: 1, order: 1, createdAt: 1 }).lean()).map(withScores);

  // Matrice tranche d'âge × dimension : nombre de questions actives / totales.
  const coverage = AGE_SEGMENTS.map((segment) => ({
    ageSegment: segment.key,
    label: segment.label,
    domains: DOMAINS.map((key) => {
      const inCell = all.filter((q) => q.domain === key && (q.ageSegments || []).includes(segment.key));
      return { domain: key, active: inCell.filter((q) => q.active).length, total: inCell.length };
    }),
  }));

  const term = str(search)?.toLowerCase();
  const questions = all.filter(
    (q) =>
      (!ageSegment || (q.ageSegments || []).includes(ageSegment)) &&
      (!domain || q.domain === domain) &&
      (!status || status === 'all' || (status === 'active' ? q.active : !q.active)) &&
      (!term || q.prompt.toLowerCase().includes(term) || q.code.toLowerCase().includes(term))
  );

  return {
    questions,
    coverage,
    meta: {
      domains: DOMAINS.map((key) => ({ value: key, label: domainMeta[key] })),
      ageSegments: AGE_SEGMENTS.map(({ key, label }) => ({ value: key, label })),
    },
  };
};

const getQuestion = async (id) => {
  const question = await findQuestion(id);
  // Nombre de questionnaires où la question a reçu une réponse validée (brouillons exclus).
  const answerCount = await SurveySession.countDocuments({
    answers: { $elemMatch: { questionCode: question.code, draft: false } },
  });
  return { ...withScores(question.toObject()), answerCount };
};

/* ── Écriture ──────────────────────────────────────────────────────────── */

const nextOrder = async (domain, ageSegments) => {
  const last = await SurveyQuestion.findOne({ domain, ageSegments: { $in: ageSegments } })
    .sort({ order: -1 })
    .select('order')
    .lean();
  return (last?.order || 0) + 1;
};

const createQuestion = async (body) => {
  await ensureSeeded();
  const data = parseInput(body);

  const question = await SurveyQuestion.create({
    ...data,
    code: `ADM_${data.domain.toUpperCase()}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase(),
    order: data.order ?? (await nextOrder(data.domain, data.ageSegments)),
    source: 'admin',
    active: body.active !== false,
  });

  return question.toObject();
};

const updateQuestion = async (id, body = {}) => {
  const question = await findQuestion(id);

  const data = parseInput({ ...withScores(question.toObject()), ...body });
  const next = { ...data, active: typeof body.active === 'boolean' ? body.active : question.active };

  await assertCoverage(lostPairs(question, next), question._id);

  // Les options existantes renvoient leur `value` (conservée par parseOptions) : les réponses
  // déjà enregistrées gardent ainsi leur sens après une modification du libellé ou du score.
  // Les règles d'enchaînement d'une question d'origine (branchingRules, defaultNextCode) sont conservées.
  Object.assign(question, { ...next, order: data.order ?? question.order });
  if (question.source === 'seed') question.customized = true;
  await question.save();
  return question.toObject();
};

const setQuestionStatus = async (id, active) => {
  const question = await findQuestion(id);
  if (typeof active !== 'boolean') throw new AppError('Statut invalide.', 400);
  if (question.active === active) return question.toObject();

  if (!active) {
    await assertCoverage(lostPairs(question, { ...question.toObject(), active: false }), question._id);
  }

  question.active = active;
  await question.save();
  return question.toObject();
};

const deleteQuestion = async (id) => {
  const question = await findQuestion(id);

  await assertCoverage(lostPairs(question, { active: false }), question._id);

  // Question ajoutée et jamais répondue : suppression définitive. Sinon suppression douce, pour
  // que le seed ne recrée pas une question d'origine et que l'historique reste cohérent.
  if (question.source === 'admin' && (await countAnswers(question.code)) === 0) {
    await question.deleteOne();
    return;
  }

  question.active = false;
  question.deletedAt = new Date();
  await question.save();
};

module.exports = {
  listQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  setQuestionStatus,
  deleteQuestion,
  parseInput,
};
