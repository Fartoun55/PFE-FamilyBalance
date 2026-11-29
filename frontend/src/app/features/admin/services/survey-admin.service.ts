import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import {
  SurveyQuestionFilters,
  SurveyQuestionListResponse,
  SurveyQuestionPayload,
  SurveyQuestionResponse,
} from '../models/survey-admin.models';

/** Questions du questionnaire — API réservée aux administrateurs (/api/admin/survey-questions). */
@Injectable({ providedIn: 'root' })
export class SurveyAdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/admin/survey-questions`;

  list(filters: SurveyQuestionFilters = {}): Observable<SurveyQuestionListResponse> {
    let params = new HttpParams();
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters.ageSegment) params = params.set('ageSegment', filters.ageSegment);
    if (filters.domain) params = params.set('domain', filters.domain);
    return this.http.get<SurveyQuestionListResponse>(this.baseUrl, { params });
  }

  get(id: string): Observable<SurveyQuestionResponse> {
    return this.http.get<SurveyQuestionResponse>(`${this.baseUrl}/${id}`);
  }

  create(payload: SurveyQuestionPayload): Observable<SurveyQuestionResponse> {
    return this.http.post<SurveyQuestionResponse>(this.baseUrl, payload);
  }

  update(id: string, payload: Partial<SurveyQuestionPayload>): Observable<SurveyQuestionResponse> {
    return this.http.patch<SurveyQuestionResponse>(`${this.baseUrl}/${id}`, payload);
  }

  setStatus(id: string, active: boolean): Observable<SurveyQuestionResponse> {
    return this.http.patch<SurveyQuestionResponse>(`${this.baseUrl}/${id}/status`, { active });
  }

  remove(id: string): Observable<{ status: string; message: string }> {
    return this.http.delete<{ status: string; message: string }>(`${this.baseUrl}/${id}`);
  }
}
