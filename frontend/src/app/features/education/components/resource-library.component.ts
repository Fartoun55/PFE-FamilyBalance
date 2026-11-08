import { CommonModule } from '@angular/common';
import { Component, Input, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { EducationService } from '../../../core/services/education.service';
import { FamilyDashboardService } from '../../../core/services/family-dashboard.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { EducationLevel, EducationResource, EducationResourceContentType, ResourceFilters } from '../models/education.models';
import { CONTENT_ACTION_LABELS, CONTENT_TYPE_ICONS, CONTENT_TYPE_LABELS, LEVEL_LABELS, ageFromBirthDate } from './education-labels';

interface AgeOption {
  key: string;
  label: string;
  filter: Pick<ResourceFilters, 'age' | 'ageFrom' | 'ageTo'>;
}

const AGE_BANDS: AgeOption[] = [
  { key: 'band-3-5', label: '3 à 5 ans', filter: { ageFrom: 3, ageTo: 5 } },
  { key: 'band-6-10', label: '6 à 10 ans', filter: { ageFrom: 6, ageTo: 10 } },
  { key: 'band-11-13', label: '11 à 13 ans', filter: { ageFrom: 11, ageTo: 13 } },
  { key: 'band-14-17', label: '14 à 17 ans', filter: { ageFrom: 14, ageTo: 17 } },
];

/** Espace de ressources éducatives : recherche, filtres, favoris et téléchargement. */
@Component({
  selector: 'app-resource-library',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, EmptyStateComponent, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatIconModule, MatTooltipModule],
  styleUrls: ['../education-shared.css'],
  styles: [
    `
      .filters { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
      .chips { display: flex; flex-wrap: wrap; gap: 8px; }
      .chips button {
        padding: 6px 14px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-pill);
        background: var(--fb-surface); color: var(--fb-text-mid); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
        display: inline-flex; align-items: center; gap: 6px;
      }
      .chips button mat-icon { width: 16px; height: 16px; font-size: 16px; }
      .chips button.active { border-color: var(--fb-primary); background: var(--fb-primary); color: #fff; }
      .chips .fav.active { border-color: var(--fb-warning-ink); background: var(--fb-accent-soft); color: var(--fb-warning-ink); }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
      .resource { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 18px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); background: var(--fb-surface); transition: transform 0.3s var(--fb-ease), box-shadow 0.3s var(--fb-ease); }
      .resource:hover { transform: translateY(-3px); box-shadow: var(--fb-elev-2); }
      .thumb { display: grid; place-items: center; height: 120px; margin: -18px -18px 0; border-radius: var(--fb-radius-md) var(--fb-radius-md) 0 0; background: var(--fb-primary-tint); color: var(--fb-primary); overflow: hidden; }
      .thumb img { width: 100%; height: 100%; object-fit: cover; }
      .thumb mat-icon { width: 44px; height: 44px; font-size: 44px; }
      .star { position: absolute; top: 8px; right: 8px; background: var(--fb-surface) !important; box-shadow: var(--fb-elev-1); }
      .star.on mat-icon { color: var(--fb-warning-ink); }
      .resource strong { font-size: 15.5px; line-height: 1.3; }
      .resource .text { flex: 1; font-size: 13.5px; }
      .actions { display: flex; gap: 8px; }
      .actions > * { flex: 1; }
      @media (max-width: 860px) { .filters { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
  template: `
    <section class="card">
      <div class="row">
        <h2>Espace de ressources éducatives</h2>
        <span class="spacer"></span>
        <span class="chip chip--neutral">{{ visible().length }} ressource(s)</span>
      </div>

      <ol class="how">
        <li><span><strong>Recherchez</strong> un sujet (ex. « cyberharcèlement ») ou filtrez par catégorie, âge et niveau.</span></li>
        <li><span><strong>Consultez</strong> les articles, vidéos et liens, ou <strong>téléchargez</strong> les guides PDF.</span></li>
        <li><span>Ajoutez une ressource à vos <strong>favoris</strong> (étoile) pour la retrouver facilement.</span></li>
      </ol>

      <div class="filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Rechercher (sujet, mot-clé)</mat-label>
          <mat-icon matPrefix>search</mat-icon>
          <input matInput type="search" [formControl]="search" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Âge</mat-label>
          <mat-select [ngModel]="ageKey()" (ngModelChange)="ageKey.set($event); load()">
            <mat-option value="">Tous les âges</mat-option>
            <mat-option *ngFor="let option of ageOptions()" [value]="option.key">{{ option.label }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Niveau</mat-label>
          <mat-select [ngModel]="level()" (ngModelChange)="level.set($event); load()">
            <mat-option value="">Tous les niveaux</mat-option>
            <mat-option *ngFor="let l of levels" [value]="l">{{ levelLabels[l] }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>

      <div class="chips" role="group" aria-label="Catégorie">
        <button type="button" [class.active]="!category()" (click)="setCategory('')">Toutes les catégories</button>
        <button type="button" *ngFor="let cat of categories()" [class.active]="category() === cat" (click)="setCategory(cat)">{{ cat }}</button>
      </div>
      <div class="chips" role="group" aria-label="Type de contenu">
        <button type="button" [class.active]="!type() && !favoritesOnly()" (click)="type.set(''); favoritesOnly.set(false)">Tous les formats</button>
        <button type="button" *ngFor="let t of types" [class.active]="type() === t" (click)="type.set(t); favoritesOnly.set(false)">
          <mat-icon>{{ typeIcons[t] }}</mat-icon>{{ typeLabels[t] }}
        </button>
        <button type="button" class="fav" [class.active]="favoritesOnly()" (click)="favoritesOnly.set(!favoritesOnly()); type.set('')">
          <mat-icon>star</mat-icon>Mes favoris ({{ favoriteIds().size }})
        </button>
      </div>

      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>
      <div class="fb-loading" *ngIf="loading()"><span class="fb-spinner"></span>Chargement des ressources…</div>

      <div class="grid" *ngIf="!loading() && visible().length">
        <article class="resource" *ngFor="let item of visible()">
          <div class="thumb">
            <img *ngIf="item.contentType === 'image' && item.contentUrl; else icon" [src]="item.contentUrl" [alt]="item.title" />
            <ng-template #icon><mat-icon>{{ typeIcons[item.contentType] }}</mat-icon></ng-template>
          </div>
          <button
            mat-icon-button
            type="button"
            class="star"
            [class.on]="isFavorite(item)"
            [attr.aria-label]="isFavorite(item) ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            [matTooltip]="isFavorite(item) ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            (click)="toggleFavorite(item)"
          >
            <mat-icon>{{ isFavorite(item) ? 'star' : 'star_border' }}</mat-icon>
          </button>
          <div class="row">
            <span class="chip">{{ item.category }}</span>
            <span class="chip chip--neutral">{{ typeLabels[item.contentType] }}</span>
          </div>
          <strong>{{ item.title }}</strong>
          <p class="text">{{ item.description }}</p>
          <div class="row muted">
            <span>{{ item.ageMin }}–{{ item.ageMax }} ans</span>·<span>{{ item.estimatedMinutes }} min</span>·<span>{{ levelLabels[item.difficulty] }}</span>
          </div>
          <div class="actions" *ngIf="item.contentUrl">
            <a mat-flat-button color="primary" [href]="item.contentUrl" target="_blank" rel="noopener">
              <mat-icon>{{ typeIcons[item.contentType] }}</mat-icon>{{ actionLabels[item.contentType] }}
            </a>
            <a mat-stroked-button *ngIf="item.contentType === 'pdf'" [href]="item.contentUrl" [attr.download]="downloadName(item)">
              <mat-icon>download</mat-icon>Télécharger
            </a>
          </div>
        </article>
      </div>

      <app-empty-state
        *ngIf="!loading() && !visible().length"
        [icon]="favoritesOnly() ? 'star_border' : 'menu_book'"
        illustration="empty-search"
        [title]="favoritesOnly() ? 'Aucun favori pour le moment' : 'Aucune ressource trouvée'"
        [message]="favoritesOnly() ? 'Cliquez sur l’étoile d’une ressource pour l’ajouter à vos favoris.' : 'Essayez un autre mot-clé, une autre catégorie ou un autre âge.'"
      ></app-empty-state>
    </section>
  `,
})
export class ResourceLibraryComponent implements OnInit, OnDestroy {
  @Input() role: string | null = null;
  /** Âge de l'adolescent connecté. */
  @Input() ownAge: number | null = null;
  /** Enfant sélectionné dans le tableau de bord famille : présélectionné dans le filtre d'âge. */
  @Input() preferredChildId: string | null = null;

  readonly typeLabels = CONTENT_TYPE_LABELS;
  readonly typeIcons = CONTENT_TYPE_ICONS;
  readonly actionLabels = CONTENT_ACTION_LABELS;
  readonly levelLabels = LEVEL_LABELS;
  readonly types: EducationResourceContentType[] = ['link', 'video', 'pdf', 'image'];
  readonly levels: EducationLevel[] = ['debutant', 'intermediaire', 'avance'];

  readonly resources = signal<EducationResource[]>([]);
  readonly favorites = signal<EducationResource[]>([]);
  readonly favoriteIds = signal(new Set<string>());
  readonly categories = signal<string[]>([]);
  readonly ageOptions = signal<AgeOption[]>([]);
  readonly ageKey = signal('');
  readonly level = signal<EducationLevel | ''>('');
  readonly category = signal('');
  readonly type = signal<EducationResourceContentType | ''>('');
  readonly favoritesOnly = signal(false);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly search = new FormControl('', { nonNullable: true });

  readonly visible = computed(() => {
    if (this.favoritesOnly()) return this.favorites();
    return this.type() ? this.resources().filter((r) => r.contentType === this.type()) : this.resources();
  });

  private searchSub?: Subscription;

  constructor(
    private readonly educationService: EducationService,
    private readonly familyService: FamilyDashboardService
  ) {}

  ngOnInit(): void {
    this.educationService.getCategories().subscribe({ next: (r) => this.categories.set(r.categories) });
    this.loadFavorites();
    this.searchSub = this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => this.load());

    if (this.role === 'parent') {
      // Les enfants du parent sont proposés en tête du filtre d'âge.
      this.familyService.getOverview().subscribe({
        next: (r) => {
          const children: AgeOption[] = r.children
            .map((c) => ({ id: c.child._id, name: c.child.firstName, age: ageFromBirthDate(c.child.birthDate) }))
            .filter((c) => c.age !== null)
            .map((c) => ({ key: `child-${c.id}`, label: `${c.name} (${c.age} ans)`, filter: { age: c.age! } }));
          this.ageOptions.set([...children, ...AGE_BANDS]);
          if (this.preferredChildId && children.some((c) => c.key === `child-${this.preferredChildId}`)) {
            this.ageKey.set(`child-${this.preferredChildId}`);
          }
          this.load();
        },
        error: () => {
          this.ageOptions.set(AGE_BANDS);
          this.load();
        },
      });
    } else {
      const own: AgeOption[] = this.ownAge !== null ? [{ key: 'own', label: `Mon âge (${this.ownAge} ans)`, filter: { age: this.ownAge } }] : [];
      this.ageOptions.set([...own, ...AGE_BANDS]);
      if (own.length) this.ageKey.set('own');
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  setCategory(value: string): void {
    this.category.set(value);
    this.favoritesOnly.set(false);
    this.load();
  }

  load(): void {
    const ageFilter = this.ageOptions().find((o) => o.key === this.ageKey())?.filter || {};
    this.loading.set(true);
    this.errorMessage.set('');
    this.educationService
      .getResources({ ...ageFilter, category: this.category() || undefined, level: this.level() || undefined, search: this.search.value.trim() || undefined })
      .subscribe({
        next: (r) => {
          this.resources.set(r.resources);
          this.loading.set(false);
        },
        error: (error) => {
          this.resources.set([]);
          this.loading.set(false);
          this.errorMessage.set(error?.error?.message || 'Impossible de charger les ressources.');
        },
      });
  }

  loadFavorites(): void {
    this.educationService.getFavorites().subscribe({
      next: (r) => {
        this.favorites.set(r.resources);
        this.favoriteIds.set(new Set(r.ids));
      },
    });
  }

  isFavorite(item: EducationResource): boolean {
    return this.favoriteIds().has(item._id);
  }

  toggleFavorite(item: EducationResource): void {
    const request$ = this.isFavorite(item) ? this.educationService.removeFavorite(item._id) : this.educationService.addFavorite(item._id);
    request$.subscribe({
      next: () => this.loadFavorites(),
      error: (error) => this.errorMessage.set(error?.error?.message || 'Action impossible.'),
    });
  }

  downloadName(item: EducationResource): string {
    return `${item.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase()}.pdf`;
  }
}
