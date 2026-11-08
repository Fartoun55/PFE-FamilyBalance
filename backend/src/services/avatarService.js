const path = require('path');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { deleteUploadedFile, verifyUploadedFileSignature } = require('../middleware/uploadMiddleware');

const avatarUrlOf = (file) => `/uploads/avatars/${path.basename(file.filename)}`;

/**
 * Enregistre la nouvelle photo de profil de l'utilisateur. Le contenu réel du fichier est
 * vérifié (signature binaire) : un fichier renommé en .png est refusé et effacé du disque.
 * L'ancienne photo, si elle était hébergée par le serveur, est supprimée.
 */
const setAvatar = async (userId, file) => {
  if (!file) {
    throw new AppError('Choisissez une photo à envoyer.', 400);
  }
  const newUrl = avatarUrlOf(file);

  if (!verifyUploadedFileSignature(file.path, file.mimetype)) {
    deleteUploadedFile(newUrl);
    throw new AppError("Le fichier n'est pas une image valide.", 400);
  }

  const user = await User.findById(userId);
  if (!user) {
    deleteUploadedFile(newUrl);
    throw new AppError('Utilisateur introuvable.', 404);
  }

  const previousUrl = user.avatarUrl;
  user.avatarUrl = newUrl;
  await user.save();
  if (previousUrl && previousUrl !== newUrl) deleteUploadedFile(previousUrl);

  return user.toSafeJSON();
};

const removeAvatar = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('Utilisateur introuvable.', 404);
  }
  const previousUrl = user.avatarUrl;
  user.avatarUrl = undefined;
  await user.save();
  deleteUploadedFile(previousUrl);
  return user.toSafeJSON();
};

module.exports = { setAvatar, removeAvatar };
