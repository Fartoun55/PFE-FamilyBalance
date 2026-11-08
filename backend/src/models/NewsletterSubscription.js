const mongoose = require('mongoose');

const { Schema } = mongoose;

// Abonnement d'un parent à la newsletter : thèmes choisis, fréquence et suivi des envois.
const newsletterSubscriptionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    subscribed: { type: Boolean, default: false, index: true },
    themes: [{ type: String, trim: true }],
    frequency: { type: String, enum: ['weekly', 'monthly'], default: 'weekly' },
    subscribedAt: { type: Date },
    unsubscribedAt: { type: Date },
    lastSentAt: { type: Date },
    // Jeton du lien « se désabonner » des e-mails : permet de se désabonner sans se connecter.
    unsubscribeToken: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('NewsletterSubscription', newsletterSubscriptionSchema);
