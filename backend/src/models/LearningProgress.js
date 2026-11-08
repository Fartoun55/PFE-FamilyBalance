const mongoose = require('mongoose');

const { Schema } = mongoose;

// Résultat du quiz d'un cours : meilleur score conservé, dernier score et nombre de tentatives.
const quizResultSchema = new Schema(
  {
    courseId: { type: String, required: true, trim: true },
    total: { type: Number, required: true, min: 1 },
    lastScore: { type: Number, required: true, min: 0 },
    bestScore: { type: Number, required: true, min: 0 },
    attempts: { type: Number, default: 1, min: 1 },
    passedAt: { type: Date },
    lastAttemptAt: { type: Date },
  },
  { _id: false }
);

const learningProgressSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Identifiant du niveau (parcours) suivi.
    pathId: { type: String, required: true, trim: true },
    // Cours terminés : quiz réussi.
    completedStepIds: [{ type: String, trim: true }],
    badges: [{ type: String, trim: true }],
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    quizResults: { type: [quizResultSchema], default: [] },
    lastCompletedAt: { type: Date },
  },
  { timestamps: true }
);

learningProgressSchema.index({ user: 1, pathId: 1 }, { unique: true });

module.exports = mongoose.model('LearningProgress', learningProgressSchema);
