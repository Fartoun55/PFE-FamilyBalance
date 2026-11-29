const mongoose = require('mongoose');

const { Schema } = mongoose;

const surveyOptionSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
    // Score de bien-être associé à la réponse (0 = très préoccupant, 100 = très favorable).
    // Renseigné pour les questions créées par l'administrateur ; absent pour les questions
    // d'origine, notées par la table de correspondance du service de scoring.
    score: { type: Number, min: 0, max: 100 },
  },
  { _id: false }
);

const surveyBranchRuleSchema = new Schema(
  {
    values: [{ type: String, trim: true }],
    minValue: { type: Number },
    maxValue: { type: Number },
    nextCode: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const surveyQuestionSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true, trim: true },
    domain: { type: String, required: true, index: true, trim: true },
    domainLabel: { type: String, required: true, trim: true },
    ageSegments: [{ type: String, index: true, trim: true }],
    order: { type: Number, required: true, index: true },
    type: {
      type: String,
      enum: ['single-choice', 'likert', 'text'],
      required: true,
    },
    prompt: { type: String, required: true, trim: true },
    helpText: { type: String, trim: true },
    options: [surveyOptionSchema],
    branchingRules: [surveyBranchRuleSchema],
    defaultNextCode: { type: String, trim: true },
    isEntryPoint: { type: Boolean, default: false },
    // Échelle de Likert inversée : 5 = situation la plus préoccupante (ex. « Je passe trop de
    // temps sur les écrans »). Le score est alors calculé à l'envers.
    reverseScale: { type: Boolean, default: false },
    // 'seed' : question d'origine (fichier surveyQuestions.seed.js) ; 'admin' : créée par un administrateur.
    source: { type: String, enum: ['seed', 'admin'], default: 'admin', index: true },
    // Question d'origine modifiée par l'administrateur : elle n'est plus resynchronisée avec le seed.
    customized: { type: Boolean, default: false },
    // Suppression « douce » : la question n'est plus posée ni listée, mais reste en base pour que
    // le seed ne la recrée pas. Les réponses déjà données restent dans les sessions et les bilans.
    deletedAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('SurveyQuestion', surveyQuestionSchema);