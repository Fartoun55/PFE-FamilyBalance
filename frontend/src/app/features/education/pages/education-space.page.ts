import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/services/auth.service';
import { ChildContextService } from '../../../core/services/child-context.service';
import { UserProfile } from '../../../core/models/auth.models';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { ResourceAdminComponent } from '../components/resource-admin.component';
import { ResourceLibraryComponent } from '../components/resource-library.component';
import { LearningPathsComponent } from '../components/learning-paths.component';
import { ParentToolboxComponent } from '../components/parent-toolbox.component';
import { NewsletterPanelComponent } from '../components/newsletter-panel.component';
import { ageFromBirthDate } from '../components/education-labels';

type EducationTab = 'library' | 'learning' | 'toolbox' | 'newsletter';

interface TabDefinition {
  id: EducationTab;
  label: string;
  icon: string;
  hint: string;
  roles: string[];
}

const TABS: TabDefinition[] = [
  { id: 'library', label: 'Ressources éducatives', icon: 'menu_book', hint: 'Articles, vidéos, PDF et liens', roles: ['parent', 'adolescent', 'specialist'] },
  { id: 'learning', label: 'Parcours e-learning', icon: 'school', hint: 'Cours et quiz par niveau', roles: ['parent', 'adolescent'] },
  { id: 'toolbox', label: 'Boîte à outils familiale', icon: 'handyman', hint: 'Contrat numérique et planning des écrans', roles: ['parent', 'adolescent'] },
  { id: 'newsletter', label: 'Newsletter', icon: 'mark_email_read', hint: 'Conseils personnalisés par e-mail', roles: ['parent'] },
];

/**
 * Espace éducatif et outils de prévention. L'administrateur y gère les ressources ;
 * les familles y trouvent quatre outils, présentés en onglets.
 */
@Component({
  selector: 'app-education-space-page',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    PageHeaderComponent,
    ResourceAdminComponent,
    ResourceLibraryComponent,
    LearningPathsComponent,
    ParentToolboxComponent,
    NewsletterPanelComponent,
  ],
  template: `
    <section class="edu-shell">
      <app-page-header
        eyebrow="Espace éducatif et prévention"
        [title]="role() === 'admin' ? 'Gérer les ressources éducatives' : 'Apprendre, progresser et outiller la famille'"
        [subtitle]="role() === 'admin'
          ? 'Ajoutez, modifiez, publiez ou dépubliez les ressources adaptées par âge affichées aux familles.'
          : 'Apprendre, sensibiliser aux dangers d’Internet et organiser le temps passé devant les écrans, en famille.'"
        illustration="education"
      ></app-page-header>

      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>

      <app-resource-admin *ngIf="role() === 'admin'"></app-resource-admin>

      <ng-container *ngIf="role() && role() !== 'admin'">
        <nav class="tabs" role="tablist" aria-label="Outils de l'espace éducatif">
          <button
            type="button"
            role="tab"
            *ngFor="let tab of tabs()"
            [attr.aria-selected]="activeTab() === tab.id"
            [class.active]="activeTab() === tab.id"
            (click)="selectTab(tab.id)"
          >
            <mat-icon>{{ tab.icon }}</mat-icon>
            <span><strong>{{ tab.label }}</strong><small>{{ tab.hint }}</small></span>
          </button>
        </nav>

        <div role="tabpanel" [ngSwitch]="activeTab()">
          <app-resource-library
            *ngSwitchCase="'library'"
            [role]="role()"
            [ownAge]="ownAge()"
            [preferredChildId]="childContext.selectedChildId()"
          ></app-resource-library>
          <app-learning-paths *ngSwitchCase="'learning'"></app-learning-paths>
          <app-parent-toolbox *ngSwitchCase="'toolbox'" [role]="role()"></app-parent-toolbox>
          <app-newsletter-panel *ngSwitchCase="'newsletter'"></app-newsletter-panel>
        </div>
      </ng-container>
    </section>
  `,
  styles: [
    `
      :host { display: block; }
      .edu-shell { display: grid; gap: 22px; }
      .edu-shell > app-page-header { display: block; margin-bottom: -6px; }
      .tabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
      .tabs button {
        display: flex; align-items: center; gap: 12px; padding: 14px 16px;
        border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md);
        background: var(--fb-surface); color: var(--fb-text); text-align: left; font: inherit; cursor: pointer;
        transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
      }
      .tabs button:hover { border-color: var(--fb-primary); }
      .tabs button.active { border-color: var(--fb-primary); background: var(--fb-primary-tint); box-shadow: var(--fb-elev-1); }
      .tabs mat-icon { flex-shrink: 0; color: var(--fb-primary); }
      .tabs span { display: grid; gap: 2px; min-width: 0; }
      .tabs strong { font-size: 14.5px; }
      .tabs small { color: var(--fb-muted); font-size: 12px; line-height: 1.3; }
    `,
  ],
})
export class EducationSpacePage implements OnInit {
  readonly role = signal<string | null>(null);
  readonly currentUser = signal<UserProfile | null>(null);
  readonly activeTab = signal<EducationTab>('library');
  private readonly destroyRef = inject(DestroyRef);
  readonly errorMessage = signal('');

  readonly tabs = computed(() => TABS.filter((tab) => tab.roles.includes(this.role() || '')));

  /** Âge de l'adolescent connecté : présélectionné dans le filtre d'âge de la bibliothèque. */
  readonly ownAge = computed<number | null>(() =>
    this.role() === 'adolescent' ? ageFromBirthDate(this.currentUser()?.adolescentProfile?.birthDate) : null
  );

  constructor(
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    readonly childContext: ChildContextService
  ) {}

  ngOnInit(): void {
    this.authService.me().subscribe({
      next: (response) => {
        this.role.set(response.user.role);
        this.currentUser.set(response.user);
        // Lien direct vers un onglet (ex. notification) : /education/resources?tab=toolbox
        this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
          const requested = params.get('tab') as EducationTab | null;
          if (requested && this.tabs().some((tab) => tab.id === requested)) {
            this.activeTab.set(requested);
          }
        });
      },
      error: () => this.errorMessage.set('Session invalide. Veuillez vous reconnecter.'),
    });
  }

  selectTab(tab: EducationTab): void {
    this.activeTab.set(tab);
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }
}
