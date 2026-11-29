import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SurveyAdminService } from '../services/survey-admin.service';
import { SpecialistAdminService } from '../services/specialist-admin.service';
import {
  AGE_SEGMENT_OPTIONS,
  AdminSurveyQuestion,
  AgeSegmentKey,
  DOMAIN_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  SurveyDomain,
  SurveyQuestionPayload,
  SurveyQuestionType,
} from '../models/survey-admin.models';

const MAX_OPTIONS = 6;

/**
 * Formulaire d'ajout / de modification d'une question du questionnaire (fenêtre modale).
 * Une question d'origine n'est pas modifiable : seul son statut l'est, depuis la liste.
 */
@Component({
  selector: 'app-survey-question-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatIconModule],
  template: `
    <div class="fb-modal-backdrop" (click)="close()">
      <div class="fb-modal form-modal" role="dialog" aria-modal="true" aria-labelledby="sq-form-title" (click)="$event.stopPropagation()">
        <header class="modal-head">
          <div>
            <span class="fb-eyebrow">{{ question ? 'Modification' : 'Nouvelle question' }}</span>
            <h2 id="sq-form-title">{{ question ? 'Modifier la question' : 'Ajouter une question' }}</h2>
          </div>
          <button type="button" class="icon-close" (click)="close()" aria-label="Fermer"><mat-icon>close</mat-icon></button>
        </header>

        <p class="fb-alert fb-alert--warning seed-note" *ngIf="isUntouchedSeed">
          <mat-icon>info</mat-icon>
          <span>Question d'origine : une fois modifiée, elle ne sera plus mise à jour automatiquement depuis le jeu de questions initial. Ses règles d'enchaînement sont conservées.</span>
        </p>

        <div class="fb-alert fb-alert--error" role="alert" *ngIf="formError()">
          <mat-icon>error_outline</mat-icon><span>{{ formError() }}</span>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <fieldset>
            <legend>Dimension et public</legend>
            <div class="fb-field">
              <span class="fb-label" id="sq-domain-label">Dimension évaluée *</span>
              <div class="chips" role="radiogroup" aria-labelledby="sq-domain-label">
                <label class="chip" *ngFor="let d of domains" [class.selected]="form.value.domain === d.value">
                  <input type="radio" formControlName="domain" [value]="d.value" />
                  <mat-icon>{{ d.icon }}</mat-icon>{{ d.label }}
                </label>
              </div>
              <span class="fb-error-text" *ngIf="showError('domain')">{{ serverErrors()['domain'] || 'Choisissez une dimension.' }}</span>
            </div>

            <div class="fb-field">
              <span class="fb-label" id="sq-age-label">Tranches d'âge concernées *</span>
              <div class="chips" role="group" aria-labelledby="sq-age-label">
                <label class="chip" *ngFor="let s of segments" [class.selected]="hasSegment(s.value)">
                  <input type="checkbox" [checked]="hasSegment(s.value)" (change)="toggleSegment(s.value)" />
                  {{ s.label }}
                </label>
              </div>
              <span class="fb-error-text" *ngIf="segmentsInvalid()">{{ serverErrors()['ageSegments'] || "Choisissez au moins une tranche d'âge." }}</span>
            </div>
          </fieldset>

          <fieldset>
            <legend>Question</legend>
            <div class="fb-field">
              <span class="fb-label" id="sq-type-label">Type de réponse *</span>
              <div class="types" role="radiogroup" aria-labelledby="sq-type-label">
                <label class="type-card" *ngFor="let t of types" [class.selected]="form.value.type === t.value">
                  <input type="radio" formControlName="type" [value]="t.value" />
                  <strong>{{ t.label }}</strong>
                  <small>{{ t.hint }}</small>
                </label>
              </div>
            </div>

            <div class="fb-field">
              <label class="fb-label" for="sq-prompt">Intitulé de la question *</label>
              <textarea id="sq-prompt" class="fb-textarea" rows="2" maxlength="300" formControlName="prompt"
                [placeholder]="form.value.type === 'likert' ? 'Ex. : Je passe trop de temps sur mon téléphone le soir' : 'Ex. : Combien d’heures passes-tu sur les écrans un jour d’école ?'"
                [class.invalid]="showError('prompt')"></textarea>
              <span class="fb-error-text" *ngIf="showError('prompt')">{{ serverErrors()['prompt'] || "L'intitulé doit contenir entre 5 et 300 caractères." }}</span>
            </div>

            <div class="grid-2">
              <div class="fb-field">
                <label class="fb-label" for="sq-help">Aide affichée sous la question</label>
                <input id="sq-help" class="fb-input" maxlength="300" formControlName="helpText" placeholder="Facultatif" />
              </div>
              <div class="fb-field">
                <label class="fb-label" for="sq-order">Ordre d'affichage</label>
                <input id="sq-order" class="fb-input" type="number" min="1" max="999" formControlName="order" placeholder="À la fin" [class.invalid]="showError('order')" />
                <span class="fb-hint" *ngIf="!showError('order')">Vide : la question est posée après les questions existantes.</span>
                <span class="fb-error-text" *ngIf="showError('order')">{{ serverErrors()['order'] || 'Entier entre 1 et 999.' }}</span>
              </div>
            </div>
          </fieldset>

          <!-- Réponses notées (choix unique) -->
          <fieldset *ngIf="form.value.type === 'single-choice'">
            <legend>Réponses proposées et score</legend>
            <p class="fb-hint">Le score va de 0 (situation très préoccupante) à 100 (situation très favorable). Il alimente les sous-scores et le niveau de risque.</p>
            <div class="options" formArrayName="options">
              <div class="option" *ngFor="let option of options.controls; let i = index" [formGroupName]="i">
                <input class="fb-input" formControlName="label" maxlength="80" [attr.aria-label]="'Libellé de la réponse ' + (i + 1)" placeholder="Libellé de la réponse" />
                <div class="score">
                  <input class="fb-input" type="number" min="0" max="100" formControlName="score" [attr.aria-label]="'Score de la réponse ' + (i + 1)" />
                  <span aria-hidden="true">/ 100</span>
                </div>
                <span class="meter" aria-hidden="true"><span [style.width.%]="option.value.score ?? 0" [class]="tone(option.value.score)"></span></span>
                <button type="button" class="icon-close" (click)="removeOption(i)" [disabled]="options.length <= 2" [attr.aria-label]="'Supprimer la réponse ' + (i + 1)"><mat-icon>delete</mat-icon></button>
              </div>
            </div>
            <span class="fb-error-text" *ngIf="optionsInvalid()">{{ serverErrors()['options'] || 'Chaque réponse doit avoir un libellé et un score entier entre 0 et 100.' }}</span>
            <button type="button" class="fb-btn fb-btn--soft fb-btn--sm" (click)="addOption()" [disabled]="options.length >= maxOptions">
              <mat-icon>add</mat-icon>Ajouter une réponse
            </button>
          </fieldset>

          <fieldset *ngIf="form.value.type === 'likert'">
            <legend>Sens de l'échelle</legend>
            <label class="switch">
              <input type="checkbox" formControlName="reverseScale" />
              <span>
                <strong>Échelle inversée</strong>
                <small>À cocher quand « 5 – tout à fait d'accord » décrit une situation préoccupante (ex. « Je me sens seul »). Le score est alors calculé à l'envers.</small>
              </span>
            </label>
          </fieldset>

          <fieldset>
            <legend>Publication</legend>
            <label class="switch">
              <input type="checkbox" formControlName="active" />
              <span>
                <strong>Question active</strong>
                <small>Une question inactive n'est plus posée aux familles ; les réponses déjà données restent dans les bilans.</small>
              </span>
            </label>
          </fieldset>

          <footer class="modal-actions">
            <button type="button" class="fb-btn fb-btn--ghost" (click)="close()" [disabled]="saving()">Annuler</button>
            <button type="submit" class="fb-btn" [disabled]="saving()">
              <span class="fb-spinner light" *ngIf="saving()" aria-hidden="true"></span>
              {{ saving() ? 'Enregistrement…' : (question ? 'Enregistrer les modifications' : 'Ajouter la question') }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .form-modal { width: min(760px, 100%); padding: 0; }
    .modal-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 22px 26px 16px; background: var(--fb-surface); border-bottom: 1px solid var(--fb-border); }
    .modal-head h2 { margin: 6px 0 0; font-size: 1.45rem; }
    .icon-close { display: grid; place-items: center; flex-shrink: 0; width: 38px; height: 38px; border: none; border-radius: 50%; background: var(--fb-surface-alt); color: var(--fb-text-mid); cursor: pointer; }
    .icon-close:hover:not(:disabled) { color: var(--fb-text); }
    .icon-close:disabled { opacity: 0.4; cursor: default; }
    .fb-alert { margin: 16px 26px 0; }
    .seed-note { font-size: 13.5px; }
    form { padding: 8px 26px 0; }
    fieldset { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 16px 0; border: none; border-bottom: 1px solid var(--fb-border); min-width: 0; }
    legend { padding: 0; margin-bottom: 12px; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--fb-muted); }
    fieldset > .fb-hint { margin: -4px 0 0; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 16px; }
    .fb-input.invalid, .fb-textarea.invalid { border-color: var(--fb-danger); }

    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 1.5px solid var(--fb-border); border-radius: var(--fb-radius-pill); font-weight: 600; font-size: 13.5px; color: var(--fb-text-mid); cursor: pointer; }
    .chip input { position: absolute; opacity: 0; pointer-events: none; }
    .chip mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .chip.selected { border-color: var(--fb-primary); background: rgba(var(--fb-primary-rgb), 0.08); color: var(--fb-text); }
    .chip:focus-within { box-shadow: 0 0 0 4px rgba(var(--fb-primary-rgb), 0.18); }

    .types { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .type-card { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1.5px solid var(--fb-border); border-radius: var(--fb-radius-sm); cursor: pointer; }
    .type-card input { position: absolute; opacity: 0; pointer-events: none; }
    .type-card strong { font-size: 14px; }
    .type-card small { color: var(--fb-muted); font-size: 12.5px; line-height: 1.4; }
    .type-card.selected { border-color: var(--fb-primary); background: rgba(var(--fb-primary-rgb), 0.06); }
    .type-card:focus-within { box-shadow: 0 0 0 4px rgba(var(--fb-primary-rgb), 0.18); }

    .options { display: flex; flex-direction: column; gap: 8px; }
    .option { display: grid; grid-template-columns: minmax(0, 1fr) 118px 90px auto; gap: 8px; align-items: center; }
    .option .fb-input { min-height: 40px; padding: 6px 10px; }
    .score { display: flex; align-items: center; gap: 6px; color: var(--fb-muted); font-size: 12.5px; }
    .score .fb-input { width: 70px; font-variant-numeric: tabular-nums; }
    .meter { height: 8px; border-radius: 4px; background: var(--fb-surface-alt); overflow: hidden; }
    .meter span { display: block; height: 100%; border-radius: 4px; }
    .meter .good { background: var(--fb-success); }
    .meter .mid { background: var(--fb-warning); }
    .meter .bad { background: var(--fb-danger); }

    .switch { display: flex; align-items: flex-start; gap: 12px; cursor: pointer; }
    .switch input { width: 20px; height: 20px; margin-top: 2px; accent-color: var(--fb-primary); }
    .switch strong { display: block; font-size: 14.5px; }
    .switch small { color: var(--fb-muted); font-size: 13px; }
    .modal-actions { position: sticky; bottom: 0; display: flex; justify-content: flex-end; gap: 10px; margin: 0 -26px; padding: 16px 26px 22px; background: var(--fb-surface); }
    .fb-spinner.light { width: 18px; height: 18px; border-color: rgba(255, 255, 255, 0.35); border-top-color: #fff; }

    @media (max-width: 640px) {
      .grid-2, .types { grid-template-columns: minmax(0, 1fr); }
      .option { grid-template-columns: minmax(0, 1fr) auto; }
      .meter { display: none; }
      .modal-actions { flex-direction: column-reverse; }
      .modal-actions .fb-btn { width: 100%; }
    }
  `],
})
export class SurveyQuestionFormComponent implements OnInit {
  /** Question à modifier ; null pour une création. */
  @Input() question: AdminSurveyQuestion | null = null;
  /** Valeurs proposées à la création (filtres actifs de la liste). */
  @Input() defaults: { domain?: SurveyDomain | ''; ageSegment?: AgeSegmentKey | '' } = {};
  @Output() readonly saved = new EventEmitter<{ question: AdminSurveyQuestion; message: string }>();
  @Output() readonly cancelled = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(SurveyAdminService);

