import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { REGIONS, REGION_NAMES } from '../core/data/mock-data';
import { Dacha } from '../core/models';
import { DachaStore, fold } from '../core/state/dacha.store';
import { Icon, IconName } from './icon';
import { PhotoPipe, SumPipe } from './pipes';

const RECENT_KEY = 'escape.recentPlaces';
const RECENT_MAX = 4;

interface Option {
  id: string;
  kind: 'any' | 'recent' | 'region' | 'village' | 'dacha' | 'map';
  title: string;
  sub: string;
  /** What goes into the search field. */
  query: string;
  photo?: string;
  icon?: IconName;
  dacha?: Dacha;
}

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/**
 * Suggestions for the "Qayerga" field: regions, villages and dachas that
 * match what was typed (apostrophes and case ignored), recent searches,
 * and the map. The field itself stays with the parent, which forwards
 * arrow keys and Enter through `key()`.
 */
@Component({
  selector: 'app-place-picker',
  imports: [Icon, PhotoPipe, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (g of groups(); track g.title) {
      <p class="pp__group">{{ g.title }}</p>
      @for (o of g.items; track o.id) {
        <button type="button" role="option" class="pp__opt" [id]="listId() + '-' + o.id" tabindex="-1"
          [class.is-active]="active() === o.id" [attr.aria-selected]="active() === o.id"
          (mouseenter)="activeId.set(o.id)" (mousedown)="$event.preventDefault()" (click)="choose(o)">
          @if (o.photo) {
            <img class="pp__img" [class.pp__img--dacha]="o.kind === 'dacha'" [src]="o.photo | photo: 120" alt="" />
          } @else {
            <span class="pp__ico" [class.pp__ico--map]="o.kind === 'map'"><app-icon [name]="o.icon ?? 'map-pin'" [size]="18" /></span>
          }
          <span class="pp__text">
            <span class="pp__title">@for (part of mark(o.title); track $index) {@if (part.hit) {<mark>{{ part.t }}</mark>} @else {<span>{{ part.t }}</span>}}</span>
            <span class="pp__sub">{{ o.sub }}</span>
          </span>
          @if (o.dacha; as d) {
            <span class="pp__price">{{ d.pricePerNight | sum }}</span>
          } @else if (o.kind === 'recent') {
            <span class="pp__x" role="button" aria-label="O‘chirish" (click)="forget($event, o.query)"><app-icon name="x" [size]="14" /></span>
          } @else if (o.kind !== 'map' && o.query && o.query === current()) {
            <app-icon name="check" [size]="18" />
          }
        </button>
      }
    } @empty {
      <div class="pp__empty">
        <p><strong>“{{ query() }}”</strong> bo‘yicha hech narsa topilmadi</p>
        <p class="meta">Hudud nomini yozing: Chimyon, Chorvoq, Zomin…</p>
      </div>
    }
  `,
  styles: `
    :host { display: block; text-align: left; }
    .pp__group { margin: 10px 10px 4px; font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .pp__group:first-child { margin-top: 2px; }
    .pp__opt { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 10px; border: 0; border-radius: 14px;
      background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .pp__opt.is-active { background: var(--soft); }
    .pp__img { width: 48px; height: 48px; border-radius: 12px; object-fit: cover; background: var(--soft); flex: none; }
    .pp__img--dacha { width: 56px; height: 44px; border-radius: 10px; }
    .pp__ico { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 12px; background: var(--soft); flex: none; }
    .pp__ico--map { background: var(--ink); color: var(--on-ink); }
    .pp__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .pp__title { font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pp__title mark { background: none; color: inherit; font-weight: 700; }
    .pp__sub { font-size: 12.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pp__price { font-size: 13px; color: var(--muted); white-space: nowrap; }
    .pp__x { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; color: var(--muted); }
    .pp__x:hover { background: var(--border); color: var(--text); }
    @media (max-width: 479.98px) { .pp__price { display: none; } }
    .pp__empty { padding: 18px 10px; text-align: center; }
    .pp__empty p { margin: 0 0 4px; }
  `,
})
export class PlacePicker {
  private store = inject(DachaStore);
  private router = inject(Router);

  readonly query = input('');
  /** The value currently applied (gets a tick). */
  readonly current = input('');
  readonly listId = input('pp');
  /** Hide the map row (e.g. already on the map). */
  readonly showMap = input(true);
  /** A place was chosen: put it in the field. */
  readonly picked = output<string>();
  /** The picker navigated away (a dacha or the map). */
  readonly left = output<void>();

  private recent = signal(readRecent());
  protected activeId = signal<string | null>(null);

  protected groups = computed(() => {
    const q = fold(this.query().trim());
    const all = this.store.dachas();
    const count = (id: string) => all.filter((d) => d.region === id).length;
    const regionOpt = (r: (typeof REGIONS)[number]): Option => ({
      id: 'r-' + r.id, kind: 'region', title: r.name, sub: `${count(r.id)} ta dacha · Toshkentdan ${r.fromTashkentKm} km`, query: r.name, photo: r.photo,
    });

    if (!q) {
      const out: { title: string; items: Option[] }[] = [];
      const top: Option[] = [{ id: 'any', kind: 'any', title: 'Istalgan joy', sub: `Barcha ${all.length} ta dacha`, query: '', icon: 'sparkles' }];
      if (this.showMap()) top.push({ id: 'map', kind: 'map', title: 'Xaritada tanlash', sub: 'Yo‘l, tog‘ va suvga yaqinligini ko‘ring', query: '', icon: 'map' });
      out.push({ title: 'Tezkor', items: top });
      const rec = this.recent().map((r, i): Option => ({ id: 'h-' + i, kind: 'recent', title: r, sub: 'Yaqinda qidirilgan', query: r, icon: 'clock' }));
      if (rec.length) out.push({ title: 'So‘nggi qidiruvlar', items: rec });
      out.push({ title: 'Mashhur yo‘nalishlar', items: [...REGIONS].sort((a, b) => count(b.id) - count(a.id)).map(regionOpt) });
      return out;
    }

    const words = q.split(/[\s,]+/).filter(Boolean);
    const hit = (s: string) => words.every((w) => fold(s).includes(w));
    const regions = REGIONS.filter((r) => hit(r.name)).map(regionOpt);
    const villages = new Map<string, Dacha[]>();
    for (const d of all) {
      if (fold(d.village) === fold(REGION_NAMES[d.region])) continue;
      if (hit(`${d.village} ${REGION_NAMES[d.region]}`)) villages.set(d.village, [...(villages.get(d.village) ?? []), d]);
    }
    const villageOpts = [...villages].slice(0, 4).map(([v, list]): Option => ({
      id: 'v-' + v, kind: 'village', title: v, sub: `${REGION_NAMES[list[0].region]} · ${list.length} ta dacha`, query: v, icon: 'map-pin',
    }));
    const dachas = all
      .filter((d) => hit(`${d.name} ${d.village} ${REGION_NAMES[d.region]}`))
      .sort((a, b) => Number(hit(b.name)) - Number(hit(a.name)) || b.rating - a.rating)
      .slice(0, 4)
      .map((d): Option => ({
        id: 'd-' + d.id, kind: 'dacha', title: d.name, sub: `${fold(d.village) === fold(REGION_NAMES[d.region]) ? d.village : `${d.village}, ${REGION_NAMES[d.region]}`} · ${d.maxGuests} kishigacha · ★ ${d.rating.toFixed(1)}`,
        query: d.name, photo: d.photos[0], dacha: d,
      }));
    const out: { title: string; items: Option[] }[] = [];
    if (regions.length || villageOpts.length) out.push({ title: 'Joylar', items: [...regions, ...villageOpts] });
    if (dachas.length) out.push({ title: 'Dachalar', items: dachas });
    return out;
  });

  private flat = computed(() => this.groups().flatMap((g) => g.items));
  /** The highlighted option; falls back to the first one while typing. */
  protected active = computed(() => {
    const list = this.flat();
    const id = this.activeId();
    if (id && list.some((o) => o.id === id)) return id;
    return this.query().trim() ? (list[0]?.id ?? null) : null;
  });
  readonly activeDomId = computed(() => (this.active() ? `${this.listId()}-${this.active()}` : null));

  /** Arrow keys and Enter from the field. Returns true when handled. */
  key(e: KeyboardEvent): boolean {
    const list = this.flat();
    if (!list.length) return false;
    const i = list.findIndex((o) => o.id === this.active());
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const next = e.key === 'ArrowDown' ? (i + 1) % list.length : (i <= 0 ? list.length : i) - 1;
      this.activeId.set(list[next].id);
      document.getElementById(`${this.listId()}-${list[next].id}`)?.scrollIntoView({ block: 'nearest' });
      e.preventDefault();
      return true;
    }
    if (e.key === 'Enter' && i >= 0) {
      e.preventDefault();
      this.choose(list[i]);
      return true;
    }
    return false;
  }

  protected choose(o: Option) {
    if (o.kind === 'dacha' && o.dacha) {
      this.remember(o.dacha.name);
      this.left.emit();
      this.router.navigate(['/dacha', o.dacha.id]);
      return;
    }
    if (o.kind === 'map') {
      this.store.search({ ...this.store.criteria(), query: '' });
      this.left.emit();
      this.router.navigate(['/results'], { queryParams: { view: 'map' } });
      return;
    }
    if (o.query) this.remember(o.query);
    this.activeId.set(null);
    this.picked.emit(o.query);
  }

  /** Splits a title into plain and matched parts for bolding. */
  protected mark(title: string): { t: string; hit: boolean }[] {
    const words = fold(this.query().trim()).split(/[\s,]+/).filter(Boolean);
    if (!words.length) return [{ t: title, hit: false }];
    // Map folded positions back to the title (folding only drops apostrophes).
    const keep: number[] = [];
    let folded = '';
    for (let i = 0; i < title.length; i++) {
      const f = fold(title[i]);
      if (f) { folded += f; keep.push(i); }
    }
    const on = new Array(title.length).fill(false);
    for (const w of words) {
      const at = folded.indexOf(w);
      if (at < 0) continue;
      for (let k = at; k < at + w.length; k++) on[keep[k]] = true;
    }
    const parts: { t: string; hit: boolean }[] = [];
    for (let i = 0; i < title.length; i++) {
      const h = on[i] || (i > 0 && !fold(title[i]) && on[i - 1] && on[i + 1]);
      const last = parts.at(-1);
      if (last && last.hit === h) last.t += title[i];
      else parts.push({ t: title[i], hit: h });
    }
    return parts;
  }

  private remember(q: string) {
    const list = [q, ...this.recent().filter((x) => fold(x) !== fold(q))].slice(0, RECENT_MAX);
    this.recent.set(list);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* storage full or off */ }
  }

  protected forget(e: Event, q: string) {
    e.stopPropagation();
    const list = this.recent().filter((x) => x !== q);
    this.recent.set(list);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  }
}
