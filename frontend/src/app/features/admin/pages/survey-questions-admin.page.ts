import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { SurveyAdminService } from '../services/survey-admin.service';
import { SpecialistAdminService } from '../services/specialist-admin.service';
import { SurveyQuestionFormComponent } from '../components/survey-question-form.component';
import {
  AGE_SEGMENT_OPTIONS,
  AdminSurveyQuestion,
  AgeSegmentKey,
  DOMAIN_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  SurveyBranchRule,
  SurveyCoverageRow,
  SurveyDomain,
  SurveyQuestionFilters,
} from '../models/survey-admin.models';

@Component({
  selector: 'app-survey-questions-admin-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatSnackBarModule,
    MatTooltipModule,
    PageHeaderComponent,
    EmptyStateComponent,
    SurveyQuestionFormComponent,
  ],
  template: `
    <app-page-header
      eyebrow="Administration"
      title="Questionnaires"
      subtitle="Questions posées aux familles, par dimension et par tranche d'âge. Le score de chaque réponse alimente le bilan."
      illustration="survey"
    >
      <button type="button" class="fb-btn" (click)="openCreate()">
        <mat-icon>add</mat-icon>
        Ajouter une question
      </button>
    </app-page-header>

    <!-- Couverture : questions actives par tranche d'âge et par dimension -->
    <section class="fb-card coverage-card" aria-labelledby="coverage-title">
      <div class="coverage-head">
        <h2 id="coverage-title">Questions actives par tranche d'âge</h2>
        <p>Cliquez sur une case pour afficher ses questions.</p>
      </div>
      <div class="fb-table-wrap coverage-wrap">
        <table class="coverage">
          <thead>
            <tr>
              <th scope="col">Tranche d'âge</th>
              <th scope="col" *ngFor="let d of domains"><mat-icon>{{ d.icon }}</mat-icon>{{ d.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let row of coverage()">
              <th scope="row">{{ row.label }}</th>
              <td *ngFor="let cell of row.domains">
                <button
                  type="button"
                  class="cell"
                  [class.selected]="filters().ageSegment === row.ageSegment && filters().domain === cell.domain"
                  [class.empty]="cell.active === 0"
                  (click)="selectCell(row.ageSegment, cell.domain)"
                  [attr.aria-label]="row.label + ', ' + domainLabel(cell.domain) + ' : ' + cell.active + ' question(s) active(s) sur ' + cell.total"
                >
                  <strong>{{ cell.active }}</strong>
                  <small *ngIf="cell.total !== cell.active">/ {{ cell.total }}</small>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="fb-card list-card">
      <div class="toolbar">
        <label class="search">
          <mat-icon>search</mat-icon>
          <span class="fb-visually-hidden">Rechercher une question</span>
          <input type="search" [ngModel]="filters().search" (ngModelChange)="search$.next($event)" placeholder="Intitulé ou code…" />
        </label>
        <div class="segmented" role="group" aria-label="Statut de la question">
          <button type="button" *ngFor="let s of statuses" [class.active]="filters().status === s.value" [attr.aria-pressed]="filters().status === s.value" (click)="setFilter('status', s.value)">
            {{ s.label }}
          </button>
        </div>
        <select class="fb-select" [ngModel]="filters().domain" (ngModelChange)="setFilter('domain', $event)" aria-label="Filtrer par dimension">
          <option value="">Toutes les dimensions</option>
          <option *ngFor="let d of domains" [value]="d.value">{{ d.label }}</option>
        </select>
        <select class="fb-select" [ngModel]="filters().ageSegment" (ngModelChange)="setFilter('ageSegment', $event)" aria-label="Filtrer par tranche d'âge">
          <option value="">Toutes les tranches d'âge</option>
          <option *ngFor="let s of segments" [value]="s.value">{{ s.label }}</option>
        </select>
        <button
          type="button"
          class="fb-btn fb-btn--soft"
          (click)="openPreview()"
          [disabled]="!filters().ageSegment || !filters().domain"
          [matTooltip]="filters().ageSegment && filters().domain ? 'Voir le questionnaire tel que la famille le remplit' : 'Choisissez une tranche d’âge et une dimension (ou cliquez sur une case du tableau)'"
        >
          <mat-icon>visibility</mat-icon>Aperçu du questionnaire
        </button>
      </div>

      <div class="fb-alert fb-alert--error" role="alert" *ngIf="error()">
        <mat-icon>error_outline</mat-icon>
        <span>{{ error() }}</span>
        <button type="button" class="fb-btn fb-btn--ghost fb-btn--sm retry" (click)="load()">Réessayer</button>
      </div>

      <div class="fb-loading" *ngIf="loading() && !questions().length">
        <span class="fb-spinner"></span>
        Chargement des questions…
      </div>

      <ng-container *ngIf="!loading() || questions().length">
        <app-empty-state
          *ngIf="!error() && !questions().length"
          icon="search_off"
          illustration="empty-search"
          title="Aucune question"
          message="Aucune question ne correspond à ces critères."
        >
          <button type="button" class="fb-btn fb-btn--ghost" *ngIf="hasActiveFilters()" (click)="resetFilters()">Effacer les filtres</button>
          <button type="button" class="fb-btn" (click)="openCreate()"><mat-icon>add</mat-icon>Ajouter une question</button>
        </app-empty-state>

        <div class="fb-table-wrap" *ngIf="questions().length" [class.refreshing]="loading()">
          <table>
            <thead>
              <tr>
                <th>Question</th>
                <th>Dimension</th>
                <th>Tranches d'âge</th>
                <th>Réponse</th>
                <th>Statut</th>
                <th class="actions-col"><span class="fb-visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let q of questions(); trackBy: trackById" [class.inactive]="!q.active" (click)="openDetail(q)">
                <td class="prompt">
                  <strong>{{ q.prompt }}</strong>
                  <small>
                    <span class="order">n° {{ q.order }}</span>
                    <span class="fb-badge" [class.fb-badge--neutral]="q.source === 'seed'" [class.fb-badge--success]="q.source === 'admin'">
                      {{ q.source === 'seed' ? "Question d'origine" : 'Ajoutée' }}
                    </span>
                  </small>
                </td>
                <td><span class="domain"><mat-icon>{{ domainIcon(q.domain) }}</mat-icon>{{ domainLabel(q.domain) }}</span></td>
                <td><span class="ages">{{ ageLabels(q.ageSegments) }}</span></td>
                <td>
                  {{ typeLabel(q.type) }}
                  <small class="muted" *ngIf="q.type === 'single-choice' && q.source === 'admin'">{{ q.options.length }} réponses notées</small>
                  <small class="muted" *ngIf="q.type === 'likert' && q.reverseScale">échelle inversée</small>
                </td>
                <td (click)="$event.stopPropagation()">
                  <label class="toggle" [matTooltip]="q.active ? 'Désactiver : la question ne sera plus posée' : 'Activer la question'">
                    <input type="checkbox" [checked]="q.active" [disabled]="busyId() === q._id" (change)="toggleStatus(q)" [attr.aria-label]="(q.active ? 'Désactiver' : 'Activer') + ' la question n° ' + q.order" />
                    <span>{{ q.active ? 'Active' : 'Inactive' }}</span>
                  </label>
                </td>
                <td class="actions-col" (click)="$event.stopPropagation()">
                  <button type="button" class="row-btn" (click)="openDetail(q)" [attr.aria-label]="'Consulter la question n° ' + q.order" matTooltip="Consulter"><mat-icon>visibility</mat-icon></button>
                  <button type="button" class="row-btn" (click)="openEdit(q)" [attr.aria-label]="'Modifier la question n° ' + q.order" matTooltip="Modifier"><mat-icon>edit</mat-icon></button>
                  <button type="button" class="row-btn danger" (click)="askDelete(q)" [attr.aria-label]="'Supprimer la question n° ' + q.order" matTooltip="Supprimer"><mat-icon>delete</mat-icon></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="count" *ngIf="questions().length">{{ questions().length }} question(s) affichée(s)</p>
      </ng-container>
    </section>

    <!-- Consultation d'une question -->
    <div class="fb-modal-backdrop" *ngIf="detail() as d" (click)="closeDetail()">
      <div class="fb-modal detail-modal" role="dialog" aria-modal="true" aria-labelledby="sq-detail-title" (click)="$event.stopPropagation()">
        <header class="detail-head">
          <div class="detail-id">
            <span class="fb-eyebrow">{{ domainLabel(d.domain) }} · n° {{ d.order }}</span>
            <h2 id="sq-detail-title">{{ d.prompt }}</h2>
            <div class="badges">
              <span class="fb-badge" [class.fb-badge--success]="d.active" [class.fb-badge--neutral]="!d.active">{{ d.active ? 'Active' : 'Inactive' }}</span>
              <span class="fb-badge fb-badge--neutral">{{ d.source === 'seed' ? "Question d'origine" + (d.customized ? ' (modifiée)' : '') : 'Ajoutée par un administrateur' }}</span>
            </div>
          </div>
          <button type="button" class="icon-close" (click)="closeDetail()" aria-label="Fermer"><mat-icon>close</mat-icon></button>
        </header>

        <div class="fb-loading" *ngIf="detailLoading()"><span class="fb-spinner"></span>Chargement…</div>

        <div class="detail-body">
          <dl class="facts">
            <div><dt>Dimension</dt><dd>{{ domainLabel(d.domain) }}</dd></div>
            <div><dt>Tranches d'âge</dt><dd>{{ ageLabels(d.ageSegments) }}</dd></div>
            <div><dt>Type de réponse</dt><dd>{{ typeLabel(d.type) }}{{ d.type === 'likert' && d.reverseScale ? ' (inversée)' : '' }}</dd></div>
            <div><dt>Questionnaires répondus</dt><dd>{{ d.answerCount ?? '…' }}</dd></div>
            <div><dt>Code</dt><dd class="mono">{{ d.code }}</dd></div>
            <div><dt>Aide affichée</dt><dd>{{ d.helpText || '—' }}</dd></div>
          </dl>

          <section *ngIf="d.type === 'single-choice'">
            <h3>Réponses proposées et score</h3>
            <ul class="answers">
              <li *ngFor="let o of d.options">
                <span>{{ o.label }}</span>
                <span class="meter" aria-hidden="true"><span [style.width.%]="o.score ?? 0" [class]="tone(o.score)"></span></span>
                <strong>{{ o.score }} / 100</strong>
              </li>
            </ul>
          </section>
          <section *ngIf="d.type === 'likert'">
            <h3>Échelle</h3>
            <p class="muted">De 1 (pas du tout d'accord) à 5 (tout à fait d'accord). {{ d.reverseScale ? 'Échelle inversée : 5 correspond au score le plus bas.' : '5 correspond au score le plus haut.' }}</p>
          </section>
          <section *ngIf="d.type === 'text'">
            <h3>Réponse libre</h3>
            <p class="muted">Le texte est analysé par mots-clés (positifs et négatifs) pour calculer le score.</p>
          </section>
          <section *ngIf="d.branchingRules?.length || d.defaultNextCode">
            <h3>Enchaînement</h3>
            <ul class="rules">
              <li *ngFor="let r of d.branchingRules">{{ ruleLabel(r, d) }} → question {{ r.nextCode }}</li>
              <li *ngIf="d.defaultNextCode">Sinon → question {{ d.defaultNextCode }}</li>
            </ul>
          </section>
        </div>

        <footer class="detail-actions">
          <button type="button" class="fb-btn fb-btn--ghost danger-text" (click)="askDelete(d)"><mat-icon>delete</mat-icon>Supprimer</button>
          <button type="button" class="fb-btn" (click)="openEdit(d)"><mat-icon>edit</mat-icon>Modifier</button>
        </footer>
      </div>
    </div>

    <!-- Aperçu du questionnaire d'une tranche d'âge et d'une dimension -->
    <div class="fb-modal-backdrop" *ngIf="previewOpen()" (click)="previewOpen.set(false)">
      <div class="fb-modal detail-modal" role="dialog" aria-modal="true" aria-labelledby="sq-preview-title" (click)="$event.stopPropagation()">
        <header class="detail-head">
          <div class="detail-id">
            <span class="fb-eyebrow">Aperçu · {{ ageLabels([$any(filters().ageSegment)]) }}</span>
            <h2 id="sq-preview-title">Questionnaire « {{ domainLabel($any(filters().domain)) }} »</h2>
            <p>{{ previewQuestions().length }} question(s) active(s), dans l'ordre où elles sont posées.</p>
          </div>
          <button type="button" class="icon-close" (click)="previewOpen.set(false)" aria-label="Fermer"><mat-icon>close</mat-icon></button>
        </header>
        <div class="detail-body">
          <p class="fb-alert fb-alert--warning" *ngIf="!previewQuestions().length">
            <mat-icon>warning</mat-icon><span>Aucune question active : ce questionnaire ne peut pas être proposé aux familles.</span>
          </p>
          <ol class="preview">
            <li *ngFor="let q of previewQuestions()">
              <strong>{{ q.prompt }}</strong>
              <small class="muted" *ngIf="q.helpText">{{ q.helpText }}</small>
              <div class="choices" *ngIf="q.type === 'single-choice'">
                <span class="choice" *ngFor="let o of q.options">{{ o.label }} <em>{{ o.score }}</em></span>
              </div>
              <div class="choices" *ngIf="q.type === 'likert'">
                <span class="choice" *ngFor="let n of [1, 2, 3, 4, 5]">{{ n }}</span>
                <em class="muted" *ngIf="q.reverseScale">échelle inversée</em>
              </div>
              <div class="free" *ngIf="q.type === 'text'">Réponse libre…</div>
            </li>
          </ol>
        </div>
      </div>
    </div>

    <app-survey-question-form
      *ngIf="formOpen()"
      [question]="editing()"
      [defaults]="{ domain: filters().domain, ageSegment: filters().ageSegment }"
      (saved)="onSaved($event)"
      (cancelled)="closeForm()"
    ></app-survey-question-form>

    <!-- Confirmation de suppression -->
    <div class="fb-modal-backdrop" *ngIf="pendingDelete() as target" (click)="cancelDelete()">
      <div class="fb-modal confirm" role="alertdialog" aria-modal="true" aria-labelledby="sq-delete-title" (click)="$event.stopPropagation()">
        <span class="confirm-icon"><mat-icon>warning</mat-icon></span>
        <h2 id="sq-delete-title">Supprimer cette question ?</h2>
        <p>« {{ target.prompt }} »</p>
        <p class="muted">Elle ne sera plus posée aux familles. Les réponses déjà données restent dans les bilans et l'historique des scores.</p>
        <div class="fb-alert fb-alert--error" role="alert" *ngIf="deleteError()">
          <mat-icon>error_outline</mat-icon><span>{{ deleteError() }}</span>
        </div>
        <div class="confirm-actions">
          <button type="button" class="fb-btn fb-btn--ghost" [disabled]="deleting()" (click)="cancelDelete()">Annuler</button>
          <button type="button" class="fb-btn fb-btn--danger" [disabled]="deleting()" (click)="confirmDelete(target)">
            <span class="fb-spinner light" *ngIf="deleting()" aria-hidden="true"></span>
            {{ deleting() ? 'Suppression…' : 'Supprimer' }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .coverage-card { display: flex; flex-direction: column; gap: 12px; margin-bottom: 24px; padding: clamp(16px, 2.5vw, 24px); }
    .coverage-head h2 { margin: 0; font-size: 1.05rem; }
    .coverage-head p { margin: 2px 0 0; color: var(--fb-muted); font-size: 13px; }
    .coverage-wrap { box-shadow: none; border: 1px solid var(--fb-border); }
    table.coverage { min-width: 620px; }
    .coverage th { white-space: nowrap; }
    .coverage thead th mat-icon { width: 18px; height: 18px; font-size: 18px; margin-right: 6px; vertical-align: -4px; color: var(--fb-muted); }
    .coverage td { padding: 6px; }
    .cell { display: flex; align-items: baseline; justify-content: center; gap: 4px; width: 100%; padding: 10px; border: 1.5px solid transparent; border-radius: var(--fb-radius-sm); background: rgba(var(--fb-success-rgb), 0.08); color: var(--fb-text); cursor: pointer; font-variant-numeric: tabular-nums; }
    .cell strong { font-size: 1.15rem; }
    .cell small { color: var(--fb-muted); }
    .cell.empty { background: rgba(var(--fb-danger-rgb), 0.08); color: var(--fb-danger); }
    .cell:hover { border-color: var(--fb-border); }
    .cell.selected { border-color: var(--fb-primary); }

    .list-card { display: flex; flex-direction: column; gap: 16px; padding: clamp(16px, 2.5vw, 24px); }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .search { flex: 1 1 260px; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 14px; border: 1.5px solid var(--fb-border); border-radius: var(--fb-radius-sm); }
    .search:focus-within { border-color: var(--fb-primary); box-shadow: 0 0 0 4px rgba(var(--fb-primary-rgb), 0.12); }
    .search mat-icon { color: var(--fb-faint); }
    .search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font-size: 14.5px; color: var(--fb-text); }
    .toolbar .fb-select { flex: 0 1 210px; min-height: 44px; }
    .segmented { display: inline-flex; padding: 4px; border-radius: var(--fb-radius-pill); background: var(--fb-surface-alt); }
    .segmented button { padding: 7px 14px; border: none; border-radius: var(--fb-radius-pill); background: transparent; color: var(--fb-text-mid); font-weight: 600; font-size: 13px; cursor: pointer; }
    .segmented button.active { background: var(--fb-surface); color: var(--fb-text); box-shadow: var(--fb-elev-1); }
    .retry { margin-left: auto; }

    .fb-table-wrap { box-shadow: none; border: 1px solid var(--fb-border); transition: opacity 0.2s ease; }
    .fb-table-wrap.refreshing { opacity: 0.6; }
    table { min-width: 860px; }
    tr.inactive .prompt strong, tr.inactive .domain { color: var(--fb-muted); }
    .prompt { max-width: 380px; }
    .prompt strong { display: block; font-size: 14.5px; font-weight: 600; line-height: 1.4; }
    .prompt small { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
    .order { color: var(--fb-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
    .domain { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .domain mat-icon { width: 18px; height: 18px; font-size: 18px; color: var(--fb-muted); }
    .ages { font-size: 13.5px; }
    .muted { display: block; color: var(--fb-muted); font-size: 12.5px; }
    .toggle { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 13.5px; white-space: nowrap; }
    .toggle input { width: 18px; height: 18px; accent-color: var(--fb-primary); }
    .actions-col { width: 100px; text-align: right; white-space: nowrap; }
    .row-btn { display: inline-grid; place-items: center; width: 34px; height: 34px; border: none; border-radius: 50%; background: transparent; color: var(--fb-text-mid); cursor: pointer; }
    .row-btn:hover { background: var(--fb-surface-alt); color: var(--fb-text); }
    .row-btn.danger:hover { background: rgba(var(--fb-danger-rgb), 0.08); color: var(--fb-danger); }
    .row-btn mat-icon { width: 20px; height: 20px; font-size: 20px; }
    tbody tr { cursor: pointer; }
    .actions-col { width: 132px; }
    .count { margin: 0; color: var(--fb-muted); font-size: 13px; }

    /* Consultation et aperçu */
    .detail-modal { width: min(680px, 100%); padding: 0; }
    .detail-head { display: flex; align-items: flex-start; gap: 16px; padding: 24px 26px 18px; border-bottom: 1px solid var(--fb-border); }
    .detail-id { flex: 1; min-width: 0; }
    .detail-id h2 { margin: 6px 0 8px; font-size: 1.3rem; line-height: 1.35; text-wrap: balance; }
    .detail-id p { margin: 0; color: var(--fb-text-mid); font-size: 14px; }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; }
    .icon-close { display: grid; place-items: center; flex-shrink: 0; width: 38px; height: 38px; border: none; border-radius: 50%; background: var(--fb-surface-alt); color: var(--fb-text-mid); cursor: pointer; }
    .detail-body { display: flex; flex-direction: column; gap: 18px; padding: 20px 26px 24px; }
    .detail-body h3 { margin: 0 0 8px; font-size: 14px; font-weight: 700; }
    .facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; margin: 0; }
    .facts dt { font-size: 12px; color: var(--fb-muted); }
    .facts dd { margin: 2px 0 0; font-weight: 600; font-size: 14px; overflow-wrap: anywhere; }
    .mono { font-family: ui-monospace, Consolas, monospace; font-weight: 500; }
    .answers, .rules { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 14px; }
    .answers li { display: grid; grid-template-columns: minmax(0, 1fr) 90px 70px; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 10px; background: var(--fb-surface-alt); }
    .answers strong { text-align: right; font-variant-numeric: tabular-nums; }
    .meter { height: 8px; border-radius: 4px; background: var(--fb-surface); overflow: hidden; }
    .meter span { display: block; height: 100%; border-radius: 4px; }
    .meter .good { background: var(--fb-success); }
    .meter .mid { background: var(--fb-warning); }
    .meter .bad { background: var(--fb-danger); }
    .rules li { padding: 6px 12px; border-left: 3px solid var(--fb-border); color: var(--fb-text-mid); }
    .detail-actions { display: flex; justify-content: space-between; gap: 10px; padding: 16px 26px 22px; border-top: 1px solid var(--fb-border); }
    .danger-text { color: var(--fb-danger); }
    .preview { display: grid; gap: 12px; margin: 0; padding-left: 1.4em; }
    .preview li { padding: 12px 14px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-sm); }
    .preview li::marker { color: var(--fb-muted); font-weight: 700; }
    .preview strong { display: block; font-size: 14.5px; line-height: 1.4; }
    .choices { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
    .choice { padding: 5px 12px; border: 1.5px solid var(--fb-border); border-radius: var(--fb-radius-pill); font-size: 13px; }
    .choice em { margin-left: 4px; color: var(--fb-muted); font-style: normal; font-size: 12px; font-variant-numeric: tabular-nums; }
    .free { margin-top: 10px; padding: 10px 12px; border: 1.5px dashed var(--fb-border); border-radius: var(--fb-radius-sm); color: var(--fb-faint); font-size: 13px; }

    .confirm { display: flex; flex-direction: column; gap: 12px; width: min(500px, 100%); text-align: center; }
    .confirm-icon { display: grid; place-items: center; width: 56px; height: 56px; margin: 0 auto; border-radius: 18px; background: rgba(var(--fb-danger-rgb), 0.08); color: var(--fb-danger); }
    .confirm h2 { margin: 0; font-size: 1.3rem; }
    .confirm p { margin: 0; color: var(--fb-text-mid); }
    .confirm .fb-alert { text-align: left; }
    .confirm-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    .fb-spinner.light { width: 18px; height: 18px; border-color: rgba(255, 255, 255, 0.35); border-top-color: #fff; }

    @media (max-width: 600px) {
      .toolbar .fb-select, .toolbar .fb-btn { flex: 1 1 100%; }
      .facts { grid-template-columns: minmax(0, 1fr); }
      .answers li { grid-template-columns: minmax(0, 1fr) 70px; }
      .answers .meter { display: none; }
      .detail-actions { flex-direction: column-reverse; }
      .detail-actions .fb-btn { width: 100%; }
      .confirm-actions { flex-direction: column-reverse; }
      .confirm-actions .fb-btn { width: 100%; }
    }
  `],
})
export class SurveyQuestionsAdminPage implements OnInit {
  private readonly api = inject(SurveyAdminService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly domains = DOMAIN_OPTIONS;
  readonly segments = AGE_SEGMENT_OPTIONS;
  readonly statuses = [
    { value: 'all' as const, label: 'Toutes' },
    { value: 'active' as const, label: 'Actives' },
    { value: 'inactive' as const, label: 'Inactives' },
  ];

  readonly questions = signal<AdminSurveyQuestion[]>([]);
  readonly coverage = signal<SurveyCoverageRow[]>([]);
  readonly filters = signal<Required<SurveyQuestionFilters>>({ search: '', status: 'all', ageSegment: '', domain: '' });
  readonly loading = signal(false);
  readonly error = signal('');
  readonly hasActiveFilters = computed(() => {
    const f = this.filters();
    return !!f.search.trim() || f.status !== 'all' || !!f.ageSegment || !!f.domain;
  });

  readonly detail = signal<AdminSurveyQuestion | null>(null);
  readonly detailLoading = signal(false);
  readonly previewOpen = signal(false);
  /** Questions actives de la case sélectionnée (tranche d'âge × dimension), dans l'ordre de passage. */
  readonly previewQuestions = computed(() =>
    this.questions()
      .filter((q) => q.active)
      .sort((a, b) => a.order - b.order)
  );
  readonly formOpen = signal(false);
  readonly editing = signal<AdminSurveyQuestion | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly pendingDelete = signal<AdminSurveyQuestion | null>(null);
  readonly deleting = signal(false);
  readonly deleteError = signal('');

  readonly search$ = new Subject<string>();
  private requestId = 0;

  ngOnInit(): void {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => this.setFilter('search', search));
    this.load();
  }

