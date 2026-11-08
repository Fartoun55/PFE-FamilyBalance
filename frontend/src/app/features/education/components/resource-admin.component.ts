import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EducationService } from '../../../core/services/education.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { EducationResource, EducationResourceContentType, EducationResourceFormValue } from '../models/education.models';
import { CONTENT_TYPE_LABELS } from './education-labels';

/** Gestion des ressources éducatives par l'administrateur : création, modification, publication, suppression. */
@Component({
  selector: 'app-resource-admin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, EmptyStateComponent, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatIconModule],
  styleUrls: ['../education-shared.css'],
  styles: [
    `
      .wrap { display: grid; gap: 24px; }
      .resource-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 16px; }
      .file-field { display: grid; gap: 6px; align-content: start; padding-bottom: 16px; }
      .file-field .field-label { font-size: 13px; font-weight: 600; }
      .admin-list { display: grid; gap: 12px; }
      .admin-row { display: grid; gap: 8px; padding: 16px; border-radius: var(--fb-radius-sm); background: var(--fb-surface-alt); }
      .admin-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .confirm-box { display: grid; gap: 12px; max-width: 440px; }
      .confirm-box h3 { margin: 0; font-size: 18px; }
      @media (max-width: 768px) { .resource-form { grid-template-columns: minmax(0, 1fr); } }
    `,
  ],
  template: `
    <div class="wrap">
      <div class="fb-alert fb-alert--success" role="status" *ngIf="statusMessage()"><mat-icon>check_circle</mat-icon><span>{{ statusMessage() }}</span></div>
      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>

      <article class="card">
        <h2>{{ editingResourceId() ? 'Modifier la ressource' : 'Ajouter une ressource' }}</h2>
        <p class="muted">Une nouvelle ressource est créée en brouillon : elle n'est visible par les familles qu'après publication.</p>
        <form [formGroup]="resourceForm" (ngSubmit)="saveResource()" class="resource-form">
          <mat-form-field appearance="outline">
            <mat-label>Titre</mat-label>
            <input matInput type="text" formControlName="title" required />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Catégorie</mat-label>
            <input matInput type="text" formControlName="category" required list="category-suggestions" />
          </mat-form-field>
          <datalist id="category-suggestions">
            <option *ngFor="let cat of adminCategories()" [value]="cat"></option>
          </datalist>

          <mat-form-field appearance="outline" class="full">
            <mat-label>Description</mat-label>
            <textarea matInput formControlName="description" rows="2" required></textarea>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Âge minimum</mat-label>
            <input matInput type="number" formControlName="ageMin" min="3" max="18" required />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Âge maximum</mat-label>
            <input matInput type="number" formControlName="ageMax" min="3" max="18" required />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Type de contenu</mat-label>
            <mat-select formControlName="contentType">
              <mat-option value="image">Image</mat-option>
              <mat-option value="pdf">PDF</mat-option>
              <mat-option value="video">Vidéo</mat-option>
              <mat-option value="link">Lien externe</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Difficulté</mat-label>
            <mat-select formControlName="difficulty">
              <mat-option value="debutant">Débutant</mat-option>
              <mat-option value="intermediaire">Intermédiaire</mat-option>
              <mat-option value="avance">Avancé</mat-option>
            </mat-select>
          </mat-form-field>

          <div class="file-field" *ngIf="needsFile()">
            <label class="field-label">Fichier ({{ resourceForm.get('contentType')?.value === 'image' ? 'image' : 'PDF' }})</label>
            <input
              type="file"
              [attr.accept]="resourceForm.get('contentType')?.value === 'image' ? 'image/*' : 'application/pdf'"
              (change)="onFileSelected($event)"
            />
            <small class="muted" *ngIf="editingResourceId() && !selectedFile()">Le fichier actuel est conservé si aucun nouveau fichier n'est choisi.</small>
            <small class="muted" *ngIf="selectedFile()">Fichier sélectionné : {{ selectedFile()!.name }}</small>
          </div>

          <mat-form-field appearance="outline" class="full" *ngIf="needsUrl()">
            <mat-label>{{ resourceForm.get('contentType')?.value === 'video' ? 'URL de la vidéo' : "URL du lien externe" }}</mat-label>
            <input matInput type="url" formControlName="externalUrl" placeholder="https://..." />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Durée estimée (min)</mat-label>
            <input matInput type="number" formControlName="estimatedMinutes" min="1" max="240" />
          </mat-form-field>

          <mat-form-field appearance="outline" class="full">
            <mat-label>Thèmes (séparés par des virgules)</mat-label>
            <input matInput type="text" formControlName="themes" />
            <mat-hint>Utilisés par la newsletter : regles, bien-etre, reseaux-sociaux, famille, sommeil, activites, communication</mat-hint>
          </mat-form-field>

          <div class="row full">
            <button mat-flat-button color="primary" type="submit" [disabled]="resourceForm.invalid || adminSaving()">
              {{ adminSaving() ? 'Enregistrement...' : (editingResourceId() ? 'Enregistrer les modifications' : 'Créer la ressource') }}
            </button>
            <button mat-stroked-button type="button" *ngIf="editingResourceId()" (click)="cancelEdit()">Annuler la modification</button>
          </div>
        </form>
      </article>

      <article class="card">
        <h2>Ressources ({{ adminResources().length }})</h2>
        <div class="admin-list" *ngIf="adminResources().length; else noAdminResources">
          <article class="admin-row" *ngFor="let item of adminResources()">
            <div class="admin-row-top">
              <strong>{{ item.title }}</strong>
              <span class="chip" [class.chip--success]="item.status === 'published'" [class.chip--warning]="item.status === 'draft'">
                {{ item.status === 'published' ? 'Publié' : 'Brouillon' }}
              </span>
            </div>
            <p class="text">{{ item.description }}</p>
            <div class="row">
              <span class="chip">{{ item.category }}</span>
              <span class="chip chip--neutral">{{ item.ageMin }}-{{ item.ageMax }} ans</span>
              <span class="chip chip--neutral">{{ typeLabels[item.contentType] }}</span>
            </div>
            <div class="row">
              <button mat-stroked-button type="button" (click)="startEdit(item)">Modifier</button>
              <button mat-stroked-button type="button" (click)="togglePublish(item)">
                {{ item.status === 'published' ? 'Dépublier' : 'Publier' }}
              </button>
              <button mat-stroked-button class="danger" type="button" (click)="resourcePendingDelete.set(item)">Supprimer</button>
            </div>
          </article>
        </div>
        <ng-template #noAdminResources>
          <app-empty-state icon="menu_book" illustration="education" title="Aucune ressource" message="Créez votre première ressource éducative avec le formulaire ci-dessus."></app-empty-state>
        </ng-template>
      </article>

      <div class="fb-modal-backdrop" *ngIf="resourcePendingDelete() as target" (click)="cancelDeleteResource()">
        <div class="fb-modal confirm-box" role="dialog" aria-modal="true" aria-labelledby="delete-title" (click)="$event.stopPropagation()">
          <h3 id="delete-title">Supprimer cette ressource ?</h3>
          <p class="text">« {{ target.title }} » sera définitivement supprimée, y compris son fichier éventuel. Cette action est irréversible.</p>
          <div class="modal-actions">
            <button mat-stroked-button type="button" [disabled]="deletingResource()" (click)="cancelDeleteResource()">Annuler</button>
            <button mat-flat-button class="danger" type="button" [disabled]="deletingResource()" (click)="confirmDeleteResource()">
              {{ deletingResource() ? 'Suppression...' : 'Supprimer définitivement' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ResourceAdminComponent implements OnInit {
  readonly typeLabels = CONTENT_TYPE_LABELS;
  readonly adminResources = signal<EducationResource[]>([]);
  readonly adminSaving = signal(false);
  readonly editingResourceId = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly resourcePendingDelete = signal<EducationResource | null>(null);
  readonly deletingResource = signal(false);
  readonly errorMessage = signal('');
  readonly statusMessage = signal('');

  readonly adminCategories = computed(() => {
    const set = new Set(this.adminResources().map((r) => r.category).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  });

  readonly resourceForm = this.fb.group({
    title: ['', [Validators.required]],
    description: ['', [Validators.required]],
    category: ['', [Validators.required]],
    ageMin: [6, [Validators.required, Validators.min(3), Validators.max(18)]],
    ageMax: [12, [Validators.required, Validators.min(3), Validators.max(18)]],
    contentType: ['link' as EducationResourceContentType, [Validators.required]],
    externalUrl: [''],
    difficulty: ['debutant' as 'debutant' | 'intermediaire' | 'avance'],
    estimatedMinutes: [10],
    themes: [''],
  });

  constructor(
    private readonly fb: FormBuilder,
    private readonly educationService: EducationService
  ) {}

  ngOnInit(): void {
    this.loadAdminResources();
  }

  needsFile(): boolean {
    const type = this.resourceForm.get('contentType')?.value;
    return type === 'image' || type === 'pdf';
  }

  needsUrl(): boolean {
    const type = this.resourceForm.get('contentType')?.value;
    return type === 'video' || type === 'link';
  }

  loadAdminResources(): void {
    this.educationService.adminListResources().subscribe({
      next: (response) => this.adminResources.set(response.resources),
      error: (error) => this.errorMessage.set(error?.error?.message || 'Impossible de charger les ressources.'),
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile.set(input.files?.[0] ?? null);
  }

  private resetResourceForm(): void {
    this.editingResourceId.set(null);
    this.selectedFile.set(null);
    this.resourceForm.reset({
      title: '',
      description: '',
      category: '',
      ageMin: 6,
      ageMax: 12,
      contentType: 'link',
      externalUrl: '',
      difficulty: 'debutant',
      estimatedMinutes: 10,
      themes: '',
    });
  }

  startEdit(resource: EducationResource): void {
    this.editingResourceId.set(resource._id);
    this.selectedFile.set(null);
    this.resourceForm.reset({
      title: resource.title,
      description: resource.description,
      category: resource.category,
      ageMin: resource.ageMin,
      ageMax: resource.ageMax,
      contentType: resource.contentType,
      externalUrl: resource.externalUrl || '',
      difficulty: resource.difficulty,
      estimatedMinutes: resource.estimatedMinutes,
      themes: (resource.themes || []).join(', '),
    });
    this.errorMessage.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit(): void {
    this.resetResourceForm();
  }

  saveResource(): void {
    if (this.resourceForm.invalid) {
      this.resourceForm.markAllAsTouched();
      return;
    }

    const raw = this.resourceForm.getRawValue();

    if ((raw.ageMin ?? 0) > (raw.ageMax ?? 0)) {
      this.errorMessage.set("L'âge minimum doit être inférieur ou égal à l'âge maximum.");
      return;
    }

    const editingId = this.editingResourceId();

    if (this.needsFile() && !editingId && !this.selectedFile()) {
      this.errorMessage.set('Un fichier est requis pour une ressource de type image ou PDF.');
      return;
    }

    if (this.needsUrl() && !raw.externalUrl) {
      this.errorMessage.set('Une URL est requise pour une ressource de type vidéo ou lien externe.');
      return;
    }

    this.adminSaving.set(true);
    this.errorMessage.set('');

    const payload: EducationResourceFormValue = {
      title: raw.title || '',
      description: raw.description || '',
      category: raw.category || '',
      ageMin: raw.ageMin ?? 3,
      ageMax: raw.ageMax ?? 18,
      contentType: raw.contentType as EducationResourceContentType,
      externalUrl: raw.externalUrl || undefined,
      themes: raw.themes || undefined,
      estimatedMinutes: raw.estimatedMinutes ?? undefined,
      difficulty: raw.difficulty ?? undefined,
    };

    const request$ = editingId
      ? this.educationService.adminUpdateResource(editingId, payload, this.selectedFile())
      : this.educationService.adminCreateResource(payload, this.selectedFile());

    request$.subscribe({
      next: () => {
        this.adminSaving.set(false);
        this.statusMessage.set(editingId ? 'Ressource mise à jour.' : 'Ressource créée en brouillon.');
        this.resetResourceForm();
        this.loadAdminResources();
      },
      error: (error) => {
        this.adminSaving.set(false);
        this.errorMessage.set(error?.error?.message || "Enregistrement de la ressource impossible.");
      },
    });
  }

  cancelDeleteResource(): void {
    if (this.deletingResource()) return;
    this.resourcePendingDelete.set(null);
  }

  confirmDeleteResource(): void {
    const target = this.resourcePendingDelete();
    if (!target || this.deletingResource()) return;

    this.deletingResource.set(true);
    this.educationService.adminDeleteResource(target._id).subscribe({
      next: () => {
        this.deletingResource.set(false);
        this.resourcePendingDelete.set(null);
        this.statusMessage.set('Ressource supprimée.');
        if (this.editingResourceId() === target._id) {
          this.resetResourceForm();
        }
        this.loadAdminResources();
      },
      error: (error) => {
        this.deletingResource.set(false);
        this.errorMessage.set(error?.error?.message || 'Suppression impossible.');
      },
    });
  }

  togglePublish(resource: EducationResource): void {
    this.errorMessage.set('');
    const request$ =
      resource.status === 'published'
        ? this.educationService.adminUnpublishResource(resource._id)
        : this.educationService.adminPublishResource(resource._id);

    request$.subscribe({
      next: () => {
        this.statusMessage.set(resource.status === 'published' ? 'Ressource repassée en brouillon.' : 'Ressource publiée.');
        this.loadAdminResources();
      },
      error: (error) => this.errorMessage.set(error?.error?.message || 'Action impossible.'),
    });
  }
}
