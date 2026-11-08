import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { EducationService } from '../../../core/services/education.service';
import { NewsletterHistoryEntry, NewsletterPreview, NewsletterSubscription, NewsletterTheme } from '../models/education.models';
import { CONTENT_TYPE_ICONS } from './education-labels';

/** Newsletter personnalisée : abonnement, thèmes choisis et éditions reçues. */
@Component({
  selector: 'app-newsletter-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, MatSelectModule, MatFormFieldModule, MatSlideToggleModule],
  styleUrls: ['../education-shared.css'],
  styles: [
    `
      .settings { display: grid; gap: 14px; padding: 18px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); }
      .themes { display: flex; flex-wrap: wrap; gap: 8px; }
      .themes button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-pill); background: var(--fb-surface); color: var(--fb-text-mid); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
      .themes button mat-icon { width: 16px; height: 16px; font-size: 16px; }
      .themes button.on { border-color: var(--fb-primary); background: var(--fb-primary-tint); color: var(--fb-primary-strong); }
      .freq { max-width: 260px; }
      .layout { display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 18px; align-items: start; }
      .letter { display: grid; gap: 16px; padding: clamp(16px, 3vw, 26px); border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); }
      .letter header { display: grid; gap: 4px; padding-bottom: 12px; border-bottom: 1px solid var(--fb-border); }
      .letter header h3 { font-size: 18px; }
      .theme-block { display: grid; gap: 8px; padding: 14px 16px; border-radius: var(--fb-radius-sm); background: var(--fb-surface-alt); }
      .theme-block p { margin: 0; color: var(--fb-text-mid); font-size: 14px; line-height: 1.5; }
      .tip { display: flex; gap: 12px; padding: 14px 16px; border-radius: var(--fb-radius-sm); background: var(--fb-primary-tint); }
      .tip mat-icon { flex-shrink: 0; color: var(--fb-primary); }
      .tip p { margin: 4px 0 0; color: var(--fb-text-mid); font-size: 14px; }
      .res { display: flex; align-items: center; gap: 10px; font-size: 14px; }
      .res mat-icon { color: var(--fb-primary); width: 20px; height: 20px; font-size: 20px; }
      .res a { color: var(--fb-primary-strong); font-weight: 600; }
      .history { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
      .history button { width: 100%; display: grid; gap: 2px; padding: 10px 12px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-sm); background: var(--fb-surface); text-align: left; font: inherit; font-size: 13px; cursor: pointer; }
      .history button.active { border-color: var(--fb-primary); background: var(--fb-primary-tint); }
      @media (max-width: 900px) { .layout { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
  template: `
    <section class="card">
      <h2>Newsletter personnalisée</h2>

      <ol class="how">
        <li><span><strong>Abonnez-vous</strong> et choisissez vos thèmes préférés.</span></li>
        <li><span>Recevez <strong>par e-mail</strong>, chaque semaine ou chaque mois, des conseils <strong>adaptés à l'âge de vos enfants</strong>.</span></li>
        <li><span>Vous pouvez <strong>vous désabonner à tout moment</strong>, ici ou depuis le lien de l'e-mail.</span></li>
      </ol>

      <div class="fb-alert fb-alert--success" role="status" *ngIf="statusMessage()"><mat-icon>check_circle</mat-icon><span>{{ statusMessage() }}</span></div>
      <div class="fb-alert fb-alert--warning" role="status" *ngIf="warningMessage()"><mat-icon>info</mat-icon><span>{{ warningMessage() }}</span></div>
      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>

      <!-- Abonnement -->
      <div class="settings" *ngIf="subscription() as sub">
        <div class="row">
          <h3>Mon abonnement</h3>
          <span class="spacer"></span>
          <span class="chip" [class.chip--success]="sub.subscribed" [class.chip--neutral]="!sub.subscribed">
            <mat-icon>{{ sub.subscribed ? 'notifications_active' : 'notifications_off' }}</mat-icon>{{ sub.subscribed ? 'Abonné' : 'Non abonné' }}
          </span>
        </div>

        <p class="label muted">Thèmes préférés</p>
        <div class="themes">
          <button type="button" *ngFor="let t of themes()" [class.on]="selectedThemes().includes(t.key)" (click)="toggleTheme(t.key)">
            <mat-icon>{{ selectedThemes().includes(t.key) ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>{{ t.label }}
          </button>
        </div>

        <mat-form-field appearance="outline" class="freq" subscriptSizing="dynamic">
          <mat-label>Fréquence</mat-label>
          <mat-select [(ngModel)]="frequency">
            <mat-option value="weekly">Chaque semaine</mat-option>
            <mat-option value="monthly">Chaque mois</mat-option>
          </mat-select>
        </mat-form-field>

        <p class="muted" *ngIf="sub.subscribed && sub.nextSendAt">Prochain envoi prévu à partir du {{ sub.nextSendAt | date: 'dd/MM/yyyy' }}.</p>

        <div class="row">
          <button mat-flat-button color="primary" type="button" [disabled]="busy() || !selectedThemes().length" (click)="save(true)">
            <mat-icon>{{ sub.subscribed ? 'save' : 'mark_email_read' }}</mat-icon>{{ sub.subscribed ? 'Enregistrer mes préférences' : 'M’abonner' }}
          </button>
          <button mat-stroked-button class="danger" type="button" *ngIf="sub.subscribed" [disabled]="busy()" (click)="save(false)">
            <mat-icon>unsubscribe</mat-icon>Me désabonner
          </button>
        </div>
      </div>

      <!-- Éditions -->
      <div class="row">
        <h3 class="spacer">Mes newsletters</h3>
        <button mat-stroked-button type="button" [disabled]="busy()" (click)="preview()"><mat-icon>visibility</mat-icon>Voir un aperçu</button>
        <button mat-flat-button color="primary" type="button" [disabled]="busy()" (click)="send()"><mat-icon>send</mat-icon>Recevoir maintenant par e-mail</button>
      </div>

      <div class="fb-loading" *ngIf="busy() && !newsletter()"><span class="fb-spinner"></span>Préparation…</div>

      <div class="layout" *ngIf="newsletter() as n; else noLetter">
        <article class="letter">
          <header>
            <h3>{{ n.subject }}</h3>
            <p class="muted">Éditée le {{ n.createdAt | date: "dd/MM/yyyy 'à' HH:mm" }}<ng-container *ngIf="n.emailedAt"> · envoyée par e-mail</ng-container></p>
          </header>
          <p class="text"><strong>{{ n.greeting }}</strong></p>
          <p class="text">{{ n.intro }}</p>

          <div class="theme-block" *ngFor="let t of n.themes">
            <strong>{{ t.label }}</strong>
            <p *ngFor="let tip of t.tips"><b>{{ tip.ageLabel }} :</b> {{ tip.text }}</p>
            <div class="res" *ngFor="let r of t.resources">
              <mat-icon>{{ typeIcons[r.contentType] }}</mat-icon><a *ngIf="r.contentUrl" [href]="r.contentUrl" target="_blank" rel="noopener">{{ r.title }}</a>
            </div>
          </div>

          <div class="tip" *ngIf="n.screenTime?.length">
            <mat-icon>schedule</mat-icon>
            <div>
              <strong>Équilibrer le temps d'écran</strong>
              <p *ngFor="let s of n.screenTime"><b>{{ s.ageLabel }} :</b> {{ s.text }}</p>
            </div>
          </div>

          <div *ngIf="n.newResources?.length">
            <h3 style="margin-bottom: 8px">Articles récemment ajoutés</h3>
            <div class="res" *ngFor="let r of n.newResources">
              <mat-icon>{{ typeIcons[r.contentType] }}</mat-icon><a *ngIf="r.contentUrl" [href]="r.contentUrl" target="_blank" rel="noopener">{{ r.title }}</a>
              <span class="muted">· {{ r.category }}</span>
            </div>
          </div>

          <div *ngIf="n.learning?.length">
            <h3 style="margin-bottom: 8px">Parcours e-learning disponibles</h3>
            <div class="res" *ngFor="let l of n.learning">
              <mat-icon>school</mat-icon>
              <span>{{ l.title }} ({{ l.ageLabel }}, {{ l.courses }} cours)<ng-container *ngIf="l.recommendedFor.length"> — <b>conseillé pour {{ l.recommendedFor.join(', ') }}</b></ng-container></span>
            </div>
          </div>
        </article>

        <aside class="card" style="box-shadow: none; border: 1px solid var(--fb-border)">
          <h3>Éditions précédentes</h3>
          <ul class="history">
            <li *ngFor="let h of history()">
              <button type="button" [class.active]="h.newsletterId === n.newsletterId" (click)="show(h)">
                <strong>{{ h.createdAt | date: 'dd/MM/yyyy HH:mm' }}</strong>
                <span class="muted">{{ h.emailedAt ? 'Envoyée par e-mail' : 'Aperçu' }}</span>
              </button>
            </li>
          </ul>
        </aside>
      </div>
      <ng-template #noLetter>
        <p class="muted" *ngIf="!busy()">Aucune newsletter pour le moment : cliquez sur « Voir un aperçu » pour découvrir son contenu.</p>
      </ng-template>
    </section>
  `,
})
export class NewsletterPanelComponent implements OnInit {
  readonly typeIcons = CONTENT_TYPE_ICONS;

  readonly subscription = signal<NewsletterSubscription | null>(null);
  readonly themes = signal<NewsletterTheme[]>([]);
  readonly selectedThemes = signal<string[]>([]);
  readonly newsletter = signal<NewsletterPreview | null>(null);
  readonly history = signal<NewsletterHistoryEntry[]>([]);
  readonly busy = signal(false);
  readonly statusMessage = signal('');
  readonly warningMessage = signal('');
  readonly errorMessage = signal('');

  frequency: 'weekly' | 'monthly' = 'weekly';

  constructor(private readonly educationService: EducationService) {}

  ngOnInit(): void {
    this.educationService.getNewsletterSettings().subscribe({
      next: (r) => {
        this.applySubscription(r.subscription);
        this.themes.set(r.themes);
      },
      error: (error) => this.errorMessage.set(error?.error?.message || 'Impossible de charger la newsletter.'),
    });
    this.educationService.getNewsletterHistory().subscribe({
      next: (r) => {
        this.history.set(r.history);
        if (r.history.length) this.show(r.history[0]);
      },
    });
  }

  private applySubscription(sub: NewsletterSubscription): void {
    this.subscription.set(sub);
    this.selectedThemes.set([...sub.themes]);
    this.frequency = sub.frequency;
  }

  private clearMessages(): void {
    this.statusMessage.set('');
    this.warningMessage.set('');
    this.errorMessage.set('');
  }

  toggleTheme(key: string): void {
    this.selectedThemes.update((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  }

  save(subscribed: boolean): void {
    this.clearMessages();
    this.busy.set(true);
    this.educationService.updateNewsletterSubscription({ subscribed, themes: this.selectedThemes(), frequency: this.frequency }).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.applySubscription(r.subscription);
        this.statusMessage.set(r.message);
      },
      error: (error) => {
        this.busy.set(false);
        this.errorMessage.set(error?.error?.message || 'Enregistrement impossible.');
      },
    });
  }

  private refreshHistory(): void {
    this.educationService.getNewsletterHistory().subscribe({ next: (r) => this.history.set(r.history) });
  }

  show(entry: NewsletterHistoryEntry): void {
    this.educationService.getNewsletter(entry.newsletterId).subscribe({ next: (r) => this.newsletter.set(r.newsletter) });
  }

  preview(): void {
    this.clearMessages();
    this.busy.set(true);
    this.educationService.getNewsletterPreview().subscribe({
      next: (r) => {
        this.busy.set(false);
        this.newsletter.set(r.newsletter);
        this.refreshHistory();
      },
      error: (error) => {
        this.busy.set(false);
        this.errorMessage.set(error?.error?.message || 'Impossible de générer la newsletter.');
      },
    });
  }

  send(): void {
    this.clearMessages();
    this.busy.set(true);
    this.educationService.sendNewsletter().subscribe({
      next: (r) => {
        this.busy.set(false);
        this.newsletter.set(r.newsletter);
        (r.sent ? this.statusMessage : this.warningMessage).set(r.message);
        this.refreshHistory();
      },
      error: (error) => {
        this.busy.set(false);
        this.errorMessage.set(error?.error?.message || 'Envoi impossible.');
      },
    });
  }
}
