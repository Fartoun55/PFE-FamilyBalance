# FamilyBalance — Description des modules

Description détaillée de chaque module de la plateforme : objectif, acteurs, fonctionnalités, règles de gestion, données, interfaces et points d’accès de l’API. Une version Word de ce document sert au rapport de PFE.

## Sommaire

- [1. Authentification et gestion des comptes](#1-authentification-et-gestion-des-comptes)
- [2. Suivi et évaluation](#2-suivi-et-évaluation)
- [3. Espace famille](#3-espace-famille)
- [4. Éducation et prévention](#4-éducation-et-prévention)
- [5. Téléconsultation](#5-téléconsultation)
- [6. Administration](#6-administration)
- [7. Fonctions transverses](#7-fonctions-transverses)

## Rôles des utilisateurs

| Rôle | Description |
|---|---|
| Parent | Évalue sa famille, suit ses enfants, utilise l’espace éducatif et la téléconsultation. |
| Adolescent | Répond aux questionnaires, consulte son suivi, suit les parcours e-learning et valide le contrat familial. |
| Spécialiste | Reçoit les demandes de téléconsultation, consulte les bilans partagés et échange avec les familles. |
| Administrateur | Gère les comptes, les spécialistes et les ressources éducatives. |

## 1. Authentification et gestion des comptes

**Objectif** : Permettre à chaque utilisateur de créer un compte, de se connecter de façon sécurisée et de gérer ses informations personnelles, avec des droits adaptés à son rôle.

**Acteurs** : Parent, Adolescent, Spécialiste, Administrateur.

### Fonctionnalités

- **Inscription** : création d’un compte parent ou spécialiste (le spécialiste renseigne sa spécialisation, son numéro d’inscription à l’Ordre, sa ville et son tarif en dinars).
- **Confirmation de l’adresse e-mail** : un lien à usage unique, valable 24 heures, active le compte. Aucune connexion n’est possible avant cette confirmation.
- **Connexion en deux étapes (MFA)** : après le mot de passe, un code à 6 chiffres est envoyé par e-mail ; il est valable 10 minutes et bloqué après 5 essais erronés.
- **Session sécurisée** : jeton d’accès JWT de courte durée (15 minutes) et jeton de rafraîchissement (7 jours) stocké dans un cookie HttpOnly, renouvelé à chaque utilisation (rotation).
- **Mot de passe oublié** : lien de réinitialisation à usage unique, valable 1 heure ; la réponse ne révèle jamais si l’adresse existe.
- **Profil** : modification du prénom, du nom et du téléphone, changement de mot de passe (toutes les autres sessions sont alors révoquées).
- **Photo de profil** : ajout, remplacement ou suppression ; l’image est recadrée et compressée dans le navigateur (512 × 512 px) avant l’envoi.
- **Comptes adolescents** : le parent crée le compte de son enfant, qui lui est rattaché.
- **Déconnexion** : la session est invalidée côté serveur.

### Règles de gestion et sécurité

- **Politique de mot de passe** : au moins 10 caractères, une majuscule, une minuscule et un chiffre.
- Mots de passe chiffrés avec bcrypt, jamais conservés en clair.
- Contrôle d’accès par rôle sur chaque route de l’API (middleware protect et authorizeRoles).
- Création d’un compte administrateur protégée par une clé d’inscription secrète.
- Limitation du nombre de requêtes (120 par adresse IP toutes les 15 minutes) contre les attaques par force brute.
- **Photo de profil** : formats JPG, PNG ou WebP ; le contenu réel du fichier est vérifié (signature binaire) et un faux fichier est refusé.

### Données (modèles MongoDB)

- User (compte, rôle, profil adolescent, photo)
- RefreshToken
- MfaChallenge
- EmailVerificationToken
- PasswordResetToken

### Interfaces (Angular)

- login, register, verify-email, mfa-verify, forgot-password, reset-password, profile (features/auth/pages)
- add-adolescent (features/family/pages)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Inscription |
| POST | `/api/auth/verify-email` | Confirmation de l’e-mail |
| POST | `/api/auth/login` | Connexion (étape 1 : mot de passe) |
| POST | `/api/auth/verify-mfa` | Connexion (étape 2 : code MFA) |
| POST | `/api/auth/refresh` | Renouvellement de la session |
| POST | `/api/auth/logout` | Déconnexion |
| GET | `/api/auth/me` | Profil de l’utilisateur connecté |
| PATCH | `/api/auth/me` | Modification du profil |
| PATCH | `/api/auth/me/password` | Changement de mot de passe |
| POST | `/api/auth/me/avatar` | Envoi de la photo de profil |
| DELETE | `/api/auth/me/avatar` | Suppression de la photo |
| GET | `/api/auth/me/adolescents` | Adolescents rattachés au parent |
| POST | `/api/auth/me/adolescents` | Création d’un compte adolescent |
| POST | `/api/auth/forgot-password` | Demande de réinitialisation |
| POST | `/api/auth/reset-password` | Nouveau mot de passe |

## 2. Suivi et évaluation

**Objectif** : Évaluer le rapport aux écrans et le bien-être de l’enfant grâce à un questionnaire adapté à son âge, puis calculer un score et un niveau de risque accompagnés de recommandations.

**Acteurs** : Parent (pour lui-même ou pour un enfant), Adolescent.

### Fonctionnalités

- **Questionnaire adaptatif** : les questions dépendent de la tranche d’âge (3-6, 7-11, 12-15, 16-18 ans) et du domaine évalué (émotions, comportements, social, temps d’écran).
- **Règles de branchement** : certaines questions n’apparaissent qu’en fonction des réponses précédentes.
- **Reprise de session** : un questionnaire commencé peut être terminé plus tard.
- **Calcul du score** : score global sur 100 et quatre sous-scores (comportemental, émotionnel, social, parental).
- **Combinaison des domaines** : le score combine le dernier questionnaire de chaque domaine réalisé dans les 90 derniers jours, pour la même tranche d’âge ; la page Résultats indique les domaines évalués et ceux qui restent à compléter.
- Niveau de risque et recommandations personnalisées selon les sous-scores les plus faibles.
- Historique des scores et graphique d’évolution.
- Export du bilan en PDF.

### Règles de gestion et sécurité

- **Pondération dynamique selon l’âge** : par exemple, pour les 3-6 ans, la dimension parentale compte pour 40 % ; pour les 16-18 ans, la dimension émotionnelle compte pour 35 %.
- **Seuils de risque** : 75 à 100 = équilibre sain (vert) ; 50 à 74 = vigilance légère (orange) ; 25 à 49 = risque modéré (orange) ; moins de 25 = risque élevé (rouge).
- Un score à risque élevé crée une alerte (RiskAlert) et une notification au parent.
- Un parent ne peut évaluer que ses propres enfants.

### Données (modèles MongoDB)

- SurveyQuestion (question, domaine, tranche d’âge, règles de branchement)
- SurveySession (réponses, progression)
- ScoreRecord (score, sous-scores, pondérations, niveau de risque)
- RiskAlert

### Interfaces (Angular)

- dynamic-survey (features/survey/pages)
- scoring-dashboard (features/scoring/pages)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/surveys/catalog` | Catalogue des questionnaires selon l’âge |
| POST | `/api/surveys/sessions/start` | Démarrer ou reprendre un questionnaire |
| PATCH | `/api/surveys/sessions/:id/answers` | Enregistrer des réponses |
| POST | `/api/surveys/sessions/:id/complete` | Terminer le questionnaire |
| POST | `/api/scoring/sessions/:id/calculate` | Calculer le score |
| GET | `/api/scoring/latest` | Dernier score |
| GET | `/api/scoring/history` | Historique des scores |
| GET | `/api/scoring/report/latest-pdf` | Bilan PDF |

## 3. Espace famille

**Objectif** : Donner au parent une vue d’ensemble de l’équilibre numérique de chacun de ses enfants et à l’adolescent un espace personnel.

**Acteurs** : Parent, Adolescent.

### Fonctionnalités

- **Tableau de bord famille** : liste des enfants rattachés avec leur dernier score, leur niveau de risque et les alertes ouvertes.
- **Fiche détaillée par enfant** : évolution des scores, sous-scores et recommandations.
- **Rappels de réévaluation** : un nouveau questionnaire est conseillé tous les 3 mois.
- Export du rapport d’un enfant en PDF.
- **Espace adolescent** : son propre suivi, ses résultats et les ressources adaptées à son âge.
- **Sélection d’un enfant** : l’enfant choisi est mémorisé pour filtrer automatiquement les autres modules (questionnaire, ressources).

### Règles de gestion et sécurité

- Un parent ne voit que les enfants qui lui sont rattachés.
- Sans photo de profil, l’interface affiche les initiales de l’enfant (aucun service externe).

### Données (modèles MongoDB)

- User (lien parent → adolescent)
- ScoreRecord
- RiskAlert

### Interfaces (Angular)

- family-dashboard (features/family/pages)
- adolescent-dashboard (features/dashboard/pages)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/family-dashboard/overview` | Vue d’ensemble de la famille |
| GET | `/api/family-dashboard/children/:id` | Fiche détaillée d’un enfant |
| GET | `/api/family-dashboard/children/:id/report-pdf` | Rapport PDF d’un enfant |
| GET | `/api/adolescent-dashboard/overview` | Espace adolescent |
| GET | `/api/adolescent-dashboard/resources` | Ressources pour l’adolescent |

## 4. Éducation et prévention

**Objectif** : Aider parents et enfants à adopter un usage sain et responsable du numérique : apprendre, sensibiliser aux dangers d’Internet et organiser le temps d’écran.

**Acteurs** : Parent, Adolescent, Administrateur (gestion des ressources).

### Fonctionnalités

#### 4.1 Espace de ressources éducatives

- Articles, vidéos, guides PDF et liens externes publiés par l’administrateur.
- Recherche par mot-clé, filtres par catégorie, par format, par âge (enfant sélectionné ou tranche d’âge) et par niveau.
- Téléchargement des guides PDF.
- **Favoris** : ajout d’une ressource d’un clic sur l’étoile et filtre « Mes favoris ».

#### 4.2 Parcours e-learning par niveau

- **Trois niveaux** : Niveau 1 Enfants (6-10 ans, débutant), Niveau 2 Préadolescents (11-13 ans, intermédiaire), Niveau 3 Adolescents (14-17 ans, avancé).
- **Trois cours par niveau** : dangers d’Internet, informations personnelles, jeux en ligne ; réseaux sociaux, fausses informations, cyberharcèlement ; identité numérique, vie privée, comportement responsable.
- **Chaque cours** : une leçon, des points clés et un quiz de 5 questions noté.
- Un cours est réussi à partir de 70 % de bonnes réponses ; les corrections sont expliquées après chaque quiz.
- **Progression enregistrée** : cours terminés, pourcentage d’avancement, meilleur score et taux de réussite ; le niveau conseillé selon l’âge est indiqué.

#### 4.3 Boîte à outils familiale

- **Contrat numérique** : tableau « règle → engagement », dix règles proposées, associé à un enfant.
- **Validation à deux** : le parent et l’enfant valident le contrat chacun depuis leur compte ; toute modification oblige à le valider de nouveau.
- **Planning d’utilisation des écrans** : plages horaires autorisées et durée maximale pour chaque jour ; un planning type est proposé.
- L’adolescent consulte les engagements et les horaires qui le concernent.
- **Le planning est un outil d’organisation** : il ne bloque pas automatiquement les appareils.

#### 4.4 Newsletter personnalisée

- Abonnement, choix des thèmes préférés (temps d’écran, réseaux sociaux, cyberharcèlement, jeux vidéo, sécurité et vie privée, contrôle parental) et de la fréquence (hebdomadaire ou mensuelle).
- **Contenu** : conseils adaptés à l’âge de chaque enfant, repères de temps d’écran, articles récemment ajoutés et parcours e-learning conseillés.
- Envoi périodique automatique par e-mail, aperçu dans l’application et historique des éditions.
- Désabonnement à tout moment, dans l’application ou par le lien de l’e-mail (sans connexion).

### Règles de gestion et sécurité

- Une ressource est créée en brouillon et n’est visible des familles qu’après publication.
- Les liens externes doivent être des adresses web réelles (http ou https) ; les domaines d’exemple sont refusés.
- Les bonnes réponses des quiz restent sur le serveur et ne sont envoyées qu’après correction.
- Seul le parent crée, modifie ou supprime un contrat ou un planning ; l’enfant ne peut que le consulter et valider le contrat.
- La newsletter est réservée aux parents ; l’envoi périodique évite les doublons même avec plusieurs instances du serveur.

### Données (modèles MongoDB)

- EducationalResource
- ResourceFavorite
- LearningProgress (cours terminés, résultats des quiz)
- ParentToolkitItem (contrat, planning)
- NewsletterSubscription
- NewsletterDigest

### Interfaces (Angular)

- education-space (features/education/pages)
- resource-library, learning-paths, parent-toolbox, newsletter-panel, resource-admin (features/education/components)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/education/resources` | Bibliothèque (filtres âge, catégorie, niveau, recherche) |
| GET | `/api/education/resources/favorites` | Mes favoris |
| POST / DELETE | `/api/education/resources/:id/favorite` | Ajouter / retirer un favori |
| GET | `/api/education/learning/levels` | Niveaux, cours et progression |
| POST | `/api/education/learning/levels/:l/courses/:c/quiz` | Correction d’un quiz |
| GET | `/api/education/toolbox` | Contrats et plannings |
| POST | `/api/education/toolbox/contracts` | Créer un contrat |
| POST | `/api/education/toolbox/schedules` | Créer un planning |
| PATCH / DELETE | `/api/education/toolbox/:id` | Modifier / supprimer |
| POST | `/api/education/toolbox/:id/validate` | Valider un contrat |
| GET / PUT | `/api/education/newsletter/settings, /subscription` | Abonnement et préférences |
| GET | `/api/education/newsletter/preview` | Aperçu d’une édition |
| POST | `/api/education/newsletter/send` | Recevoir maintenant par e-mail |
| GET | `/api/education/newsletter/unsubscribe` | Désabonnement (lien de l’e-mail) |
| … | `/api/education/admin/resources` | Gestion des ressources par l’administrateur |

## 5. Téléconsultation

**Objectif** : Mettre les familles en relation avec des spécialistes (psychologues, pédopsychiatres…) à distance : prise de rendez-vous, échanges et visioconférence.

**Acteurs** : Parent, Adolescent, Spécialiste.

### Fonctionnalités

- Annuaire des spécialistes avec filtres (spécialisation, ville, tarif maximum en dinars).
- Créneaux disponibles calculés à partir des disponibilités hebdomadaires de chaque spécialiste (créneaux de 30 minutes par défaut).
- Réservation d’un rendez-vous, sans double réservation possible d’un même créneau.
- Annulation ou déplacement d’un rendez-vous ; l’autre partie est notifiée.
- **Partage du bilan** : le patient décide de partager son bilan FamilyBalance avec le spécialiste.
- Messagerie sécurisée liée au rendez-vous.
- Visioconférence par Jitsi Meet.
- **Tableau de bord du spécialiste** : patients, rendez-vous, scores et alertes.

### Règles de gestion et sécurité

- Messages chiffrés en base de données avec AES-256-GCM.
- Le bilan n’est visible par le spécialiste que si le patient l’a partagé.
- Un spécialiste ne peut pas être supprimé tant qu’il a des rendez-vous à venir.

### Données (modèles MongoDB)

- TeleconsultationSpecialistProfile (spécialité, tarif, disponibilités)
- TeleconsultationAppointment
- TeleconsultationMessage (chiffré)

### Interfaces (Angular)

- teleconsultation (features/teleconsultation/pages)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/teleconsultation/specialists` | Annuaire des spécialistes |
| GET | `/api/teleconsultation/specialists/:id/slots` | Créneaux disponibles |
| POST | `/api/teleconsultation/appointments` | Réserver |
| GET | `/api/teleconsultation/appointments/me` | Mes rendez-vous |
| PATCH | `/api/teleconsultation/appointments/:id/cancel` | Annuler |
| PATCH | `/api/teleconsultation/appointments/:id/reschedule` | Déplacer |
| POST | `/api/teleconsultation/appointments/:id/share-bilan` | Partager le bilan |
| GET / POST | `/api/teleconsultation/appointments/:id/messages` | Messagerie |
| GET | `/api/teleconsultation/appointments/:id/room` | Salle de visioconférence |
| GET | `/api/teleconsultation/dashboard` | Tableau de bord du spécialiste |

## 6. Administration

**Objectif** : Permettre à l’administrateur de gérer les utilisateurs, les spécialistes et les contenus de la plateforme.

**Acteurs** : Administrateur.

### Fonctionnalités

- **Gestion des comptes** : création, modification, activation ou désactivation, suppression.
- **Suppression en cascade** : toutes les données liées au compte sont effacées (scores, sessions, rendez-vous, notifications, photo…).
- **Gestion des spécialistes** : fiche d’annuaire, spécialisation, tarif et disponibilités.
- Exports de la liste des comptes en Excel, Word et PDF, et export anonymisé.
- **Gestion des ressources éducatives** : ajout (image, PDF, vidéo, lien), modification, publication et dépublication.
- **File de modération** : les ressources en brouillon en attente de publication.
- **Gestion des questionnaires** : consultation (détail d'une question, réponses et scores, enchaînement, nombre de questionnaires répondus), aperçu du questionnaire d'une tranche d'âge et d'une dimension tel que la famille le remplit, ajout, modification, activation ou désactivation et suppression des questions, par dimension (émotions, comportements, social, temps d’écran) et par tranche d’âge (3-6, 7-11, 12-15, 16-18 ans). Un tableau indique le nombre de questions actives pour chaque tranche d’âge et chaque dimension. Types de question : choix unique (chaque réponse porte un score de 0 à 100), échelle de 1 à 5 (éventuellement inversée) ou réponse libre.

### Règles de gestion et sécurité

- Toutes les routes d’administration sont réservées au rôle administrateur.
- **Questionnaires** : toutes les questions, y compris les questions d’origine, sont modifiables et supprimables ; une question d’origine modifiée n’est plus resynchronisée avec le jeu initial. Chaque dimension garde au moins une question active par tranche d’âge. La suppression d’une question d’origine ou déjà répondue est « douce » : elle n’est plus posée ni listée, et les réponses déjà données restent dans les bilans. Le score d’une réponse est enregistré avec elle et utilisé par le calcul des sous-scores.
- Un compte désactivé ne peut plus se connecter.
- Les fichiers envoyés sont vérifiés (type et signature binaire) et limités en taille.

### Données (modèles MongoDB)

- User
- TeleconsultationSpecialistProfile
- EducationalResource
- SurveyQuestion (origine, score des réponses, échelle inversée)

### Interfaces (Angular)

- admin-dashboard (features/auth/pages)
- specialists-admin et specialist-form (features/admin)
- survey-questions-admin et survey-question-form (features/admin)
- resource-admin (features/education/components)

### Points d’accès de l’API

| Méthode | Route | Description |
|---|---|---|
| GET / POST | `/api/admin/accounts` | Lister / créer des comptes |
| GET / PATCH / DELETE | `/api/admin/accounts/:id` | Consulter / modifier / supprimer |
| PATCH | `/api/admin/accounts/:id/status` | Activer ou désactiver |
| GET / POST | `/api/admin/specialists` | Lister / créer des spécialistes |
| GET / PATCH / DELETE | `/api/admin/specialists/:id` | Gérer un spécialiste |
| GET / POST | `/api/admin/survey-questions` | Lister (filtres tranche d’âge, dimension, statut) / ajouter une question |
| GET / PATCH / DELETE | `/api/admin/survey-questions/:id` | Consulter / modifier / supprimer une question |
| PATCH | `/api/admin/survey-questions/:id/status` | Activer ou désactiver une question |
| GET | `/api/admin/content/moderation-queue` | File de modération |
| GET | `/api/admin/exports/accounts-excel | -word | -pdf` | Exports des comptes |
| GET | `/api/admin/exports/anonymized-users` | Export anonymisé |

## 7. Fonctions transverses

### Notifications en temps réel

Notifications instantanées (Socket.IO) affichées dans la cloche de l’en-tête : rendez-vous, nouveaux messages, résultats et alertes de risque, rappels de réévaluation, nouvelles ressources et contrat numérique à valider.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/notifications/` | Liste des notifications |
| GET | `/api/notifications/unread-count` | Nombre de notifications non lues |
| PATCH | `/api/notifications/:id/read` | Marquer comme lue |
| PATCH | `/api/notifications/read-all` | Tout marquer comme lu |
| DELETE | `/api/notifications/:id` | Supprimer |

### Déploiement

- **Conteneurisation** : une image Docker pour le backend et une pour le frontend (servi par nginx).
- **Kubernetes (MicroK8s)** : namespace dédié, MongoDB en StatefulSet avec volume persistant, volume persistant pour les fichiers envoyés, Ingress.
- **Santé du service** : sondes readiness et liveness sur `/health`.
- **CI/CD** : pipeline Azure DevOps (tests, construction des images, déploiement).
