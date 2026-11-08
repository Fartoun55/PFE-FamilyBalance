const mongoose = require('mongoose');

const { Schema } = mongoose;

// Ressource éducative ajoutée aux favoris par un utilisateur.
const resourceFavoriteSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resource: { type: Schema.Types.ObjectId, ref: 'EducationalResource', required: true },
  },
  { timestamps: true }
);

resourceFavoriteSchema.index({ user: 1, resource: 1 }, { unique: true });

module.exports = mongoose.model('ResourceFavorite', resourceFavoriteSchema);