  readonly domains = DOMAIN_OPTIONS;
  readonly segments = AGE_SEGMENT_OPTIONS;
  readonly types = QUESTION_TYPE_OPTIONS;
  readonly maxOptions = MAX_OPTIONS;

  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly formError = signal('');
  readonly serverErrors = signal<Record<string, string>>({});

  readonly form = this.fb.group({
    domain: this.fb.control<SurveyDomain | ''>('', Validators.required),
    ageSegments: this.fb.control<AgeSegmentKey[]>([]),
    type: this.fb.control<SurveyQuestionType>('single-choice', { nonNullable: true }),
    prompt: this.fb.control('', [Validators.required, Validators.minLength(5), Validators.maxLength(300)]),
    helpText: this.fb.control(''),
    order: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(999)]),
    options: this.fb.array([] as ReturnType<SurveyQuestionFormComponent['optionGroup']>[]),
    reverseScale: this.fb.control(false, { nonNullable: true }),
    active: this.fb.control(true, { nonNullable: true }),
  });

  /** Question d'origine jamais modifiée : affiche l'avertissement de désynchronisation. */
  get isUntouchedSeed(): boolean {
    return this.question?.source === 'seed' && !this.question.customized;
  }

  get options(): FormArray {
    return this.form.controls.options as FormArray;
  }

  ngOnInit(): void {
    const q = this.question;
    if (q) {
      this.form.patchValue({
        domain: q.domain,
        ageSegments: [...q.ageSegments],
        type: q.type,
        prompt: q.prompt,
        helpText: q.helpText || '',
        order: q.order,
        reverseScale: !!q.reverseScale,
        active: q.active,
      });
      (q.options || []).forEach((o) => this.options.push(this.optionGroup(o.label, o.score ?? null, o.value)));
    } else {
      this.form.patchValue({
        domain: this.defaults.domain || '',
        ageSegments: this.defaults.ageSegment ? [this.defaults.ageSegment] : [],
      });
    }
    // Deux réponses vides par défaut pour une question à choix unique.
    while (this.options.length < 2) this.options.push(this.optionGroup('', null));
  }

  private optionGroup(label: string, score: number | null, value?: string) {
    return this.fb.group({
      label: this.fb.control(label, [Validators.required, Validators.maxLength(80)]),
      score: this.fb.control<number | null>(score, [Validators.required, Validators.min(0), Validators.max(100), Validators.pattern(/^\d+$/)]),
      value: this.fb.control(value || ''),
    });
  }

  addOption(): void {
    if (this.options.length < MAX_OPTIONS) this.options.push(this.optionGroup('', null));
  }

  removeOption(index: number): void {
    if (this.options.length > 2) this.options.removeAt(index);
  }

  hasSegment(key: AgeSegmentKey): boolean {
    return (this.form.value.ageSegments || []).includes(key);
  }

  toggleSegment(key: AgeSegmentKey): void {
    const current = this.form.value.ageSegments || [];
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    // Ordre stable (du plus jeune au plus âgé).
    this.form.controls.ageSegments.setValue(AGE_SEGMENT_OPTIONS.map((s) => s.value).filter((k) => next.includes(k)));
  }

  tone(score: number | null | undefined): string {
    if (score === null || score === undefined) return '';
    return score >= 70 ? 'good' : score >= 40 ? 'mid' : 'bad';
  }

  showError(name: 'domain' | 'prompt' | 'order'): boolean {
    const control = this.form.controls[name];
    return !!this.serverErrors()[name] || (control.invalid && (control.touched || this.submitted()));
  }

  segmentsInvalid(): boolean {
    return !!this.serverErrors()['ageSegments'] || (this.submitted() && !(this.form.value.ageSegments || []).length);
  }

  optionsInvalid(): boolean {
    return (
      this.form.value.type === 'single-choice' &&
      (!!this.serverErrors()['options'] || (this.submitted() && this.options.invalid))
    );
  }

  close(): void {
    if (!this.saving()) this.cancelled.emit();
  }

  submit(): void {
    this.submitted.set(true);
    this.serverErrors.set({});
    this.formError.set('');

    const v = this.form.getRawValue();
    const isChoice = v.type === 'single-choice';
    const invalid =
      this.form.controls.domain.invalid ||
      this.form.controls.prompt.invalid ||
      this.form.controls.order.invalid ||
      !v.ageSegments?.length ||
      (isChoice && this.options.invalid);

    if (invalid) {
      this.formError.set('Vérifiez les champs signalés.');
      return;
    }

    const payload: SurveyQuestionPayload = {
      domain: v.domain as SurveyDomain,
      ageSegments: v.ageSegments || [],
      type: v.type,
      prompt: (v.prompt || '').trim(),
      helpText: (v.helpText || '').trim(),
      order: v.order ?? null,
      reverseScale: v.type === 'likert' && v.reverseScale,
      active: v.active,
      options: isChoice
        ? this.options.getRawValue().map((o: { label: string; score: number | string; value: string }) => ({
            label: o.label.trim(),
            score: Number(o.score),
            ...(o.value ? { value: o.value } : {}),
          }))
        : [],
    };

    this.saving.set(true);
    const request$ = this.question ? this.api.update(this.question._id, payload) : this.api.create(payload);
    request$.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.saved.emit({ question: r.question, message: r.message || 'Question enregistrée.' });
      },
      error: (e) => {
        this.saving.set(false);
        const described = SpecialistAdminService.describeError(e, "L'enregistrement a échoué.");
        this.formError.set(described.message);
        this.serverErrors.set(described.fields);
      },
    });
  }
}
