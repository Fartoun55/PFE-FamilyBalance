import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import {
  ContractPayload,
  EducationResource,
  EducationResourceFormValue,
  LearningLevel,
  LearningSummary,
  NewsletterHistoryEntry,
  NewsletterPreview,
  NewsletterSubscription,
  NewsletterTheme,
  ParentToolboxItem,
  QuizResult,
  ResourceFilters,
  SchedulePayload,
  ToolboxTemplates,
} from '../../features/education/models/education.models';

interface ResourceResponse {
  status: string;
  count: number;
  resources: EducationResource[];
}

interface CategoriesResponse {
  status: string;
  categories: string[];
}

interface FavoritesResponse {
  status: string;
  ids: string[];
  resources: EducationResource[];
}

interface SingleResourceResponse {
  status: string;
  message: string;
  resource: EducationResource;
}

interface MessageResponse {
  status: string;
  message: string;
}

interface LevelsResponse {
  status: string;
  levels: LearningLevel[];
  passPercent: number;
  summary: LearningSummary;
}

interface ToolboxResponse {
  status: string;
  count: number;
  items: ParentToolboxItem[];
}

interface ToolboxItemResponse {
  status: string;
  message: string;
  item: ParentToolboxItem;
}

interface TemplatesResponse {
  status: string;
  templates: ToolboxTemplates;
}

interface NewsletterSettingsResponse {
  status: string;
  subscription: NewsletterSubscription;
  themes: NewsletterTheme[];
}

interface SubscriptionResponse {
  status: string;
  message: string;
  subscription: NewsletterSubscription;
}

interface NewsletterResponse {
  status: string;
  newsletter: NewsletterPreview;
}

interface NewsletterHistoryResponse {
  status: string;
  count: number;
  history: NewsletterHistoryEntry[];
}

interface NewsletterSendResponse {
  status: string;
  message: string;
  sent: boolean;
  newsletter: NewsletterPreview;
}

@Injectable({ providedIn: 'root' })
export class EducationService {
  private readonly base = `${API_BASE_URL}/education`;
  private readonly options = { withCredentials: true };

  constructor(private readonly http: HttpClient) {}

  // --- Bibliothèque et favoris -----------------------------------------------------------

