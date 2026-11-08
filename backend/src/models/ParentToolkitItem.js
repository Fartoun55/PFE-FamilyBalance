const mongoose = require('mongoose');

const { Schema } = mongoose;

// Ligne du contrat numérique : le domaine concerné et l'engagement pris.
const contractRuleSchema = new Schema(
  {
    rule: { type: String, required: true, trim: true, maxlength: 80 },
    engagement: { type: String, required: true, trim: true, maxlength: 240 },
  },
  { _id: false }
);

// Journée du planning d'écrans : plages horaires autorisées et durée maximale.
const planDaySchema = new Schema(
  {
    day: { type: Number, required: true, min: 0, max: 6 }, // 0 = lundi … 6 = dimanche
    slots: [
      {
        _id: false,
        start: { type: String, required: true, trim: true },
        end: { type: String, required: true, trim: true },
      },
    ],
    maxMinutes: { type: Number, min: 0, max: 1440, default: 0 },
  },
  { _id: false }
);

const parentToolkitItemSchema = new Schema(
  {
    parent: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemType: { type: String, enum: ['contract', 'schedule'], required: true },
    // Enfant concerné par le contrat ou le planning.
    child: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    // Texte libre : préambule du contrat ou remarque du planning.
    content: { type: String, trim: true, default: '' },
    // Contrat numérique
    rules: { type: [contractRuleSchema], default: [] },
    parentValidatedAt: { type: Date },
    childValidatedAt: { type: Date },
    // Planning d'utilisation des écrans
    days: { type: [planDaySchema], default: [] },
    // Champs des plannings créés avant les horaires par jour (conservés pour l'affichage).
    activities: [{ type: String, trim: true }],
    startDate: { type: Date },
    endDate: { type: Date },
  },
  { timestamps: true }
);

parentToolkitItemSchema.index({ parent: 1, itemType: 1, createdAt: -1 });

module.exports = mongoose.model('ParentToolkitItem', parentToolkitItemSchema);