  load(): void {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set('');
    this.api.list(this.filters()).subscribe({
      next: (r) => {
        if (id !== this.requestId) return; // réponse d'une recherche obsolète
        this.loading.set(false);
        this.questions.set(r.questions);
        this.coverage.set(r.coverage);
      },
      error: (e) => {
        if (id !== this.requestId) return;
        this.loading.set(false);
        this.error.set(SpecialistAdminService.describeError(e, 'Impossible de charger les questions.').message);
      },
    });
  }

  setFilter<K extends keyof SurveyQuestionFilters>(key: K, value: SurveyQuestionFilters[K]): void {
    this.filters.update((f) => ({ ...f, [key]: value ?? '' }));
    this.load();
  }

  selectCell(ageSegment: AgeSegmentKey, domain: SurveyDomain): void {
    const f = this.filters();
    const same = f.ageSegment === ageSegment && f.domain === domain;
    this.filters.update((current) => ({ ...current, ageSegment: same ? '' : ageSegment, domain: same ? '' : domain }));
    this.load();
  }

  resetFilters(): void {
    this.filters.set({ search: '', status: 'all', ageSegment: '', domain: '' });
    this.load();
  }

  openDetail(question: AdminSurveyQuestion): void {
    this.detail.set(question);
    this.detailLoading.set(true);
    this.api.get(question._id).subscribe({
      next: (r) => {
        this.detailLoading.set(false);
        if (this.detail()?._id === question._id) this.detail.set(r.question);
      },
      error: (e) => {
        this.detailLoading.set(false);
        this.detail.set(null);
        this.notify(SpecialistAdminService.describeError(e, 'Impossible de charger cette question.').message, true);
        if ((e as { status?: number })?.status === 404) this.load();
      },
    });
  }

