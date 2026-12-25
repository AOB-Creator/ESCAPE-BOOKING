import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_GROUPS, AMENITY_LABELS, DACHA_TYPES, REGIONS, REGION_NAMES } from '../../core/data/mock-data';
import { DEFAULT_HOUSE_RULES, GUEST_TYPES, GUEST_TYPE_IDS, GuestType, HOUSE_RULES, HouseRules } from '../../core/guest-types';
import { Toggle } from '../../shared/toggle';
import { MAX_CONTACT_PHONES, MIN_CONTACT_PHONES, cleanPhones, normalizeUzPhone } from '../../core/contacts';
import { AmenityId, Dacha, DachaType, LatLng, RegionId } from '../../core/models';
import { AuthStore } from '../../core/state/auth.store';
import { HostStore } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { formatPhone, formatSum, uid } from '../../core/util/format';
import { AMENITY_ICONS, Icon } from '../../shared/icon';
import { compressImage } from '../../shared/image';
import { Stepper } from '../../shared/stepper';
import { DachaMap } from '../../shared/dacha-map';
import { REGION_CENTERS } from '../../core/geo';

const MIN_PHOTOS = 3;
const MAX_PHOTOS = 20;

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
  phones: string[];
  guestTypes: GuestType[];
  houseRules: HouseRules;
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
    phones: ['', ''],
    guestTypes: ['family'],
    houseRules: { ...DEFAULT_HOUSE_RULES },
  };
}

