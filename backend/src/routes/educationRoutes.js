const express = require('express');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadResourceFile } = require('../middleware/uploadMiddleware');
const {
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
} = require('../controllers/educationController');

const router = express.Router();

// Lien « se désabonner » des e-mails : public, protégé par un jeton personnel.
router.get('/newsletter/unsubscribe', newsletterUnsubscribe);

router.use(protect);

// Bibliothèque de ressources et favoris
router.get('/resources', resources);
router.get('/resources/categories', categories);
router.get('/resources/favorites', favorites);
router.post('/resources/:id/favorite', favoriteAdd);
router.delete('/resources/:id/favorite', favoriteRemove);

// Parcours e-learning par niveau
router.get('/learning/levels', learningLevels);
router.post('/learning/levels/:levelId/courses/:courseId/quiz', quizSubmit);

// Boîte à outils familiale : le service vérifie les rôles (parent : gestion ; adolescent :
// consultation et validation des contrats qui le concernent).
router.get('/toolbox', toolbox);
router.get('/toolbox/templates', toolboxTemplates);
router.post('/toolbox/contracts', createContract);
router.post('/toolbox/schedules', createSchedule);
router.patch('/toolbox/:id', updateToolboxEntry);
router.delete('/toolbox/:id', deleteToolboxEntry);
router.post('/toolbox/:id/validate', validateToolboxContract);

// Newsletter (parents)
router.get('/newsletter/settings', newsletterSettings);
router.put('/newsletter/subscription', newsletterSubscriptionUpdate);
router.get('/newsletter/preview', newsletterPreview);
router.get('/newsletter/history', newsletterHistory);
router.post('/newsletter/send', newsletterSend);
router.get('/newsletter/:id', newsletterById);

// Gestion des ressources éducatives : réservée à l'administrateur (ajout, modification,
// suppression, publication). `uploadResourceFile` n'intervient que sur les requêtes
// multipart/form-data (création/modification) et laisse passer un champ fichier absent.
router.get('/admin/resources', authorizeRoles('admin'), adminListResources);
router.post('/admin/resources', authorizeRoles('admin'), uploadResourceFile, adminCreateResource);
router.patch('/admin/resources/:id', authorizeRoles('admin'), uploadResourceFile, adminUpdateResource);
router.delete('/admin/resources/:id', authorizeRoles('admin'), adminDeleteResource);
router.patch('/admin/resources/:id/publish', authorizeRoles('admin'), adminPublishResource);
router.patch('/admin/resources/:id/unpublish', authorizeRoles('admin'), adminUnpublishResource);

module.exports = router;