  closeDetail(): void {
    this.detail.set(null);
  }

  openPreview(): void {
    // L'aperçu montre l'état réel : on lève le filtre de statut pour inclure toutes les questions actives.
    if (this.filters().status !== 'all' || this.filters().search) {
      this.filters.update((f) => ({ ...f, status: 'all', search: '' }));
      this.load();
    }
    this.previewOpen.set(true);
  }

  openCreate(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  openEdit(question: AdminSurveyQuestion): void {
    this.detail.set(null);
    this.editing.set(question);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
  }

  onSaved(event: { question: AdminSurveyQuestion; message: string }): void {
    this.closeForm();
    this.notify(event.message);
    this.load();
  }

  toggleStatus(question: AdminSurveyQuestion): void {
    this.busyId.set(question._id);
    this.api.setStatus(question._id, !question.active).subscribe({
      next: (r) => {
        this.busyId.set(null);
        this.notify(r.message || 'Statut mis à jour.');
        this.load();
      },
      error: (e) => {
        this.busyId.set(null);
        this.notify(SpecialistAdminService.describeError(e, 'Le changement de statut a échoué.').message, true);
        this.load(); // remet la case à cocher dans l'état réel
      },
    });
  }

  askDelete(question: AdminSurveyQuestion): void {
    this.detail.set(null);
    this.deleteError.set('');
    this.pendingDelete.set(question);
  }

  cancelDelete(): void {
    if (!this.deleting()) this.pendingDelete.set(null);
  }

  confirmDelete(question: AdminSurveyQuestion): void {
    this.deleting.set(true);
    this.deleteError.set('');
    this.api.remove(question._id).subscribe({
      next: (r) => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.notify(r.message || 'Question supprimée.');
        this.load();
      },
      error: (e) => {
        this.deleting.set(false);
        this.deleteError.set(SpecialistAdminService.describeError(e, 'La suppression a échoué.').message);
      },
    });
  }

