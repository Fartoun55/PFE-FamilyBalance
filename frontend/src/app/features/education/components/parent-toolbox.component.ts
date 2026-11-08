import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EducationService } from '../../../core/services/education.service';
import { FamilyDashboardService } from '../../../core/services/family-dashboard.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ContractPayload, ContractRule, ParentToolboxItem, PlanDay, SchedulePayload, ToolboxTemplates } from '../models/education.models';
import { DAY_LABELS, formatMinutes } from './education-labels';

interface ChildOption {
  id: string;
  firstName: string;
}

interface Draft {
  id: string | null;
  itemType: 'contract' | 'schedule';
  title: string;
  childId: string;
  content: string;
  rules: ContractRule[];
  days: PlanDay[];
}

const emptyWeek = (): PlanDay[] => DAY_LABELS.map((_, day) => ({ day, slots: [], maxMinutes: 0 }));
const slotMinutes = (d: PlanDay) =>
  d.slots.reduce((n, s) => (s.start && s.end && s.end > s.start ? n + toMin(s.end) - toMin(s.start) : n), 0);
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Boîte à outils familiale : contrat numérique et planning d'utilisation des écrans. */
@Component({
  selector: 'app-parent-toolbox',
  standalone: true,
  imports: [CommonModule, FormsModule, EmptyStateComponent, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatIconModule],
  styleUrls: ['../education-shared.css'],
  styles: [
    `
      .create { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .create button { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; align-items: center; padding: 16px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); background: var(--fb-surface); text-align: left; font: inherit; cursor: pointer; transition: border-color 0.2s, box-shadow 0.2s; }
      .create button:hover { border-color: var(--fb-primary); box-shadow: var(--fb-elev-1); }
      .create mat-icon { grid-row: span 2; width: 32px; height: 32px; font-size: 32px; color: var(--fb-primary); }
      .create span { color: var(--fb-muted); font-size: 13px; }
      .chips { display: flex; flex-wrap: wrap; gap: 8px; }
      .chips button { padding: 6px 14px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-pill); background: var(--fb-surface); color: var(--fb-text-mid); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
      .chips button.active { border-color: var(--fb-primary); background: var(--fb-primary); color: #fff; }
      .items { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 14px; }
      .item { display: grid; gap: 12px; align-content: start; padding: 18px; border: 1px solid var(--fb-border); border-radius: var(--fb-radius-md); }
      .item--ok { border-color: rgba(var(--fb-success-rgb), 0.45); }
      table.t { width: 100%; border-collapse: collapse; font-size: 13.5px; }
      table.t th { text-align: left; padding: 7px 8px; background: var(--fb-surface-alt); color: var(--fb-text-mid); font-size: 12px; text-transform: uppercase; letter-spacing: 0.03em; }
      table.t td { padding: 7px 8px; border-bottom: 1px solid var(--fb-border); vertical-align: top; }
      table.t td:first-child { font-weight: 600; white-space: nowrap; }
      .sign { display: flex; flex-wrap: wrap; gap: 8px; }
      .note { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: var(--fb-radius-sm); background: var(--fb-surface-alt); color: var(--fb-text-mid); font-size: 13px; }
      .note mat-icon { flex-shrink: 0; width: 18px; height: 18px; font-size: 18px; }
      .modal-body { display: grid; gap: 12px; }
      .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 14px; }
      .rule-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto; gap: 8px; align-items: center; }
      .rule-row input, .slot input, .max input { width: 100%; box-sizing: border-box; padding: 9px 10px; border: 1px solid var(--fb-border-strong); border-radius: var(--fb-radius-sm); font: inherit; font-size: 14px; background: var(--fb-surface); color: var(--fb-text); }
      .pick { padding: 5px 12px; border: 1px dashed var(--fb-border-strong); border-radius: var(--fb-radius-pill); background: var(--fb-surface); color: var(--fb-text-mid); font: inherit; font-size: 12.5px; cursor: pointer; text-align: left; }
      .pick:hover:not([disabled]) { border-color: var(--fb-primary); color: var(--fb-primary-strong); }
      .pick[disabled] { opacity: 0.45; cursor: default; }
      .week { display: grid; gap: 8px; }
      .day { display: grid; grid-template-columns: 90px minmax(0, 1fr) 150px; gap: 10px; align-items: start; padding: 10px; border-radius: var(--fb-radius-sm); background: var(--fb-surface-alt); }
      .day > strong { padding-top: 8px; font-size: 14px; }
      .slots { display: grid; gap: 6px; }
      .slot { display: flex; align-items: center; gap: 6px; }
      .slot input { width: 110px; }
      .max { display: grid; gap: 4px; font-size: 12px; color: var(--fb-muted); }
      .label { margin: 0; font-size: 12.5px; font-weight: 700; color: var(--fb-muted); text-transform: uppercase; letter-spacing: 0.03em; }
      @media (max-width: 720px) {
        .create, .grid2 { grid-template-columns: minmax(0, 1fr); }
        .items { grid-template-columns: minmax(0, 1fr); }
        .rule-row { grid-template-columns: minmax(0, 1fr) auto; }
        .rule-row input:nth-child(2) { grid-column: 1; }
        .day { grid-template-columns: minmax(0, 1fr); }
      }
    `,
  ],
  template: `
    <section class="card">
      <h2>Boîte à outils familiale</h2>

      <ol class="how" *ngIf="isParent">
        <li><span><strong>Contrat numérique</strong> : fixez les règles et les engagements, associez-le à un enfant.</span></li>
        <li><span><strong>Validation à deux</strong> : le parent et l'enfant valident le contrat chacun depuis leur compte.</span></li>
        <li><span><strong>Planning des écrans</strong> : horaires autorisés et durée maximale pour chaque jour.</span></li>
      </ol>
      <ol class="how" *ngIf="!isParent">
        <li><span>Tes parents ont préparé un <strong>contrat numérique</strong> : lis chaque règle et chaque engagement.</span></li>
        <li><span>Si tu es d'accord, clique sur <strong>« Je valide ce contrat »</strong>.</span></li>
        <li><span>Consulte ton <strong>planning</strong> : les horaires où les écrans sont autorisés.</span></li>
      </ol>

      <div class="fb-alert fb-alert--success" role="status" *ngIf="statusMessage()"><mat-icon>check_circle</mat-icon><span>{{ statusMessage() }}</span></div>
      <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage() && !draft()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>

      <div class="create" *ngIf="isParent">
        <button type="button" (click)="newContract()">
          <mat-icon>handshake</mat-icon><strong>Nouveau contrat numérique</strong><span>Règles et engagements à valider en famille.</span>
        </button>
        <button type="button" (click)="newSchedule()">
          <mat-icon>schedule</mat-icon><strong>Nouveau planning des écrans</strong><span>Horaires autorisés et durée maximale par jour.</span>
        </button>
      </div>

      <div class="fb-loading" *ngIf="loading()"><span class="fb-spinner"></span>Chargement…</div>

      <ng-container *ngIf="!loading()">
        <div class="row" *ngIf="isParent && children().length">
          <span class="muted">Afficher :</span>
          <div class="chips">
            <button type="button" [class.active]="!childFilter()" (click)="childFilter.set('')">Toute la famille</button>
            <button type="button" *ngFor="let c of children()" [class.active]="childFilter() === c.id" (click)="childFilter.set(c.id)">{{ c.firstName }}</button>
          </div>
        </div>

        <div class="items" *ngIf="visible().length; else empty">
          <article class="item" *ngFor="let item of visible()" [class.item--ok]="item.fullyValidated">
            <div class="row">
              <span class="chip"><mat-icon>{{ item.itemType === 'contract' ? 'handshake' : 'schedule' }}</mat-icon>{{ item.itemType === 'contract' ? 'Contrat numérique' : 'Planning des écrans' }}</span>
              <span class="chip chip--neutral">{{ item.child ? item.child.firstName : 'Toute la famille' }}</span>
              <span class="spacer"></span>
              <span class="chip chip--success" *ngIf="item.fullyValidated"><mat-icon>verified</mat-icon>Validé</span>
            </div>
            <strong>{{ item.title }}</strong>
            <p class="text" *ngIf="item.content">{{ item.content }}</p>

            <!-- Contrat -->
            <ng-container *ngIf="item.itemType === 'contract'">
              <table class="t" *ngIf="item.rules?.length">
                <thead><tr><th>Règle</th><th>Engagement</th></tr></thead>
                <tbody><tr *ngFor="let r of item.rules"><td>{{ r.rule }}</td><td>{{ r.engagement }}</td></tr></tbody>
              </table>
              <div class="sign">
                <span class="chip" [class.chip--success]="item.parentValidatedAt" [class.chip--warning]="!item.parentValidatedAt">
                  <mat-icon>{{ item.parentValidatedAt ? 'check' : 'hourglass_empty' }}</mat-icon>
                  Parent{{ item.parent && !isParent ? ' (' + item.parent.firstName + ')' : '' }} :
                  {{ item.parentValidatedAt ? 'validé le ' + (item.parentValidatedAt | date: 'dd/MM/yyyy') : 'en attente' }}
                </span>
                <span class="chip" *ngIf="item.child" [class.chip--success]="item.childValidatedAt" [class.chip--warning]="!item.childValidatedAt">
                  <mat-icon>{{ item.childValidatedAt ? 'check' : 'hourglass_empty' }}</mat-icon>
                  {{ item.child.firstName }} :
                  {{ item.childValidatedAt ? 'validé le ' + (item.childValidatedAt | date: 'dd/MM/yyyy') : 'en attente' }}
                </span>
              </div>
            </ng-container>

            <!-- Planning -->
            <ng-container *ngIf="item.itemType === 'schedule'">
              <table class="t" *ngIf="item.days?.length">
                <thead><tr><th>Jour</th><th>Horaires autorisés</th><th>Durée max</th></tr></thead>
                <tbody>
                  <tr *ngFor="let d of item.days">
                    <td>{{ dayLabels[d.day] }}</td>
                    <td>{{ d.slots.length ? slotsLabel(d) : 'Pas d’écran' }}</td>
                    <td>{{ d.maxMinutes ? formatMinutes(d.maxMinutes) : '—' }}</td>
                  </tr>
                </tbody>
              </table>
              <p class="muted" *ngIf="item.weeklyMinutes">Total maximum : <strong>{{ formatMinutes(item.weeklyMinutes) }}</strong> par semaine.</p>
              <div class="row" *ngIf="item.activities?.length"><span class="chip chip--neutral" *ngFor="let a of item.activities">{{ a }}</span></div>
            </ng-container>

            <div class="row">
              <button mat-flat-button color="primary" type="button" *ngIf="canValidate(item)" (click)="validate(item)">
                <mat-icon>draw</mat-icon>{{ isParent ? 'Valider en tant que parent' : 'Je valide ce contrat' }}
              </button>
              <ng-container *ngIf="isParent">
                <button mat-stroked-button type="button" (click)="edit(item)"><mat-icon>edit</mat-icon>Modifier</button>
                <button mat-icon-button class="danger" type="button" aria-label="Supprimer" (click)="pendingDelete.set(item)"><mat-icon>delete</mat-icon></button>
              </ng-container>
            </div>
          </article>
        </div>
        <ng-template #empty>
          <app-empty-state
            icon="handyman"
            [title]="isParent ? 'Aucun contrat ni planning pour le moment' : 'Aucun contrat ni planning pour toi'"
            [message]="isParent ? 'Commencez par un contrat numérique : des règles claires, écrites ensemble.' : 'Quand tes parents en créeront un, tu le retrouveras ici.'"
          ></app-empty-state>
        </ng-template>

        <div class="note">
          <mat-icon>info</mat-icon>
          <span>Le planning est un outil d'organisation et de suivi en famille : il ne bloque pas automatiquement les appareils ou les applications.</span>
        </div>
      </ng-container>
    </section>

    <!-- Éditeur -->
    <div class="fb-modal-backdrop" *ngIf="draft() as d" (click)="closeDraft()">
      <div class="fb-modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="editor-title" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3 id="editor-title">{{ d.id ? 'Modifier' : 'Nouveau' }} {{ d.itemType === 'contract' ? 'contrat numérique' : 'planning des écrans' }}</h3>
          <button mat-icon-button type="button" aria-label="Fermer" (click)="closeDraft()"><mat-icon>close</mat-icon></button>
        </div>

        <div class="modal-body">
          <div class="grid2">
            <mat-form-field appearance="outline">
              <mat-label>Titre</mat-label>
              <input matInput [(ngModel)]="d.title" maxlength="120" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Enfant concerné</mat-label>
              <mat-select [(ngModel)]="d.childId">
                <mat-option value="">Toute la famille</mat-option>
                <mat-option *ngFor="let c of children()" [value]="c.id">{{ c.firstName }}</mat-option>
              </mat-select>
            </mat-form-field>
          </div>

          <!-- Contrat : tableau règle / engagement -->
          <ng-container *ngIf="d.itemType === 'contract'">
            <mat-form-field appearance="outline">
              <mat-label>Préambule (facultatif)</mat-label>
              <textarea matInput rows="2" [(ngModel)]="d.content" maxlength="1000" placeholder="Ex. : Nous nous engageons ensemble à utiliser les écrans de façon équilibrée."></textarea>
            </mat-form-field>
            <p class="label">Règles et engagements ({{ d.rules.length }})</p>
            <div class="rule-row" *ngFor="let r of d.rules; let i = index">
              <input [(ngModel)]="r.rule" placeholder="Règle (ex. Temps d’écran)" maxlength="80" aria-label="Règle" />
              <input [(ngModel)]="r.engagement" placeholder="Engagement (ex. Maximum 2 h par jour)" maxlength="240" aria-label="Engagement" />
              <button mat-icon-button type="button" aria-label="Retirer la règle" (click)="d.rules.splice(i, 1)"><mat-icon>close</mat-icon></button>
            </div>
            <div><button mat-stroked-button type="button" (click)="d.rules.push({ rule: '', engagement: '' })"><mat-icon>add</mat-icon>Ajouter une règle</button></div>
            <p class="label">Règles proposées (cliquez pour ajouter)</p>
            <div class="row">
              <button class="pick" type="button" *ngFor="let t of templates()?.contractRules" [disabled]="hasRule(d, t.rule)" (click)="d.rules.push({ rule: t.rule, engagement: t.engagement })">
                + {{ t.rule }} : {{ t.engagement }}
              </button>
            </div>
            <div class="note" *ngIf="d.id"><mat-icon>info</mat-icon><span>Après modification, le contrat devra être validé de nouveau par le parent et l'enfant.</span></div>
          </ng-container>

          <!-- Planning : horaires et durée max par jour -->
          <ng-container *ngIf="d.itemType === 'schedule'">
            <div class="row">
              <p class="label spacer">Horaires autorisés par jour</p>
              <button mat-stroked-button type="button" (click)="useDefaultPlan(d)"><mat-icon>auto_fix_high</mat-icon>Utiliser le planning type</button>
            </div>
            <div class="week">
              <div class="day" *ngFor="let day of d.days">
                <strong>{{ dayLabels[day.day] }}</strong>
                <div class="slots">
                  <div class="slot" *ngFor="let s of day.slots; let si = index">
                    <input type="time" [(ngModel)]="s.start" aria-label="Début" /> –
                    <input type="time" [(ngModel)]="s.end" aria-label="Fin" />
                    <button mat-icon-button type="button" aria-label="Retirer la plage" (click)="day.slots.splice(si, 1); fitMax(day)"><mat-icon>close</mat-icon></button>
                  </div>
                  <span class="muted" *ngIf="!day.slots.length">Pas d'écran ce jour-là</span>
                  <div><button mat-button color="primary" type="button" (click)="addSlot(day)"><mat-icon>add</mat-icon>Plage horaire</button></div>
                </div>
                <label class="max">
                  Durée max (minutes)
                  <input type="number" min="0" step="15" [(ngModel)]="day.maxMinutes" [disabled]="!day.slots.length" />
                  <span>autorisé : {{ formatMinutes(allowed(day)) }}</span>
                </label>
              </div>
            </div>
            <mat-form-field appearance="outline">
              <mat-label>Remarque (facultatif)</mat-label>
              <textarea matInput rows="2" [(ngModel)]="d.content" maxlength="1000"></textarea>
            </mat-form-field>
          </ng-container>

          <div class="fb-alert fb-alert--error" role="alert" *ngIf="errorMessage()"><mat-icon>error_outline</mat-icon><span>{{ errorMessage() }}</span></div>
        </div>

        <div class="modal-actions">
          <button mat-stroked-button type="button" (click)="closeDraft()">Annuler</button>
          <button mat-flat-button color="primary" type="button" [disabled]="saving() || !d.title.trim()" (click)="save(d)">{{ saving() ? 'Enregistrement…' : 'Enregistrer' }}</button>
        </div>
      </div>
    </div>

    <div class="fb-modal-backdrop" *ngIf="pendingDelete() as target" (click)="pendingDelete.set(null)">
      <div class="fb-modal" role="dialog" aria-modal="true" (click)="$event.stopPropagation()" style="display: grid; gap: 12px">
        <h3 style="margin: 0">Supprimer « {{ target.title }} » ?</h3>
        <p class="text">Ce document sera définitivement supprimé.</p>
        <div class="modal-actions">
          <button mat-stroked-button type="button" (click)="pendingDelete.set(null)">Annuler</button>
          <button mat-flat-button class="danger" type="button" (click)="confirmDelete(target)">Supprimer</button>
        </div>
      </div>
    </div>
  `,
})
export class ParentToolboxComponent implements OnInit {
  @Input() role: string | null = null;