/** Create / edit a dacha listing. New listings go to review. */
@Component({
  selector: 'app-listing-form',
  imports: [FormsModule, RouterLink, Icon, Stepper, DachaMap, Toggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs lf-page">
      <a class="back-link" routerLink="/host" [queryParams]="{ tab: 'listings' }"><app-icon name="chevron-left" [size]="18" /> Dachalarim</a>
      <header class="page-head lf-page__head">
        <div>
          <h1 class="h1">{{ editing() ? 'E’lonni tahrirlash' : 'Dacha qo‘shish' }}</h1>
          <p class="muted">Ma’lumotlar to‘liq va rasmlar aniq bo‘lsa, mehmonlar tezroq bron qiladi.</p>
        </div>
        <div class="lf-progress" [attr.aria-label]="'Tayyor: ' + progress() + '%'">
          <span class="lf-progress__label"><strong>{{ progress() }}%</strong> tayyor</span>
          <span class="lf-progress__track"><span [style.width.%]="progress()"></span></span>
        </div>
      </header>

      @if (missing()) {
        <div class="empty"><h2 class="h3">E’lon topilmadi</h2><a class="btn btn--primary" routerLink="/host">Kabinetga qaytish</a></div>
      } @else {
      <div class="lf-layout">
        <nav class="lf-nav" aria-label="Bo‘limlar">
          <ol>
            @for (s of steps(); track s.id; let i = $index) {
              <li>
                <button type="button" class="lf-nav__item" [class.is-done]="s.done" (click)="goTo(s.id)">
                  <span class="lf-nav__num">@if (s.done) { <app-icon name="check" [size]="14" /> } @else { {{ i + 1 }} }</span>
                  <span>{{ s.title }}</span>
                </button>
              </li>
            }
          </ol>
        </nav>

      <form id="lf" class="lf" (ngSubmit)="submit()" (input)="touch()" (click)="touch()" novalidate>
        <section class="lf__card" id="lf-main" aria-labelledby="lf-main-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().main">@if (done().main) { <app-icon name="check" [size]="16" /> } @else { 1 }</span>
            <div><h2 class="section__title" id="lf-main-h">Asosiy</h2><p class="meta">Nomi va turi — qidiruvda birinchi ko‘rinadigan narsa</p></div>
          </header>
          <div class="lf__row">
            <label class="field lf__grow">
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
          </div>
        </section>

        <section class="lf__card" id="lf-place" aria-labelledby="lf-place-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().place">@if (done().place) { <app-icon name="check" [size]="16" /> } @else { 2 }</span>
            <div><h2 class="section__title" id="lf-place-h">Joylashuv</h2><p class="meta">Mehmonlar taxminiy hududni ko‘radi, aniq manzil faqat to‘lovdan keyin ochiladi</p></div>
          </header>
          <div class="lf__place">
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
          </div>
          <div class="field">
            <span class="field__label field__label--sm">Xaritadagi joyi</span>
            <app-dacha-map #picker class="lf__map" mode="pick" [(point)]="loc" label="Dacha joyini belgilash xaritasi" />
            <div class="lf__map-row">
              <p class="meta">
                <app-icon [name]="loc() ? 'check' : 'map-pin'" [size]="15" />
                {{ loc() ? 'Belgilandi. Aniqlash uchun belgini suring.' : 'Xaritada dacha turgan joyni bosing.' }}
              </p>
              <button type="button" class="btn btn--outline btn--sm" (click)="locateMe()" [disabled]="locating()">
                <app-icon name="locate" [size]="16" /> {{ locating() ? 'Aniqlanmoqda…' : 'Hozirgi joyim' }}
              </button>
            </div>
          </div>
        </section>

        <section class="lf__card" id="lf-photos" aria-labelledby="lf-photos-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().photos">@if (done().photos) { <app-icon name="check" [size]="16" /> } @else { 3 }</span>
            <div><h2 class="section__title" id="lf-photos-h">Rasmlar</h2>
              <p class="meta">Kamida {{ minPhotos }} ta, ko‘pi bilan {{ maxPhotos }} ta. Birinchisi muqova: hovli yoki basseyn. Yuklandi: {{ d.photos.length }}/{{ maxPhotos }}</p></div>
          </header>
          <ul class="lf__photos">
            @for (p of d.photos; track $index; let i = $index) {
              <li class="lf__photo" [class.lf__photo--cover]="i === 0">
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
              <li [class.lf__photo--cover]="!d.photos.length">
                <label class="lf__add">
                  <input type="file" accept="image/*" multiple class="visually-hidden" (change)="addPhotos($event)" />
                  <span class="lf__add-icon"><app-icon name="plus" [size]="22" /></span>
                  <strong>{{ uploading() ? 'Yuklanmoqda…' : 'Rasm qo‘shish' }}</strong>
                  @if (!d.photos.length) { <span class="meta">JPG, PNG yoki WEBP · bir nechtasini birdan tanlash mumkin</span> }
                </label>
              </li>
            }
          </ul>
        </section>

        <section class="lf__card" id="lf-size" aria-labelledby="lf-size-h">
          <header class="lf__head">
            <span class="lf__num is-done"><app-icon name="check" [size]="16" /></span>
            <div><h2 class="section__title" id="lf-size-h">Sig‘im</h2><p class="meta">Necha kishiga mo‘ljallangan va qancha joy bor</p></div>
          </header>
          <div class="lf__grid lf__grid--5">
            <div class="field"><span class="field__label field__label--sm">Mehmonlar</span>
              <app-stepper label="Mehmonlar" [min]="1" [max]="40" [(value)]="d.maxGuests" /></div>
            <div class="field"><span class="field__label field__label--sm">Yotoqxonalar</span>
              <app-stepper label="Yotoqxonalar" [min]="1" [max]="15" [(value)]="d.bedrooms" /></div>
            <div class="field"><span class="field__label field__label--sm">Karavotlar</span>
              <app-stepper label="Karavotlar" [min]="1" [max]="30" [(value)]="d.beds" /></div>
            <div class="field"><span class="field__label field__label--sm">Hammomlar</span>
              <app-stepper label="Hammomlar" [min]="1" [max]="10" [(value)]="d.baths" /></div>
            <label class="field">
              <span class="field__label field__label--sm">Maydoni, m²</span>
              <input class="input" name="area" type="number" min="10" max="5000" [(ngModel)]="d.areaM2" />
            </label>
          </div>
        </section>

        <section class="lf__card" id="lf-price" aria-labelledby="lf-price-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().price">@if (done().price) { <app-icon name="check" [size]="16" /> } @else { 5 }</span>
            <div><h2 class="section__title" id="lf-price-h">Narx</h2><p class="meta">So‘mda, bir kecha uchun</p></div>
          </header>
          <div class="lf__grid lf__grid--4">
            <label class="field"><span class="field__label field__label--sm">Ish kunlari</span>
              <input class="input" name="p1" inputmode="numeric" [value]="fmt(d.pricePerNight)" (change)="d.pricePerNight = money($event)" /></label>
            <label class="field"><span class="field__label field__label--sm">Juma va shanba</span>
              <input class="input" name="p2" inputmode="numeric" [value]="fmt(d.weekendPrice)" (change)="d.weekendPrice = money($event)" /></label>
            <label class="field"><span class="field__label field__label--sm">Depozit (qaytariladi)</span>
              <input class="input" name="dep" inputmode="numeric" [value]="fmt(d.deposit)" (change)="d.deposit = money($event)" /></label>
            <div class="field"><span class="field__label field__label--sm">Eng kam muddat, kecha</span>
              <app-stepper label="Eng kam muddat" [min]="1" [max]="14" [(value)]="d.minNights" /></div>
          </div>
          <div class="lf__payout">
            <div><span class="meta">Mehmon to‘laydi</span><strong>{{ fmt(d.pricePerNight) }}</strong></div>
            <div><span class="meta">Xizmat haqi {{ host.pct() }}%</span><strong>−{{ fmt(d.pricePerNight - payout()) }}</strong></div>
            <div class="lf__payout-total"><span class="meta">Sizga tushadi</span><strong>{{ fmt(payout()) }}</strong></div>
          </div>
        </section>

        <section class="lf__card" id="lf-amen" aria-labelledby="lf-amen-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().amen">@if (done().amen) { <app-icon name="check" [size]="16" /> } @else { 6 }</span>
            <div><h2 class="section__title" id="lf-amen-h">Qulayliklar</h2><p class="meta">Bor narsalarning hammasini belgilang: mehmonlar shu bo‘yicha qidiradi. Tanlandi: {{ d.amenities.length }}</p></div>
          </header>
          <div class="lf__amen">
            @for (g of amenityGroups; track g.title) {
              <div>
                <h3 class="lf__group">{{ g.title }}</h3>
                <div class="chip-wrap">
                  @for (a of g.ids; track a) {
                    @let on = d.amenities.includes(a);
                    <button type="button" class="chip chip--sm" [class.is-active]="on" [attr.aria-pressed]="on" (click)="toggle(a)">
                      <app-icon [name]="icons[a]" [size]="16" /> {{ labels[a] }}
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </section>

        <section class="lf__card" id="lf-desc" aria-labelledby="lf-desc-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().desc">@if (done().desc) { <app-icon name="check" [size]="16" /> } @else { 7 }</span>
            <div><h2 class="section__title" id="lf-desc-h">Tavsif</h2><p class="meta">Dacha nimasi bilan yaxshi — kamida 40 belgi</p></div>
          </header>
          <label class="field">
            <span class="visually-hidden">Tavsif</span>
            <textarea class="input lf__area" name="desc" rows="6" maxlength="800" [(ngModel)]="d.description"
              placeholder="Manzara, basseyn o‘lchami, yaqin joylar, yo‘l, nima bilan mehmon qilasiz…"></textarea>
          </label>
          <p class="meta lf__count">{{ d.description.length }}/800</p>
        </section>

        <section class="lf__card" id="lf-contact" aria-labelledby="lf-contact-h">
          <header class="lf__head">
            <span class="lf__num" [class.is-done]="done().contact">@if (done().contact) { <app-icon name="check" [size]="16" /> } @else { 8 }</span>
            <div><h2 class="section__title" id="lf-contact-h">Bog‘lanish uchun telefonlar</h2>
              <p class="meta">Kamida {{ minPhones }} ta: sizniki va zaxira (qorovul yoki oila a’zosi). Faqat Escape va to‘lagan mehmon ko‘radi</p></div>
          </header>
          <div class="lf-phones">
            @for (p of d.phones; track $index; let i = $index) {
              <label class="field lf-phones__item">
                <span class="field__label field__label--sm">{{ i === 0 ? 'Asosiy raqam' : i === 1 ? 'Zaxira raqam' : 'Qo‘shimcha raqam' }}</span>
                <span class="lf-phones__row">
                  <input class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67" [name]="'phone' + i"
                    [(ngModel)]="d.phones[i]" [class.is-bad]="tried() && d.phones[i].trim() && !validPhone(d.phones[i])" />
                  @if (i >= minPhones) {
                    <button type="button" class="icon-btn" aria-label="Raqamni olib tashlash" (click)="removePhone(i)"><app-icon name="x" [size]="16" /></button>
                  }
                </span>
              </label>
            }
          </div>
          @if (d.phones.length < maxPhones) {
            <button type="button" class="link-btn lf-phones__add" (click)="addPhone()"><app-icon name="plus" [size]="16" /> Yana raqam qo‘shish</button>
          }
        </section>

        <section class="lf__card" id="lf-rules" aria-labelledby="lf-rules-h">
          <header class="lf__head">
            <span class="lf__num is-done"><app-icon name="check" [size]="16" /></span>
            <div><h2 class="section__title" id="lf-rules-h">Vaqt va qoidalar</h2><p class="meta">Mehmon bron qilishdan oldin ko‘radi</p></div>
          </header>
          <fieldset class="lf-gt">
            <legend class="field__label field__label--sm">Kimlarni qabul qilasiz? <span class="meta">(bir nechtasini tanlang)</span></legend>
            <div class="chip-wrap" role="group" aria-label="Mehmonlar turi">
              @for (t of guestTypeList; track t.id) {
                <button type="button" class="chip chip--sm" [class.is-active]="d.guestTypes.includes(t.id)" [attr.aria-pressed]="d.guestTypes.includes(t.id)"
                  [attr.title]="t.hint" (click)="toggleGuestType(t.id)">{{ t.label }}</button>
              }
            </div>
          </fieldset>
          <div class="lf-hr">
            @for (r of houseRuleList; track r.id) {
              <label class="lf-hr__item">
                <span><strong>{{ r.label }}</strong><span class="meta">{{ d.houseRules[r.id] ? r.yes : r.no }}</span></span>
                <app-toggle [label]="r.label" [checked]="d.houseRules[r.id]" (checkedChange)="setRule(r.id, $event)" />
              </label>
            }
          </div>
          <div class="lf__row lf__row--top">
            <div class="lf__grid lf__times">
              <label class="field"><span class="field__label field__label--sm">Kelish, dan</span>
                <input class="input" type="time" name="cin" [(ngModel)]="d.checkInTime" /></label>
              <label class="field"><span class="field__label field__label--sm">Ketish, gacha</span>
                <input class="input" type="time" name="cout" [(ngModel)]="d.checkOutTime" /></label>
            </div>
            <label class="field lf__grow">
              <span class="field__label field__label--sm">Qoidalar (har biri yangi qatorda)</span>
              <textarea class="input lf__area" name="rules" rows="4" [(ngModel)]="d.rulesText"></textarea>
            </label>
          </div>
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
              Escape mehmonlardan to‘lovni mening nomimdan qabul qiladi, {{ host.pct() }}% xizmat haqini ushlab,
              qolganini mehmon kelgach menga o‘tkazadi. Dacha menga tegishli yoki uni ijaraga berishga qonuniy huquqim bor.
            </span>
          </label>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        <div class="lf__actions">
          <a class="btn btn--outline" routerLink="/host">Bekor qilish</a>
          <button type="submit" class="btn btn--primary" [disabled]="busy() || (needsOffer() && !offer())">{{ submitLabel() }}</button>
        </div>
      </form>

        <aside class="lf-preview" aria-label="E’lon ko‘rinishi">
          <p class="lf-preview__title">Mehmonlar shunday ko‘radi</p>
          <div class="lf-preview__card">
            <div class="lf-preview__img">
              @if (d.photos[0]; as p) { <img [src]="p" alt="" /> } @else { <span><app-icon name="home" [size]="28" /></span> }
              <span class="photo-tag">{{ typeLabel() }}</span>
            </div>
            <div class="lf-preview__body">
              <strong class="lf-preview__name">{{ d.name.trim() || 'Dacha nomi' }}</strong>
              <span class="meta">{{ placeLabel() }}</span>
              <span class="meta">{{ d.maxGuests }} kishigacha · {{ d.bedrooms }} yotoqxona · {{ d.areaM2 }} m²</span>
              @if (d.amenities.length) {
                <span class="lf-preview__tags">
                  @for (a of d.amenities.slice(0, 3); track a) { <span class="tag">{{ labels[a] }}</span> }
                  @if (d.amenities.length > 3) { <span class="tag">+{{ d.amenities.length - 3 }}</span> }
                </span>
              }
              <span><strong>{{ fmt(d.pricePerNight) }}</strong><span class="muted"> / kecha</span></span>
            </div>
          </div>
          <ul class="lf-preview__checks">
            @for (s of steps(); track s.id) {
              <li [class.is-done]="s.done"><app-icon [name]="s.done ? 'check' : 'info'" [size]="15" /> {{ s.done ? s.title : s.todo }}</li>
            }
          </ul>
          <button type="submit" form="lf" class="btn btn--primary lf-preview__submit" [disabled]="busy() || (needsOffer() && !offer())">{{ submitLabel() }}</button>
          <p class="meta">Yuborilgach jamoa 24 soat ichida tekshiradi va e’lon saytda chiqadi.</p>
        </aside>
      </div>
      }
    </main>
  `,
  styles: `
    .lf-page__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px 32px; flex-wrap: wrap; }
    .lf-page__head .muted { margin: 6px 0 0; }
    .lf-progress { display: flex; flex-direction: column; gap: 8px; min-width: 220px; flex: 0 1 300px; }
    .lf-progress__label { font-size: 14px; color: var(--muted); }
    .lf-progress__label strong { color: var(--text); font-weight: 600; }
    .lf-progress__track { height: 8px; border-radius: 99px; background: var(--border); overflow: hidden; }
    .lf-progress__track span { display: block; height: 100%; border-radius: inherit; background: #ffd21f; transition: width 0.3s; }

    .lf-layout { display: grid; gap: 24px; margin-top: 22px; align-items: start; }
    .lf-nav, .lf-preview { display: none; }

    .lf { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .lf__offer { margin-top: 4px; }
    .lf__card { background: var(--surface); border-radius: var(--r-card); padding: 18px; display: flex; flex-direction: column; gap: 16px;
      scroll-margin-top: 96px; }
    .lf__card .section__title, .lf__card .meta { margin: 0; }
    .lf__head { display: flex; gap: 14px; align-items: flex-start; }
    .lf__head .meta { margin-top: 4px; }
    .lf__num { flex-shrink: 0; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%;
      background: var(--soft); font-weight: 600; font-size: 14px; }
    .lf__num.is-done { background: #ffd21f; color: #141414; }
    .lf__row { display: flex; flex-direction: column; gap: 14px; }
    .lf__place { display: flex; flex-direction: column; gap: 14px; }
    .lf__grow { flex: 1; min-width: 0; }
    .lf__grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .lf__area { height: auto; min-height: 96px; padding: 12px 18px; border-radius: 22px; resize: vertical; line-height: 1.45; }
    .lf__count { text-align: right; }
    .lf__map { height: 300px; margin-top: 4px; }
    .lf__map-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; }
    .lf__map-row .meta { display: inline-flex; align-items: center; gap: 6px; }
    .lf__map-row .btn { flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; }
    .lf__photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .lf__photo { position: relative; aspect-ratio: 1; border-radius: var(--r-thumb); overflow: hidden; background: var(--soft); }
    .lf__photo--cover { grid-column: span 2; grid-row: span 2; }
    .lf__photo img { width: 100%; height: 100%; object-fit: cover; }
    .lf__photo .photo-tag { top: 8px; left: 8px; font-size: 11.5px; padding: 2px 8px; }
    .lf__photo-actions { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 6px; z-index: 2; }
    .lf__photo-actions .icon-btn { width: 32px; height: 32px; }
    .lf__add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; height: 100%; min-height: 100%;
      aspect-ratio: 1; padding: 12px; border: 1.5px dashed var(--border); border-radius: var(--r-thumb); color: var(--muted); font-size: 13px;
      cursor: pointer; text-align: center; transition: border-color 0.15s, background 0.15s; }
    .lf__add:hover { border-color: var(--text); background: var(--soft); }
    .lf__add strong { color: var(--text); font-weight: 500; }
    .lf__add-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--soft); color: var(--text); }
    .lf__add:focus-within { outline: 2px solid var(--focus); outline-offset: 2px; }
    .lf__payout { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; border-radius: 18px; overflow: hidden; background: var(--border); }
    .lf__payout > div { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; background: var(--soft); }
    .lf__payout strong { font-weight: 600; font-size: 15px; white-space: nowrap; }
    .lf__payout-total { background: #141414 !important; }
    .lf__payout-total .meta { color: rgb(255 255 255 / 0.7); }
    .lf__payout-total strong { color: #ffd21f; }
    .lf__amen { display: grid; gap: 4px 28px; }
    .lf__amen .lf__group { margin-top: 10px; }
    .lf__problems { margin: 0; padding: 14px 18px 14px 34px; list-style: disc; border-radius: 22px; background: var(--surface);
      color: var(--accent); display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
    .lf__actions { display: flex; gap: 10px; }
    .lf__actions .btn { flex: 1; }

    @media (max-width: 599.98px) {
      .lf__payout { grid-template-columns: 1fr; }
    }
    @media (min-width: 760px) {
      .lf__card { padding: 26px 28px; }
      .lf__row { flex-direction: row; align-items: flex-end; gap: 20px; }
      .lf__row--top { align-items: flex-start; }
      .lf__times { flex: 0 0 300px; }
      .lf__photos { grid-template-columns: repeat(4, 1fr); }
      .lf__grid--4 { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
      .lf__place { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 320px); gap: 20px; align-items: end; }
      .lf__grid--5 { grid-template-columns: repeat(5, 1fr); }
      .lf__amen { grid-template-columns: 1fr 1fr; }
      .lf__map { height: 380px; }
      .lf__actions { justify-content: flex-end; }
      .lf__actions .btn { flex: 0 0 auto; }
    }
    @media (min-width: 1080px) {
      .lf-layout { grid-template-columns: minmax(0, 1fr) 320px; }
      .lf-preview { display: flex; flex-direction: column; gap: 14px; position: sticky; top: 96px; }
      .lf__actions { display: none; }
    }
    @media (min-width: 1280px) {
      .lf-layout { grid-template-columns: 190px minmax(0, 1fr) 330px; gap: 32px; }
      .lf-nav { display: block; position: sticky; top: 96px; }
      .lf__photos { grid-template-columns: repeat(5, 1fr); }
    }
    .lf-nav ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .lf-nav__item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 0; border-radius: 14px;
      background: none; color: var(--muted); font: inherit; font-size: 14.5px; text-align: left; cursor: pointer; }
    .lf-nav__item:hover { background: var(--surface); color: var(--text); }
    .lf-nav__item.is-done { color: var(--text); }
    .lf-nav__num { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--surface);
      font-size: 12.5px; font-weight: 600; flex-shrink: 0; border: 1px solid var(--border); }
    .lf-nav__item.is-done .lf-nav__num { background: #ffd21f; border-color: #ffd21f; color: #141414; }
    .lf-preview__title { margin: 0; font-size: 13px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .lf-preview__card { background: var(--surface); border-radius: var(--r-card); overflow: hidden; box-shadow: 0 8px 28px rgb(0 0 0 / 0.07); }
    .lf-preview__img { position: relative; aspect-ratio: 4 / 3; background: var(--soft); display: grid; place-items: center; color: var(--muted); }
    .lf-preview__img img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .lf-preview__img .photo-tag { top: 10px; left: 10px; }
    .lf-preview__body { display: flex; flex-direction: column; gap: 5px; padding: 14px 16px 16px; }
    .lf-preview__name { font-weight: 500; font-size: 16.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lf-preview__body .meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .lf-preview__tags { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0; }
    .lf-preview__checks { list-style: none; margin: 0; padding: 14px 16px; background: var(--surface); border-radius: 20px;
      display: flex; flex-direction: column; gap: 8px; font-size: 13.5px; }
    .lf-preview__checks li { display: flex; align-items: center; gap: 8px; color: var(--accent); }
    .lf-preview__checks li.is-done { color: var(--muted); }
    .lf-preview__submit { width: 100%; }
    .lf-preview > .meta { margin: 0; text-align: center; }
  `,
})
export class ListingForm {
  /** Route param; absent when creating. */
  readonly id = input<string>();
  protected host = inject(HostStore);
  private auth = inject(AuthStore);
  /** The agency offer is accepted once, with the first listing. */
  protected needsOffer = computed(() => !this.editing() && !this.auth.user()?.hostTermsAccepted);
  protected offer = signal(false);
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

  /** Which sections are filled in well enough to publish. */
  protected done = computed(() => {
    this.rev();
    const d = this.d;
    return {
      main: d.name.trim().length >= 3,
      place: d.village.trim().length >= 2 && !!this.loc(),
      photos: d.photos.length >= MIN_PHOTOS,
      price: d.pricePerNight >= 100_000 && d.weekendPrice >= d.pricePerNight,
      amen: d.amenities.length > 0,
      desc: d.description.trim().length >= 40,
      contact: cleanPhones(d.phones).length >= MIN_CONTACT_PHONES,
    };
  });
  protected steps = computed(() => {
    const k = this.done();
    return [
      { id: 'lf-main', title: 'Asosiy', done: k.main, todo: 'Nomini yozing' },
      { id: 'lf-place', title: 'Joylashuv', done: k.place, todo: 'Qishloq va xaritadagi joy' },
      { id: 'lf-photos', title: 'Rasmlar', done: k.photos, todo: `Kamida ${MIN_PHOTOS} ta rasm` },
      { id: 'lf-size', title: 'Sig‘im', done: true, todo: '' },
      { id: 'lf-price', title: 'Narx', done: k.price, todo: 'Narxlarni kiriting' },
      { id: 'lf-amen', title: 'Qulayliklar', done: k.amen, todo: 'Qulayliklarni belgilang' },
      { id: 'lf-desc', title: 'Tavsif', done: k.desc, todo: 'Tavsif, kamida 40 belgi' },
      { id: 'lf-contact', title: 'Telefonlar', done: k.contact, todo: `Kamida ${MIN_CONTACT_PHONES} ta raqam` },
      { id: 'lf-rules', title: 'Qoidalar', done: true, todo: '' },
    ];
  });
  protected progress = computed(() => {
    const s = this.steps();
    return Math.round((s.filter((x) => x.done).length / s.length) * 100);
  });
  protected typeLabel = computed(() => (this.rev(), this.types.find((t) => t.id === this.d.type)?.label ?? ''));
  protected placeLabel = computed(() => {
    this.rev();
    const region = REGION_NAMES[this.d.region];
    const v = this.d.village.trim();
    return v ? `${v}, ${region}` : region;
  });
  protected submitLabel = computed(() =>
    this.busy() ? 'Saqlanmoqda…' : !this.editing() ? 'Tekshiruvga yuborish' : this.existing()?.status === 'rejected' ? 'Qayta yuborish' : 'Saqlash',
  );

  goTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected payout = computed(() => (this.rev(), Math.round(this.d.pricePerNight * (1 - this.host.rate()))));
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
    const bad = d.phones.filter((p) => p.trim() && !normalizeUzPhone(p));
    if (!d.guestTypes.length) out.push('Kimlarni qabul qilishingizni belgilang (masalan, oilaviy)');
    if (bad.length) out.push(`Telefon raqami noto‘g‘ri: ${bad.join(', ')}`);
    else if (cleanPhones(d.phones).length < MIN_CONTACT_PHONES) out.push(`Kamida ${MIN_CONTACT_PHONES} ta turli telefon raqamini kiriting: sizniki va zaxira`);
    return out;
  });

  constructor() {
    effect(() => {
      const e = this.existing();
      if (e) untracked(() => this.fillFromExisting());
    });
    // A new listing starts with the host's own number.
    const phone = this.auth.user()?.phone;
    if (phone && !this.id()) this.d.phones = [formatPhone(phone), ''];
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
      guestTypes: e.guestTypes?.length ? [...e.guestTypes] : GUEST_TYPE_IDS.slice(),
      houseRules: { ...DEFAULT_HOUSE_RULES, ...e.houseRules },
      phones: e.phones?.length ? [...e.phones, ...(e.phones.length < MIN_CONTACT_PHONES ? [''] : [])] : [this.auth.user()?.phone ?? '', ''],
    };
  }

  protected readonly guestTypeList = GUEST_TYPES;
  protected readonly houseRuleList = HOUSE_RULES;

  toggleGuestType(t: GuestType) {
    const on = this.d.guestTypes.includes(t);
    this.d.guestTypes = on ? this.d.guestTypes.filter((x) => x !== t) : [...this.d.guestTypes, t];
    this.rev.update((n) => n + 1);
  }

  setRule(id: keyof HouseRules, v: boolean) {
    this.d.houseRules = { ...this.d.houseRules, [id]: v };
    this.rev.update((n) => n + 1);
  }

  protected readonly minPhones = MIN_CONTACT_PHONES;
  protected readonly maxPhones = MAX_CONTACT_PHONES;
  validPhone = (p: string) => !!normalizeUzPhone(p);

  addPhone() {
    if (this.d.phones.length < MAX_CONTACT_PHONES) this.d.phones = [...this.d.phones, ''];
    this.rev.update((n) => n + 1);
  }

  removePhone(i: number) {
    this.d.phones = this.d.phones.filter((_, j) => j !== i);
    this.rev.update((n) => n + 1);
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
      phones: cleanPhones(d.phones),
      guestTypes: GUEST_TYPE_IDS.filter((t) => d.guestTypes.includes(t)),
      houseRules: { ...d.houseRules },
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
