import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EducationService } from '../../../core/services/education.service';
import { LearningCourse, LearningLevel, LearningSummary, QuizResult } from '../models/education.models';
import { LEVEL_LABELS } from './education-labels';

/** Parcours e-learning par niveau : cours, quiz notés et suivi de la progression. */
@Component({
  selector: 'app-learning-paths',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule],
  styleUrls: ['../education-shared.css'],
  styles: [
    `
      .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .stat { padding: 14px 16px; border-radius: var(--fb-radius-sm); background: var(--fb-surface-alt); }
      .stat strong { display: block; font-size: 22px; }
      .levels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .level { display: grid; gap: 8px; align-content: start; padding: 16px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); background: var(--fb-surface); text-align: left; font: inherit; cursor: pointer; transition: border-color 0.2s, box-shadow 0.2s; }
      .level:hover { border-color: var(--fb-primary); }
      .level.active { border-color: var(--fb-primary); background: var(--fb-primary-tint); box-shadow: var(--fb-elev-1); }
      .level strong { font-size: 15.5px; }
      .courses { display: grid; gap: 10px; }
      .course { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); }
      .course > mat-icon { flex-shrink: 0; color: var(--fb-muted); }
      .course--done { border-color: rgba(var(--fb-success-rgb), 0.4); }
      .course--done > mat-icon { color: var(--fb-success); }
      .course-body { flex: 1; display: grid; gap: 3px; min-width: 0; }
      .lesson p { margin: 0 0 10px; }
      .points { margin: 0; padding-left: 20px; color: var(--fb-text-mid); font-size: 14px; line-height: 1.6; }
      .question { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); }
      .question p { margin: 0; font-weight: 600; font-size: 14.5px; }
      .question label { display: flex; gap: 10px; align-items: flex-start; padding: 9px 12px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-sm); cursor: pointer; font-size: 14px; }
      .question label.selected { border-color: var(--fb-primary); background: var(--fb-primary-tint); }
      .question label.right { border-color: var(--fb-success); background: rgba(var(--fb-success-rgb), 0.08); }
      .question label.wrong { border-color: var(--fb-danger); background: rgba(var(--fb-danger-rgb), 0.06); }
      .question input { margin-top: 3px; }
      .explain { font-size: 13px; color: var(--fb-text-mid); }
      .score { display: flex; align-items: center; gap: 16px; padding: 16px; border-radius: var(--fb-radius-md); }
      .score--ok { background: rgba(var(--fb-success-rgb), 0.1); color: var(--fb-success-ink); }
      .score--ko { background: var(--fb-accent-soft); color: var(--fb-warning-ink); }
      .score strong { font-size: 28px; }
      @media (max-width: 760px) { .stats, .levels { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
  template: `
    <section class="card">
      <h2>Parcours e-learning par niveau</h2>

      <ol class="how">
        <li><span><strong>Choisissez le niveau</strong> adapté à l'âge (le niveau conseillé est indiqué).</span></li>
        <li><span><strong>Suivez les cours</strong> puis répondez au <strong>quiz</strong> de chaque cours.</span></li>
        <li><span>Avec au moins <strong>{{ passPercent() }} %</strong> de bonnes réponses, le cours est terminé et votre progression est enregistrée.</span></li>
      </ol>

      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>
      <div class="fb-loading" *ngIf="loading()"><span class="fb-spinner"></span>Chargement des parcours…</div>

      <ng-container *ngIf="!loading() && summary() as s">
        <div class="stats">
          <div class="stat"><strong>{{ s.progressPercent }} %</strong><span class="muted">d'avancement global</span></div>
          <div class="stat"><strong>{{ s.completedCourses }} / {{ s.totalCourses }}</strong><span class="muted">cours terminés</span></div>
          <div class="stat"><strong>{{ s.successRate === null ? '—' : s.successRate + ' %' }}</strong><span class="muted">de réussite aux quiz</span></div>
        </div>

        <div class="levels" role="tablist" aria-label="Niveaux">
          <button type="button" role="tab" class="level" *ngFor="let level of levels()" [class.active]="level.id === selectedId()" [attr.aria-selected]="level.id === selectedId()" (click)="selectedId.set(level.id)">
            <div class="row">
              <strong>{{ level.title }}</strong>
            </div>
            <div class="row">
              <span class="chip chip--neutral">{{ level.ageLabel }}</span>
              <span class="chip chip--neutral">{{ levelLabels[level.difficulty] }}</span>
              <span class="chip chip--success" *ngIf="level.recommendedFor.length"><mat-icon>thumb_up</mat-icon>Conseillé{{ level.recommendedFor.length ? ' : ' + level.recommendedFor.join(', ') : '' }}</span>
            </div>
            <div class="row">
              <div class="progress spacer" [class.progress--done]="level.progressPercent === 100"><span [style.width.%]="level.progressPercent"></span></div>
              <small><strong>{{ level.progressPercent }} %</strong></small>
            </div>
          </button>
        </div>
      </ng-container>

      <ng-container *ngIf="!loading() && selected() as level">
        <div>
          <h3>{{ level.title }} · {{ level.ageLabel }}</h3>
          <p class="text">{{ level.description }}</p>
          <p class="muted">
            {{ level.completedCourses }} / {{ level.totalCourses }} cours terminés
            <ng-container *ngIf="level.successRate !== null"> · taux de réussite {{ level.successRate }} %</ng-container>
          </p>
        </div>

        <div class="courses">
          <article class="course" *ngFor="let course of level.courses; let i = index" [class.course--done]="course.completed">
            <mat-icon>{{ course.completed ? 'check_circle' : (course.result ? 'replay_circle_filled' : 'play_circle') }}</mat-icon>
            <div class="course-body">
              <strong>Cours {{ i + 1 }} — {{ course.title }}</strong>
              <span class="muted">
                {{ course.durationMinutes }} min · quiz de {{ course.quiz.length }} questions
                <ng-container *ngIf="course.result"> · meilleur score {{ course.result.bestScore }}/{{ course.result.total }} ({{ course.result.bestPercent }} %), {{ course.result.attempts }} tentative(s)</ng-container>
              </span>
            </div>
            <button mat-flat-button color="primary" type="button" (click)="openCourse(level, course)">
              {{ course.completed ? 'Revoir' : (course.result ? 'Réessayer' : 'Commencer') }}
            </button>
          </article>
        </div>
      </ng-container>
    </section>

    <!-- Cours et quiz -->
    <div class="fb-modal-backdrop" *ngIf="openCourseRef() as o" (click)="close()">
      <div class="fb-modal modal-wide lesson" role="dialog" aria-modal="true" aria-labelledby="course-title" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <div style="flex: 1">
            <p class="muted">{{ o.level.title }} · {{ o.course.durationMinutes }} min</p>
            <h3 id="course-title">{{ o.course.title }}</h3>
          </div>
          <button mat-icon-button type="button" aria-label="Fermer" (click)="close()"><mat-icon>close</mat-icon></button>
        </div>

        <ng-container *ngIf="step() === 'lesson'">
          <p class="text"><strong>{{ o.course.summary }}</strong></p>
          <div class="text"><p *ngFor="let paragraph of o.course.content">{{ paragraph }}</p></div>
          <div>
            <h3>À retenir</h3>
            <ul class="points"><li *ngFor="let point of o.course.keyPoints">{{ point }}</li></ul>
          </div>
          <div class="modal-actions">
            <button mat-stroked-button type="button" (click)="close()">Fermer</button>
            <button mat-flat-button color="primary" type="button" (click)="startQuiz()">
              Passer au quiz ({{ o.course.quiz.length }} questions) <mat-icon iconPositionEnd>arrow_forward</mat-icon>
            </button>
          </div>
        </ng-container>

        <ng-container *ngIf="step() === 'quiz'">
          <div class="score" *ngIf="result() as r" [class.score--ok]="r.passed" [class.score--ko]="!r.passed">
            <strong>{{ r.score }}/{{ r.total }}</strong>
            <span>
              <b>{{ r.percent }} % — {{ r.passed ? 'Cours réussi !' : 'Pas encore réussi' }}</b><br />
              {{ r.passed ? 'Votre progression est enregistrée.' : 'Il faut au moins ' + r.passPercent + ' %. Relisez le cours et réessayez.' }}
              <ng-container *ngIf="r.attempts > 1"> Meilleur score : {{ r.bestScore }}/{{ r.total }}.</ng-container>
            </span>
          </div>

          <div class="question" *ngFor="let q of o.course.quiz; let qi = index">
            <p>{{ qi + 1 }}. {{ q.question }}</p>
            <label
              *ngFor="let option of q.options; let oi = index"
              [class.selected]="!result() && answers()[qi] === oi"
              [class.right]="result() && result()!.corrections[qi].correctIndex === oi"
              [class.wrong]="result() && answers()[qi] === oi && !result()!.corrections[qi].correct"
            >
              <input type="radio" [name]="'q' + qi" [checked]="answers()[qi] === oi" [disabled]="!!result()" (change)="answer(qi, oi)" />
              <span>{{ option }}</span>
            </label>
            <span class="explain" *ngIf="result() as r">
              {{ r.corrections[qi].correct ? '✔' : '✘' }} {{ r.corrections[qi].explanation }}
            </span>
          </div>

          <div class="modal-actions">
            <button mat-stroked-button type="button" (click)="step.set('lesson')" *ngIf="!result()">Revoir le cours</button>
            <button mat-stroked-button type="button" (click)="startQuiz()" *ngIf="result()">Recommencer le quiz</button>
            <button mat-flat-button color="primary" type="button" *ngIf="!result()" [disabled]="!allAnswered() || submitting()" (click)="submit()">
              {{ submitting() ? 'Correction…' : 'Valider mes réponses' }}
            </button>
            <button mat-flat-button color="primary" type="button" *ngIf="result()" (click)="close()">Terminer</button>
          </div>
        </ng-container>
      </div>
    </div>
  `,
})
export class LearningPathsComponent implements OnInit {
  readonly levelLabels = LEVEL_LABELS;

  readonly levels = signal<LearningLevel[]>([]);
  readonly summary = signal<LearningSummary | null>(null);
  readonly passPercent = signal(70);
  readonly selectedId = signal('');
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  readonly openCourseRef = signal<{ level: LearningLevel; course: LearningCourse } | null>(null);
  readonly step = signal<'lesson' | 'quiz'>('lesson');
  readonly answers = signal<(number | null)[]>([]);
  readonly result = signal<QuizResult | null>(null);
  readonly submitting = signal(false);

  readonly selected = computed(() => this.levels().find((l) => l.id === this.selectedId()) || null);
  readonly allAnswered = computed(() => this.answers().length > 0 && this.answers().every((a) => a !== null));

  constructor(private readonly educationService: EducationService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.educationService.getLearningLevels().subscribe({
      next: (r) => {
        this.levels.set(r.levels);
        this.summary.set(r.summary);
        this.passPercent.set(r.passPercent);
        // Premier affichage : le niveau conseillé, sinon le premier.
        if (!this.selectedId()) {
          this.selectedId.set((r.levels.find((l) => l.recommendedFor.length) || r.levels[0])?.id || '');
        }
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.errorMessage.set(error?.error?.message || 'Impossible de charger les parcours.');
      },
    });
  }

  openCourse(level: LearningLevel, course: LearningCourse): void {
    this.openCourseRef.set({ level, course });
    this.step.set('lesson');
    this.result.set(null);
  }

  close(): void {
    if (this.submitting()) return;
    this.openCourseRef.set(null);
  }

  startQuiz(): void {
    const o = this.openCourseRef();
    if (!o) return;
    this.answers.set(o.course.quiz.map(() => null));
    this.result.set(null);
    this.step.set('quiz');
  }

  answer(question: number, option: number): void {
    this.answers.update((list) => list.map((a, i) => (i === question ? option : a)));
  }

  submit(): void {
    const o = this.openCourseRef();
    if (!o || !this.allAnswered()) return;
    this.submitting.set(true);
    this.educationService.submitQuiz(o.level.id, o.course.id, this.answers() as number[]).subscribe({
      next: (r) => {
        this.submitting.set(false);
        this.result.set(r);
        this.load();
      },
      error: (error) => {
        this.submitting.set(false);
        this.errorMessage.set(error?.error?.message || 'Correction impossible pour le moment.');
        this.openCourseRef.set(null);
      },
    });
  }
}