  readonly dayLabels = DAY_LABELS;
  readonly formatMinutes = formatMinutes;

  readonly items = signal<ParentToolboxItem[]>([]);
  readonly children = signal<ChildOption[]>([]);
  readonly templates = signal<ToolboxTemplates | null>(null);
  readonly childFilter = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly draft = signal<Draft | null>(null);
  readonly pendingDelete = signal<ParentToolboxItem | null>(null);
  readonly errorMessage = signal('');
  readonly statusMessage = signal('');

  readonly visible = computed(() => (this.childFilter() ? this.items().filter((i) => i.child?._id === this.childFilter()) : this.items()));

  constructor(
    private readonly educationService: EducationService,
    private readonly familyService: FamilyDashboardService
  ) {}

  get isParent(): boolean {
    return this.role === 'parent';
  }

  ngOnInit(): void {
    this.load();
    if (this.isParent) {
      this.educationService.getToolboxTemplates().subscribe({ next: (r) => this.templates.set(r.templates) });
      this.familyService.getOverview().subscribe({
        next: (r) => this.children.set(r.children.map((c) => ({ id: c.child._id, firstName: c.child.firstName }))),
      });
    }
  }

  load(): void {
    this.educationService.getToolbox().subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.errorMessage.set(error?.error?.message || 'Impossible de charger la boîte à outils.');
      },
    });
  }

  slotsLabel(d: PlanDay): string {
    return d.slots.map((s) => `${s.start.replace(':', 'h')} – ${s.end.replace(':', 'h')}`).join(', ');
  }

  canValidate(item: ParentToolboxItem): boolean {
    if (item.itemType !== 'contract') return false;
    return this.isParent ? !item.parentValidatedAt : !item.childValidatedAt;
  }

  hasRule(d: Draft, rule: string): boolean {
    return d.rules.some((r) => r.rule === rule);
  }

  allowed(day: PlanDay): number {
    return slotMinutes(day);
  }

  addSlot(day: PlanDay): void {
    const last = day.slots[day.slots.length - 1];
    day.slots.push(last ? { start: last.end, end: last.end < '23:00' ? `${String(Number(last.end.slice(0, 2)) + 1).padStart(2, '0')}${last.end.slice(2)}` : '23:59' } : { start: '17:00', end: '18:00' });
    this.fitMax(day);
  }

  /** La durée maximale suit les horaires saisis tant que le parent ne l'a pas réduite. */
  fitMax(day: PlanDay): void {
    const allowed = slotMinutes(day);
    if (!day.slots.length || !day.maxMinutes || day.maxMinutes > allowed) day.maxMinutes = allowed;
  }

  useDefaultPlan(d: Draft): void {
    const plan = this.templates()?.defaultPlan;
    if (plan) d.days = plan.map((p) => ({ day: p.day, slots: p.slots.map((s) => ({ ...s })), maxMinutes: p.maxMinutes }));
  }

  newContract(): void {
    this.openDraft({ id: null, itemType: 'contract', title: 'Contrat numérique familial', childId: this.childFilter(), content: '', rules: [], days: [] });
  }

  newSchedule(): void {
    this.openDraft({ id: null, itemType: 'schedule', title: 'Planning des écrans', childId: this.childFilter(), content: '', rules: [], days: emptyWeek() });
  }

  edit(item: ParentToolboxItem): void {
    const week = emptyWeek();
    for (const d of item.days || []) week[d.day] = { day: d.day, slots: d.slots.map((s) => ({ ...s })), maxMinutes: d.maxMinutes };
    this.openDraft({
      id: item._id,
      itemType: item.itemType,
      title: item.title,
      childId: item.child?._id || '',
      content: item.content || '',
      rules: (item.rules || []).map((r) => ({ ...r })),
      days: week,
    });
  }

  private openDraft(draft: Draft): void {
    this.errorMessage.set('');
    this.statusMessage.set('');
    this.draft.set(draft);
  }

  closeDraft(): void {
    if (this.saving()) return;
    this.draft.set(null);
    this.errorMessage.set('');
  }

  save(d: Draft): void {
    const payload: ContractPayload | SchedulePayload =
      d.itemType === 'contract'
        ? { title: d.title, content: d.content, childId: d.childId || null, rules: d.rules.filter((r) => r.rule.trim() || r.engagement.trim()) }
        : { title: d.title, content: d.content, childId: d.childId || null, days: d.days.map((day) => ({ ...day, maxMinutes: day.slots.length ? Number(day.maxMinutes) || 0 : 0 })) };

    const request$ = d.id
      ? this.educationService.updateToolboxItem(d.id, payload)
      : d.itemType === 'contract'
        ? this.educationService.createContract(payload as ContractPayload)
        : this.educationService.createSchedule(payload as SchedulePayload);

    this.saving.set(true);
    this.errorMessage.set('');
    request$.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.draft.set(null);
        this.statusMessage.set(r.message);
        this.load();
      },
      error: (error) => {
        this.saving.set(false);
        this.errorMessage.set(error?.error?.message || 'Enregistrement impossible.');
      },
    });
  }

  validate(item: ParentToolboxItem): void {
    this.educationService.validateContract(item._id).subscribe({
      next: (r) => {
        this.statusMessage.set(r.item.fullyValidated ? 'Contrat validé par le parent et l’enfant.' : 'Validation enregistrée.');
        this.load();
      },
      error: (error) => this.errorMessage.set(error?.error?.message || 'Validation impossible.'),
    });
  }

  confirmDelete(item: ParentToolboxItem): void {
    this.educationService.deleteToolboxItem(item._id).subscribe({
      next: (r) => {
        this.pendingDelete.set(null);
        this.statusMessage.set(r.message);
        this.load();
      },
      error: (error) => {
        this.pendingDelete.set(null);
        this.errorMessage.set(error?.error?.message || 'Suppression impossible.');
      },
    });
  }
}