  tone(score: number | null | undefined): string {
    if (score === null || score === undefined) return '';
    return score >= 70 ? 'good' : score >= 40 ? 'mid' : 'bad';
  }

  /** Condition d'une règle d'enchaînement, en clair. */
  ruleLabel(rule: SurveyBranchRule, question: AdminSurveyQuestion): string {
    if (rule.values?.length) {
      const labels = rule.values.map((v) => question.options.find((o) => o.value === v)?.label || v);
      return `Si la réponse est « ${labels.join(' » ou « ')} »`;
    }
    if (rule.minValue !== undefined && rule.maxValue !== undefined) return `Si la réponse est entre ${rule.minValue} et ${rule.maxValue}`;
    if (rule.maxValue !== undefined) return `Si la réponse est ${rule.maxValue} ou moins`;
    if (rule.minValue !== undefined) return `Si la réponse est ${rule.minValue} ou plus`;
    return 'Toujours';
  }

  domainLabel(domain: SurveyDomain): string {
    return DOMAIN_OPTIONS.find((d) => d.value === domain)?.label || domain;
  }

  domainIcon(domain: SurveyDomain): string {
    return DOMAIN_OPTIONS.find((d) => d.value === domain)?.icon || 'help';
  }

  ageLabels(keys: AgeSegmentKey[]): string {
    return AGE_SEGMENT_OPTIONS.filter((s) => keys.includes(s.value)).map((s) => s.label).join(', ');
  }

  typeLabel(type: string): string {
    return QUESTION_TYPE_OPTIONS.find((t) => t.value === type)?.label || type;
  }

  trackById(_index: number, question: AdminSurveyQuestion): string {
    return question._id;
  }

  private notify(message: string, isError = false): void {
    this.snackBar.open(message, 'Fermer', { duration: isError ? 6000 : 4000 });
  }
}
