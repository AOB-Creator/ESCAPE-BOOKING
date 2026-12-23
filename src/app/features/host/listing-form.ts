import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_GROUPS, AMENITY_LABELS, DACHA_TYPES, REGIONS } from '../../core/data/mock-data';
import { AmenityId, Dacha, DachaType, LatLng, RegionId } from '../../core/models';
import { COMMISSION } from '../../core/pricing';
import { AuthStore } from '../../core/state/auth.store';
import { HostStore } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { formatSum, uid } from '../../core/util/format';
import { AMENITY_ICONS, Icon } from '../../shared/icon';
import { compressImage } from '../../shared/image';
import { Stepper } from '../../shared/stepper';
import { DachaMap } from '../../shared/dacha-map';
import { REGION_CENTERS } from '../../core/geo';

const MIN_PHOTOS = 3;
const MAX_PHOTOS = 8;

interface Draft {
  name: string;
  region: RegionId;
  village: string;
  type: DachaType;
  maxGuests: number;
  bedrooms: number;
  beds: number;
  baths: number;
  areaM2: number;
  pricePerNight: number;
  weekendPrice: number;
  minNights: number;
  deposit: number;
  checkInTime: string;
  checkOutTime: string;
  amenities: AmenityId[];
  rulesText: string;
  description: string;
  photos: string[];
}

function emptyDraft(): Draft {
  return {
    name: '',
    region: 'chimyon',
    village: '',
    type: 'dacha',
    maxGuests: 8,
    bedrooms: 3,
    beds: 5,
    baths: 1,
    areaM2: 150,
    pricePerNight: 1_500_000,
    weekendPrice: 2_000_000,
    minNights: 1,
    deposit: 500_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['mangal', 'kitchen', 'parking'],
    rulesText: 'Baland musiqa 23:00 gacha\nChekish faqat hovlida',
    description: '',
    photos: [],
  };
}

