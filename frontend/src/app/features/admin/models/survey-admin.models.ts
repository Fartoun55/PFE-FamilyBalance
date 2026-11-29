export type SurveyDomain = 'emotions' | 'comportements' | 'social' | 'screen_time';
export type SurveyQuestionType = 'single-choice' | 'likert' | 'text';
export type AgeSegmentKey = '3-6' | '7-11' | '12-15' | '16-18';

export interface SurveyQuestionOption {
  label: string;
  value?: string;
  /** Score de bien-être 0-100 (absent pour les questions d'origine). */
  score?: number;
}

export interface AdminSurveyQuestion {
  _id: string;
  code: string;
  domain: SurveyDomain;
  domainLabel: string;
  ageSegments: AgeSegmentKey[];
  order: number;
  type: SurveyQuestionType;
  prompt: string;
  helpText?: string;
  options: SurveyQuestionOption[];
  reverseScale?: boolean;
  source: 'seed' | 'admin';
  /** Question d'origine modifiée par un administrateur. */
  customized?: boolean;
  branchingRules?: SurveyBranchRule[];
  defaultNextCode?: string;
  active: boolean;
  answerCount?: number;
}

export interface SurveyBranchRule {
  values?: string[];
  minValue?: number;
  maxValue?: number;
  nextCode: string;
}

export interface SurveyCoverageCell {
  domain: SurveyDomain;
  active: number;
  total: number;
}

export interface SurveyCoverageRow {
  ageSegment: AgeSegmentKey;
  label: string;
  domains: SurveyCoverageCell[];
}

export interface SurveyQuestionListResponse {
  status: string;
  count: number;
  questions: AdminSurveyQuestion[];
  coverage: SurveyCoverageRow[];
  meta: {
    domains: { value: SurveyDomain; label: string }[];
    ageSegments: { value: AgeSegmentKey; label: string }[];
  };
}

export interface SurveyQuestionResponse {
  status: string;
  message?: string;
  question: AdminSurveyQuestion;
}

export interface SurveyQuestionFilters {
  ageSegment?: AgeSegmentKey | '';
  domain?: SurveyDomain | '';
  status?: 'all' | 'active' | 'inactive';
  search?: string;
}

export interface SurveyQuestionPayload {
  domain: SurveyDomain;
  ageSegments: AgeSegmentKey[];
  type: SurveyQuestionType;
  prompt: string;
  helpText?: string;
  order?: number | null;
  options?: SurveyQuestionOption[];
  reverseScale?: boolean;
  active?: boolean;
}

export const DOMAIN_OPTIONS: { value: SurveyDomain; label: string; icon: string }[] = [
  { value: 'emotions', label: 'Émotions', icon: 'mood' },
  { value: 'comportements', label: 'Comportements', icon: 'directions_run' },
  { value: 'social', label: 'Social', icon: 'groups' },
  { value: 'screen_time', label: "Temps d'écran", icon: 'devices' },
];

export const AGE_SEGMENT_OPTIONS: { value: AgeSegmentKey; label: string }[] = [
  { value: '3-6', label: '3 - 6 ans' },
  { value: '7-11', label: '7 - 11 ans' },
  { value: '12-15', label: '12 - 15 ans' },
  { value: '16-18', label: '16 - 18 ans' },
];

export const QUESTION_TYPE_OPTIONS: { value: SurveyQuestionType; label: string; hint: string }[] = [
  { value: 'single-choice', label: 'Choix unique', hint: 'Plusieurs réponses proposées, chacune avec un score de 0 à 100.' },
  { value: 'likert', label: 'Échelle de 1 à 5', hint: 'Accord avec une affirmation, de 1 (pas du tout) à 5 (tout à fait).' },
  { value: 'text', label: 'Réponse libre', hint: 'Texte libre, analysé par mots-clés pour le score.' },
];
