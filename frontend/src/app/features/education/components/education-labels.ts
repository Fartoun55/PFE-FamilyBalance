import { EducationResourceContentType } from '../models/education.models';

export const CONTENT_TYPE_LABELS: Record<EducationResourceContentType, string> = {
  image: 'Image',
  pdf: 'PDF',
  video: 'Vidéo',
  link: 'Article / lien',
};

export const CONTENT_TYPE_ICONS: Record<EducationResourceContentType, string> = {
  image: 'image',
  pdf: 'picture_as_pdf',
  video: 'play_circle',
  link: 'article',
};

export const CONTENT_ACTION_LABELS: Record<EducationResourceContentType, string> = {
  image: 'Voir l’image',
  pdf: 'Lire',
  video: 'Regarder',
  link: 'Consulter',
};

export const LEVEL_LABELS: Record<string, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

export const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** « 90 » → « 1 h 30 ». */
export const formatMinutes = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

export const ageFromBirthDate = (birthDateIso: string | null | undefined): number | null => {
  if (!birthDateIso) return null;
  const birth = new Date(birthDateIso);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const hadBirthday = now.getMonth() > birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
  if (!hadBirthday) age -= 1;
  return age;
};
