export type EducationResourceContentType = 'image' | 'pdf' | 'video' | 'link';
export type EducationResourceStatus = 'draft' | 'published';
export type EducationLevel = 'debutant' | 'intermediaire' | 'avance';

export interface EducationResource {
  _id: string;
  title: string;
  description: string;
  category: string;
  ageMin: number;
  ageMax: number;
  contentType: EducationResourceContentType;
  fileUrl?: string;
  externalUrl?: string;
  /** Toujours résolu par le backend en fileUrl || externalUrl : c'est ce champ qu'affiche l'UI. */
  contentUrl: string | null;
  themes: string[];
  estimatedMinutes: number;
  difficulty: EducationLevel;
  status: EducationResourceStatus;
  publishedAt?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Payload envoyé par le formulaire admin (hors fichier, géré séparément via FormData). */
export interface EducationResourceFormValue {
  title: string;
  description: string;
  category: string;
  ageMin: number;
  ageMax: number;
  contentType: EducationResourceContentType;
  externalUrl?: string;
  themes?: string;
  estimatedMinutes?: number;
  difficulty?: EducationLevel;
}

export interface ResourceFilters {
  age?: number;
  ageFrom?: number;
  ageTo?: number;
  category?: string;
  search?: string;
  level?: EducationLevel;
}

// --- Parcours e-learning par niveau ---------------------------------------------------

export interface QuizQuestion {
  question: string;
  options: string[];
}

export interface LearningCourse {
  id: string;
  title: string;
  durationMinutes: number;
  summary: string;
  content: string[];
  keyPoints: string[];
  resourceSearch: string;
  quiz: QuizQuestion[];
  completed: boolean;
  result: { bestScore: number; lastScore: number; total: number; bestPercent: number; attempts: number } | null;
}

export interface LearningLevel {
  id: string;
  order: number;
  title: string;
  ageLabel: string;
  difficulty: EducationLevel;
  description: string;
  recommendedFor: string[];
  courses: LearningCourse[];
  completedCourses: number;
  totalCourses: number;
  progressPercent: number;
  successRate: number | null;
}

export interface LearningSummary {
  totalCourses: number;
  completedCourses: number;
  progressPercent: number;
  successRate: number | null;
}

export interface QuizResult {
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  passPercent: number;
  newlyCompleted: boolean;
  bestScore: number;
  attempts: number;
  message: string;
  corrections: { correct: boolean; correctIndex: number; explanation: string }[];
}

// --- Boîte à outils familiale ---------------------------------------------------------

export interface PersonRef {
  _id: string;
  firstName: string;
  lastName?: string;
}

export interface ContractRule {
  rule: string;
  engagement: string;
}

export interface TimeSlot {
  start: string;
  end: string;
}

export interface PlanDay {
  day: number;
  slots: TimeSlot[];
  maxMinutes: number;
}

export interface ParentToolboxItem {
  _id: string;
  itemType: 'contract' | 'schedule';
  title: string;
  content: string;
  child?: PersonRef | null;
  parent?: PersonRef | null;
  rules?: ContractRule[];
  parentValidatedAt?: string | null;
  childValidatedAt?: string | null;
  fullyValidated?: boolean;
  days?: PlanDay[];
  weeklyMinutes?: number;
  activities?: string[];
  startDate?: string | null;
  endDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ContractPayload {
  title: string;
  content?: string;
  childId?: string | null;
  rules: ContractRule[];
}

export interface SchedulePayload {
  title: string;
  content?: string;
  childId?: string | null;
  days: PlanDay[];
}

export interface ToolboxTemplates {
  contractRules: ContractRule[];
  days: string[];
  defaultPlan: PlanDay[];
}

// --- Newsletter -------------------------------------------------------------------------

export interface NewsletterTheme {
  key: string;
  label: string;
}

export interface NewsletterSubscription {
  subscribed: boolean;
  themes: string[];
  frequency: 'weekly' | 'monthly';
  subscribedAt: string | null;
  lastSentAt: string | null;
  nextSendAt: string | null;
}

export interface NewsletterResource {
  _id: string;
  title: string;
  category: string;
  contentType: EducationResourceContentType;
  contentUrl: string | null;
  ageMin: number;
  ageMax: number;
  publishedAt: string;
}

export interface NewsletterPreview {
  newsletterId: string;
  createdAt: string;
  emailedAt: string | null;
  subject: string;
  greeting?: string;
  intro?: string;
  children?: { firstName: string; age: number | null; ageLabel: string | null }[];
  themes?: { key: string; label: string; tips: { ageLabel: string; text: string }[]; resources: NewsletterResource[] }[];
  screenTime?: { ageLabel: string; text: string }[];
  newResources?: NewsletterResource[];
  learning?: { id: string; title: string; ageLabel: string; courses: number; recommendedFor: string[] }[];
  profileInsights?: string[];
  scoreInsights?: string[];
  recommendations?: string[];
}

export interface NewsletterHistoryEntry {
  newsletterId: string;
  subject: string;
  createdAt: string;
  emailedAt: string | null;
}