/** Create / edit a dacha listing. New listings go to review. */
@Component({
  selector: 'app-listing-form',
  imports: [FormsModule, RouterLink, Icon, Stepper, DachaMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs page--narrow">
      <a class="back-link" routerLink="/host"><app-icon name="chevron-left" [size]="18" /> Kabinet</a>
      <header class="page-head">
        <h1 class="h1">{{ editing() ? 'E’lonni tahrirlash' : 'Dacha qo‘shish' }}</h1>
        <p class="muted">Ma’lumotlar to‘liq va rasmlar aniq bo‘lsa, mehmonlar tezroq bron qiladi.</p>
      </header>

      @if (missing()) {
        <div class="empty"><h2 class="h3">E’lon topilmadi</h2><a class="btn btn--primary" routerLink="/host">Kabinetga qaytish</a></div>
      } @else {
      <form class="lf" (ngSubmit)="submit()" (input)="touch()" (click)="touch()" novalidate>
        <section class="lf__card" aria-labelledby="lf-main">
          <h2 class="section__title" id="lf-main">Asosiy</h2>
          <label class="field">
            <span class="field__label field__label--sm">Nomi</span>
            <input class="input" name="name" [(ngModel)]="d.name" placeholder="Masalan: Chimyon Bog‘ Dachasi" maxlength="60" />
          </label>
          <fieldset class="field">
            <legend class="field__label field__label--sm">Turi</legend>
            <div class="chip-wrap" role="radiogroup" aria-label="Turi">
              @for (t of types; track t.id) {
                <button type="button" role="radio" class="chip chip--sm" [class.is-active]="d.type === t.id"
                  [attr.aria-checked]="d.type === t.id" (click)="d.type = t.id">{{ t.label }}</button>
              }
            </div>
          </fieldset>
        </section>

        <section class="lf__card" aria-labelledby="lf-place">
          <h2 class="section__title" id="lf-place">Joylashuv</h2>
          <fieldset class="field">
            <legend class="field__label field__label--sm">Hudud</legend>
            <div class="chip-wrap" role="radiogroup" aria-label="Hudud">
              @for (r of regions; track r.id) {
                <button type="button" role="radio" class="chip chip--sm" [class.is-active]="d.region === r.id"
                  [attr.aria-checked]="d.region === r.id" (click)="pickRegion(r.id)">{{ r.name }}</button>
              }
            </div>
          </fieldset>
          <label class="field">
            <span class="field__label field__label--sm">Qishloq / mahalla</span>
            <input class="input" name="village" [(ngModel)]="d.village" placeholder="Masalan: Yusufxona" maxlength="40" />
          </label>
          <div class="field">
            <span class="field__label field__label--sm">Xaritadagi joyi</span>
            <app-dacha-map #picker class="lf__map" mode="pick" [(point)]="loc" label="Dacha joyini belgilash xaritasi" />
            <div class="lf__map-row">
              <p class="meta">{{ loc() ? 'Belgilandi. Aniqlash uchun belgini suring.' : 'Xaritada dacha turgan joyni bosing.' }}</p>
              <button type="button" class="btn btn--outline btn--sm" (click)="locateMe()" [disabled]="locating()">
                <app-icon name="locate" [size]="16" /> {{ locating() ? 'Aniqlanmoqda…' : 'Hozirgi joyim' }}
              </button>
            </div>
          </div>
          <p class="meta">Mehmonlar faqat taxminiy hududni ko‘radi. Aniq manzil bron tasdiqlangan mehmonga ko‘rsatiladi.</p>
        </section>

        <section class="lf__card" aria-labelledby="lf-size">
          <h2 class="section__title" id="lf-size">Sig‘im</h2>
          <div class="lf__grid">
            <div class="field"><span class="field__label field__label--sm">Mehmonlar</span>
              <app-stepper label="Mehmonlar" [min]="1" [max]="40" [(value)]="d.maxGuests" /></div>
            <div class="field"><span class="field__label field__label--sm">Yotoqxonalar</span>
              <app-stepper label="Yotoqxonalar" [min]="1" [max]="15" [(value)]="d.bedrooms" /></div>
            <div class="field"><span class="field__label field__label--sm">Karavotlar</span>
              <app-stepper label="Karavotlar" [min]="1" [max]="30" [(value)]="d.beds" /></div>
            <div class="field"><span class="field__label field__label--sm">Hammomlar</span>
              <app-stepper label="Hammomlar" [min]="1" [max]="10" [(value)]="d.baths" /></div>
          </div>
          <label class="field lf__half">
            <span class="field__label field__label--sm">Maydoni, m²</span>
            <input class="input" name="area" type="number" min="10" max="5000" [(ngModel)]="d.areaM2" />
          </label>
        </section>

        <section class="lf__card" aria-labelledby="lf-price">
          <h2 class="section__title" id="lf-price">Narx</h2>
          <div class="lf__grid">
            <label class="field"><span class="field__label field__label--sm">Ish kunlari, 1 kecha</span>
              <input class="input" name="p1" inputmode="numeric" [value]="fmt(d.pricePerNight)" (change)="d.pricePerNight = money($event)" /></label>
            <label class="field"><span class="field__label field__label--sm">Juma va shanba, 1 kecha</span>
              <input class="input" name="p2" inputmode="numeric" [value]="fmt(d.weekendPrice)" (change)="d.weekendPrice = money($event)" /></label>
            <label class="field"><span class="field__label field__label--sm">Depozit (qaytariladi)</span>
              <input class="input" name="dep" inputmode="numeric" [value]="fmt(d.deposit)" (change)="d.deposit = money($event)" /></label>
            <div class="field"><span class="field__label field__label--sm">Eng kam muddat, kecha</span>
              <app-stepper label="Eng kam muddat" [min]="1" [max]="14" [(value)]="d.minNights" /></div>
          </div>
          <p class="meta">Har bir brondan 10% xizmat haqi olinadi. Ish kuni kechasi uchun sizga {{ fmt(payout()) }} tushadi.</p>
        </section>

        <section class="lf__card" aria-labelledby="lf-amen">
          <h2 class="section__title" id="lf-amen">Qulayliklar</h2>
          <p class="meta">Bor narsalarning hammasini belgilang: mehmonlar shu bo‘yicha qidiradi. Tanlandi: {{ d.amenities.length }}</p>
          @for (g of amenityGroups; track g.title) {
            <h3 class="lf__group">{{ g.title }}</h3>
            <div class="chip-wrap">
              @for (a of g.ids; track a) {
                @let on = d.amenities.includes(a);
                <button type="button" class="chip chip--sm" [class.is-active]="on" [attr.aria-pressed]="on" (click)="toggle(a)">
                  <app-icon [name]="icons[a]" [size]="16" /> {{ labels[a] }}
                </button>
              }
            </div>
          }
        </section>

        <section class="lf__card" aria-labelledby="lf-rules">
          <h2 class="section__title" id="lf-rules">Vaqt va qoidalar</h2>
          <div class="lf__grid">
            <label class="field"><span class="field__label field__label--sm">Kelish, dan</span>
              <input class="input" type="time" name="cin" [(ngModel)]="d.checkInTime" /></label>
            <label class="field"><span class="field__label field__label--sm">Ketish, gacha</span>
              <input class="input" type="time" name="cout" [(ngModel)]="d.checkOutTime" /></label>
          </div>
          <label class="field">
            <span class="field__label field__label--sm">Qoidalar (har biri yangi qatorda)</span>
            <textarea class="input lf__area" name="rules" rows="4" [(ngModel)]="d.rulesText"></textarea>
          </label>
        </section>

        <section class="lf__card" aria-labelledby="lf-photos">
          <h2 class="section__title" id="lf-photos">Rasmlar</h2>
          <p class="meta">Kamida {{ minPhotos }} ta, ko‘pi bilan {{ maxPhotos }} ta. Birinchi rasm muqova bo‘ladi: hovli yoki basseyn.</p>
          <ul class="lf__photos">
            @for (p of d.photos; track $index; let i = $index) {
              <li class="lf__photo">
                <img [src]="p" [alt]="'Rasm ' + (i + 1)" />
                @if (i === 0) { <span class="photo-tag">Muqova</span> }
                <span class="lf__photo-actions">
                  @if (i > 0) {
                    <button type="button" class="icon-btn" [attr.aria-label]="'Rasm ' + (i + 1) + 'ni muqova qilish'" (click)="cover(i)">
                      <app-icon name="star" [size]="16" />
                    </button>
                  }
                  <button type="button" class="icon-btn" [attr.aria-label]="'Rasm ' + (i + 1) + 'ni o‘chirish'" (click)="removePhoto(i)">
                    <app-icon name="x" [size]="16" />
                  </button>
                </span>
              </li>
            }
            @if (d.photos.length < maxPhotos) {
              <li>
                <label class="lf__add">
                  <input type="file" accept="image/*" multiple class="visually-hidden" (change)="addPhotos($event)" />
                  <app-icon name="plus" [size]="22" />
                  <span>{{ uploading() ? 'Yuklanmoqda…' : 'Rasm qo‘shish' }}</span>
                </label>
              </li>
            }
          </ul>
        </section>

        <section class="lf__card" aria-labelledby="lf-desc">
          <h2 class="section__title" id="lf-desc">Tavsif</h2>
          <label class="field">
            <span class="visually-hidden">Tavsif</span>
            <textarea class="input lf__area" name="desc" rows="5" maxlength="800" [(ngModel)]="d.description"
              placeholder="Dacha nimasi bilan yaxshi: manzara, basseyn o‘lchami, yaqin joylar, yo‘l…"></textarea>
          </label>
          <p class="meta">{{ d.description.length }}/800</p>
        </section>

        @if (tried() && problems().length) {
          <ul class="lf__problems" role="alert">
            @for (p of problems(); track p) { <li>{{ p }}</li> }
          </ul>
        }
        @if (needsOffer()) {
          <label class="consent lf__offer">
            <input type="checkbox" name="offer" [ngModel]="offer()" (ngModelChange)="offer.set($event)" />
            <span>
              <a routerLink="/legal/host-offer" target="_blank">Uy egalari uchun oferta</a>ni qabul qilaman:
              Escape mehmonlardan to‘lovni mening nomimdan qabul qiladi, {{ pct }}% xizmat haqini ushlab,
              qolganini mehmon kelgach menga o‘tkazadi.
            </span>
          </label>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        <div class="lf__actions">
          <a class="btn btn--outline" routerLink="/host">Bekor qilish</a>
          <button type="submit" class="btn btn--primary" [disabled]="busy() || (needsOffer() && !offer())">
            {{ busy() ? 'Saqlanmoqda…' : !editing() ? 'Tekshiruvga yuborish' : existing()?.status === 'rejected' ? 'Qayta yuborish' : 'Saqlash' }}
          </button>
        </div>
      </form>
      }
    </main>
  `,
  styles: `
    .page-head .muted { margin: 6px 0 0; }
    .lf__offer { margin-top: 4px; }
    .lf { display: flex; flex-direction: column; gap: 14px; margin-top: 18px; }
    .lf__card { background: var(--surface); border-radius: var(--r-card); padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .lf__card .section__title, .lf__card .meta { margin: 0; }
    .lf__grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .lf__half { max-width: calc(50% - 6px); }
    .lf__area { height: auto; min-height: 96px; padding: 12px 18px; border-radius: 22px; resize: vertical; line-height: 1.45; }
    .lf__map { height: 280px; margin-top: 4px; }
    .lf__map-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; }
    .lf__map-row .btn { flex-shrink: 0; }
    .lf__photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .lf__photo { position: relative; aspect-ratio: 1; border-radius: var(--r-thumb); overflow: hidden; background: var(--soft); }
    .lf__photo img { width: 100%; height: 100%; object-fit: cover; }
    .lf__photo .photo-tag { top: 6px; left: 6px; font-size: 11.5px; padding: 2px 8px; }
    .lf__photo-actions { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 6px; z-index: 2; }
    .lf__photo-actions .icon-btn { width: 32px; height: 32px; }
    .lf__add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; aspect-ratio: 1;
      border: 1.5px dashed var(--border); border-radius: var(--r-thumb); color: var(--muted); font-size: 13px; cursor: pointer; text-align: center; }
    .lf__add:focus-within { outline: 2px solid var(--focus); outline-offset: 2px; }
    .lf__problems { margin: 0; padding: 14px 18px 14px 34px; list-style: disc; border-radius: 22px; background: var(--surface);
      color: var(--accent); display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
    .lf__actions { display: flex; gap: 10px; }
    .lf__actions .btn { flex: 1; }
    @media (min-width: 960px) {
      .lf__card { padding: 24px; }
      .lf__photos { grid-template-columns: repeat(4, 1fr); }
      .lf__actions { justify-content: flex-end; }
      .lf__actions .btn { flex: 0 0 auto; }
    }
  `,
})
export class ListingForm {
  /** Route param; absent when creating. */
  readonly id = input<string>();
  private host = inject(HostStore);
  private auth = inject(AuthStore);
  /** The agency offer is accepted once, with the first listing. */
  protected needsOffer = computed(() => !this.editing() && !this.auth.user()?.hostTermsAccepted);
  protected offer = signal(false);
  protected readonly pct = COMMISSION * 100;
  private toast = inject(ToastStore);
  private router = inject(Router);

  protected readonly types = DACHA_TYPES.filter((t) => t.id !== 'all') as { id: DachaType; label: string }[];
  protected readonly regions = REGIONS;
  protected readonly amenityGroups = AMENITY_GROUPS;
  protected readonly labels = AMENITY_LABELS;
  protected readonly icons = AMENITY_ICONS;
  protected readonly minPhotos = MIN_PHOTOS;
  protected readonly maxPhotos = MAX_PHOTOS;

  protected editing = computed(() => !!this.id());
  protected existing = computed(() => (this.id() ? this.host.byId(this.id()!) : undefined));
  protected missing = computed(() => this.editing() && this.host.loaded() && !this.existing());
  protected d: Draft = emptyDraft();
  protected loc = signal<LatLng | null>(null);
  protected locating = signal(false);
  private picker = viewChild<DachaMap>('picker');
  /** Bumped on every edit so computed values re-read the plain draft object. */
  private rev = signal(0);
  protected busy = signal(false);
  protected uploading = signal(false);
  protected tried = signal(false);
  protected error = signal('');
  private filledFrom: string | null = null;

  protected payout = computed(() => (this.rev(), Math.round(this.d.pricePerNight * 0.9)));
  protected problems = computed(() => {
    this.rev();
    const d = this.d;
    const out: string[] = [];
    if (d.name.trim().length < 3) out.push('Dacha nomini yozing');
    if (d.village.trim().length < 2) out.push('Qishloq yoki mahallani yozing');
    if (!this.loc()) out.push('Xaritada dacha joyini belgilang');
    if (d.pricePerNight < 100_000) out.push('Ish kuni narxini kiriting (kamida 100 000 so‘m)');
    if (d.weekendPrice < d.pricePerNight) out.push('Dam olish kuni narxi ish kuni narxidan kam bo‘lmasin');
    if (d.photos.length < MIN_PHOTOS) out.push(`Kamida ${MIN_PHOTOS} ta rasm yuklang`);
    if (d.description.trim().length < 40) out.push('Tavsifni kamida 40 belgi qilib yozing');
    return out;
  });

  constructor() {
    effect(() => {
      const e = this.existing();
      if (e) untracked(() => this.fillFromExisting());
    });
  }

  /** Any input or click inside the form may have changed the plain draft object. */
  touch() {
    queueMicrotask(() => this.rev.update((n) => n + 1));
  }

  /** Copies an existing listing into the draft once it is loaded. */
  private fillFromExisting() {
    const e = this.existing();
    if (!e || this.filledFrom === e.id) return;
    this.filledFrom = e.id;
    this.rev.update((n) => n + 1);
    this.loc.set(e.location ?? null);
    this.d = {
      name: e.name,
      region: e.region,
      village: e.village,
      type: e.type,
      maxGuests: e.maxGuests,
      bedrooms: e.bedrooms,
      beds: e.beds,
      baths: e.baths,
      areaM2: e.areaM2,
      pricePerNight: e.pricePerNight,
      weekendPrice: e.weekendPrice,
      minNights: e.minNights,
      deposit: e.deposit,
      checkInTime: e.checkInTime,
      checkOutTime: e.checkOutTime,
      amenities: [...e.amenities],
      rulesText: e.rules.join('\n'),
      description: e.description,
      photos: [...e.photos],
    };
  }

  pickRegion(id: RegionId) {
    this.d.region = id;
    if (!this.loc()) this.picker()?.centerOn(REGION_CENTERS[id], 12);
  }

  locateMe() {
    if (!navigator.geolocation) {
      this.toast.show('Brauzer joylashuvni aniqlay olmaydi');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        this.locating.set(false);
        this.loc.set({ lat: Math.round(p.coords.latitude * 1e4) / 1e4, lng: Math.round(p.coords.longitude * 1e4) / 1e4 });
      },
      () => {
        this.locating.set(false);
        this.toast.show('Joylashuvni aniqlab bo‘lmadi. Xaritada qo‘lda belgilang');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  fmt(v: number) {
    return formatSum(v);
  }

  money(e: Event): number {
    const el = e.target as HTMLInputElement;
    const v = Math.min(50_000_000, Number(el.value.replace(/\D/g, '')) || 0);
    el.value = formatSum(v);
    this.rev.update((n) => n + 1);
    return v;
  }

  toggle(a: AmenityId) {
    const list = this.d.amenities;
    this.d.amenities = list.includes(a) ? list.filter((x) => x !== a) : [...list, a];
  }

  cover(i: number) {
    const p = [...this.d.photos];
    const [img] = p.splice(i, 1);
    this.d.photos = [img, ...p];
    this.rev.update((n) => n + 1);
  }

  removePhoto(i: number) {
    this.d.photos = this.d.photos.filter((_, j) => j !== i);
    this.rev.update((n) => n + 1);
  }

  async addPhotos(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).slice(0, MAX_PHOTOS - this.d.photos.length);
    input.value = '';
    if (!files.length) return;
    this.uploading.set(true);
    try {
      const urls = await Promise.all(files.map(async (f) => this.host.uploadPhoto(await compressImage(f))));
      this.d.photos = [...this.d.photos, ...urls];
    } catch (err) {
      this.toast.show((err as Error).message);
    }
    this.uploading.set(false);
    this.rev.update((n) => n + 1);
  }

  async submit() {
    this.rev.update((n) => n + 1);
    this.tried.set(true);
    this.error.set('');
    if (this.problems().length) return;
    const user = this.auth.user()!;
    const d = this.d;
    const prev = this.existing();
    const dacha: Dacha = {
      id: prev?.id ?? uid('h_'),
      name: d.name.trim(),
      region: d.region,
      village: d.village.trim(),
      type: d.type,
      verified: prev?.verified ?? false,
      rating: prev?.rating ?? 0,
      reviewsCount: prev?.reviewsCount ?? 0,
      ratings: prev?.ratings ?? { communication: 0, cleanliness: 0, location: 0, value: 0 },
      description: d.description.trim(),
      photos: d.photos,
      photosTotal: d.photos.length,
      ...(this.loc() ? { location: this.loc()! } : {}),
      maxGuests: d.maxGuests,
      bedrooms: d.bedrooms,
      beds: d.beds,
      baths: d.baths,
      areaM2: Math.max(10, Number(d.areaM2) || 10),
      pricePerNight: d.pricePerNight,
      weekendPrice: d.weekendPrice,
      minNights: d.minNights,
      deposit: d.deposit,
      checkInTime: d.checkInTime || '14:00',
      checkOutTime: d.checkOutTime || '12:00',
      amenities: d.amenities,
      rules: d.rulesText.split('\n').map((r) => r.trim()).filter(Boolean),
      host: prev?.host ?? { name: user.name, since: new Date().getFullYear(), verified: false, responseMins: 30 },
      ownerId: user.id,
      status: prev?.status ?? 'review',
      createdAt: prev?.createdAt ?? new Date().toISOString(),
    };
    this.busy.set(true);
    try {
      await this.host.save(dacha, !prev, this.needsOffer() && this.offer());
      this.toast.show(
        !prev ? 'E’lon tekshiruvga yuborildi' : prev.status === 'rejected' ? 'E’lon qayta tekshiruvga yuborildi' : 'O‘zgarishlar saqlandi',
      );
      this.router.navigateByUrl('/host');
    } catch (err) {
      this.error.set((err as Error).message);
    }
    this.busy.set(false);
  }
}