  getResources(filters: ResourceFilters): Observable<ResourceResponse> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') params[key] = String(value);
    }
    return this.http.get<ResourceResponse>(`${this.base}/resources`, { ...this.options, params });
  }

  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(`${this.base}/resources/categories`, this.options);
  }

  getFavorites(): Observable<FavoritesResponse> {
    return this.http.get<FavoritesResponse>(`${this.base}/resources/favorites`, this.options);
  }

  addFavorite(id: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.base}/resources/${id}/favorite`, {}, this.options);
  }

  removeFavorite(id: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/resources/${id}/favorite`, this.options);
  }

  // --- Administration des ressources (Admin uniquement) ---------------------------

  adminListResources(): Observable<ResourceResponse> {
    return this.http.get<ResourceResponse>(`${this.base}/admin/resources`, this.options);
  }

  private buildResourceFormData(value: EducationResourceFormValue, file: File | null): FormData {
    const formData = new FormData();
    formData.append('title', value.title);
    formData.append('description', value.description);
    formData.append('category', value.category);
    formData.append('ageMin', String(value.ageMin));
    formData.append('ageMax', String(value.ageMax));
    formData.append('contentType', value.contentType);
    if (value.externalUrl) formData.append('externalUrl', value.externalUrl);
    if (value.themes) formData.append('themes', value.themes);
    if (value.estimatedMinutes != null) formData.append('estimatedMinutes', String(value.estimatedMinutes));
    if (value.difficulty) formData.append('difficulty', value.difficulty);
    if (file) formData.append('file', file, file.name);
    return formData;
  }

  adminCreateResource(value: EducationResourceFormValue, file: File | null): Observable<SingleResourceResponse> {
    return this.http.post<SingleResourceResponse>(`${this.base}/admin/resources`, this.buildResourceFormData(value, file), this.options);
  }

  adminUpdateResource(id: string, value: EducationResourceFormValue, file: File | null): Observable<SingleResourceResponse> {
    return this.http.patch<SingleResourceResponse>(`${this.base}/admin/resources/${id}`, this.buildResourceFormData(value, file), this.options);
  }

  adminDeleteResource(id: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/admin/resources/${id}`, this.options);
  }

  adminPublishResource(id: string): Observable<SingleResourceResponse> {
    return this.http.patch<SingleResourceResponse>(`${this.base}/admin/resources/${id}/publish`, {}, this.options);
  }

  adminUnpublishResource(id: string): Observable<SingleResourceResponse> {
    return this.http.patch<SingleResourceResponse>(`${this.base}/admin/resources/${id}/unpublish`, {}, this.options);
  }

  // --- Parcours e-learning par niveau -------------------------------------------------

  getLearningLevels(): Observable<LevelsResponse> {
    return this.http.get<LevelsResponse>(`${this.base}/learning/levels`, this.options);
  }

  submitQuiz(levelId: string, courseId: string, answers: number[]): Observable<QuizResult> {
    return this.http.post<QuizResult>(`${this.base}/learning/levels/${levelId}/courses/${courseId}/quiz`, { answers }, this.options);
  }

  // --- Boîte à outils familiale -------------------------------------------------------

  getToolbox(): Observable<ToolboxResponse> {
    return this.http.get<ToolboxResponse>(`${this.base}/toolbox`, this.options);
  }

  getToolboxTemplates(): Observable<TemplatesResponse> {
    return this.http.get<TemplatesResponse>(`${this.base}/toolbox/templates`, this.options);
  }

  createContract(payload: ContractPayload): Observable<ToolboxItemResponse> {
    return this.http.post<ToolboxItemResponse>(`${this.base}/toolbox/contracts`, payload, this.options);
  }

  createSchedule(payload: SchedulePayload): Observable<ToolboxItemResponse> {
    return this.http.post<ToolboxItemResponse>(`${this.base}/toolbox/schedules`, payload, this.options);
  }

  updateToolboxItem(id: string, payload: ContractPayload | SchedulePayload): Observable<ToolboxItemResponse> {
    return this.http.patch<ToolboxItemResponse>(`${this.base}/toolbox/${id}`, payload, this.options);
  }

  deleteToolboxItem(id: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/toolbox/${id}`, this.options);
  }

  validateContract(id: string): Observable<ToolboxItemResponse> {
    return this.http.post<ToolboxItemResponse>(`${this.base}/toolbox/${id}/validate`, {}, this.options);
  }

  // --- Newsletter -------------------------------------------------------------------------

  getNewsletterSettings(): Observable<NewsletterSettingsResponse> {
    return this.http.get<NewsletterSettingsResponse>(`${this.base}/newsletter/settings`, this.options);
  }

  updateNewsletterSubscription(payload: Partial<Pick<NewsletterSubscription, 'subscribed' | 'themes' | 'frequency'>>): Observable<SubscriptionResponse> {
    return this.http.put<SubscriptionResponse>(`${this.base}/newsletter/subscription`, payload, this.options);
  }

  getNewsletterPreview(): Observable<NewsletterResponse> {
    return this.http.get<NewsletterResponse>(`${this.base}/newsletter/preview`, this.options);
  }

  getNewsletterHistory(): Observable<NewsletterHistoryResponse> {
    return this.http.get<NewsletterHistoryResponse>(`${this.base}/newsletter/history`, this.options);
  }

  getNewsletter(id: string): Observable<NewsletterResponse> {
    return this.http.get<NewsletterResponse>(`${this.base}/newsletter/${id}`, this.options);
  }

  sendNewsletter(): Observable<NewsletterSendResponse> {
    return this.http.post<NewsletterSendResponse>(`${this.base}/newsletter/send`, {}, this.options);
  }
}
