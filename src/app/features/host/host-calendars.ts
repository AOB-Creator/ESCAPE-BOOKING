import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dacha } from '../../core/models';
import { HostStore } from '../../core/state/host.store';
import { addDays, todayIso } from '../../core/util/format';
import { Icon } from '../../shared/icon';
import { PhotoPipe } from '../../shared/pipes';

const DAYS = 14;
const WD = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

type DayState = 'free' | 'booked' | 'blocked' | 'deal';

/** Two weeks ahead for every dacha, with a way into each full calendar. */
@Component({
  selector: 'app-host-calendars',
  imports: [Icon, RouterLink, PhotoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="legend">
      <span><i class="is-free"></i> Bo‘sh</span>
      <span><i class="is-booked"></i> Bron</span>
      <span><i class="is-blocked"></i> Yopiq</span>
      <span><i class="is-deal"></i> Chegirma</span>
    </p>
    <ul class="cals">
      @for (r of rows(); track r.d.id) {
        <li class="cal">
          <div class="cal__head">
            <img [src]="r.d.photos[0] | photo: 160" alt="" />
            <span class="cal__name"><b>{{ r.d.name }}</b>
              <span>Keyingi 2 haftada: {{ r.free }} kun bo‘sh · {{ r.booked }} kun bron</span></span>
            <a class="btn btn--primary btn--sm" [routerLink]="['/host', r.d.id, 'calendar']"><app-icon name="calendar" [size]="16" /> Kalendar</a>
          </div>
          <div class="strip" role="list" [attr.aria-label]="r.d.name + ': keyingi 14 kun'">
            @for (x of r.days; track x.iso) {
              <span role="listitem" class="day" [class]="'day is-' + x.state" [class.is-wknd]="x.wknd"
                [title]="x.title">
                <small>{{ x.wd }}</small>
                <b>{{ x.n }}</b>
                @if (x.state === 'deal') { <em>−{{ x.pct }}%</em> }
              </span>
            }
          </div>
          @if (r.free >= 4 && r.d.status === 'published') {
            <p class="tip"><app-icon name="percent" [size]="15" /> {{ r.free }} kun bo‘sh. Kalendarda shu kunlarga chegirma qo‘ysangiz, dachangiz bosh sahifadagi
              “Chegirmali kunlar”da chiqadi.</p>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .legend { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0 0 14px; font-size: 13px; color: var(--muted); }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .legend i { width: 14px; height: 14px; border-radius: 5px; display: inline-block; }
    .is-free { background: var(--surface); border: 1px solid var(--border); }
    .is-booked { background: #141414; }
    .is-blocked { background: repeating-linear-gradient(45deg, #cfcfd4 0 3px, #f0f0f2 3px 6px); }
    .is-deal { background: var(--deal); }
    .cals { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
    .cal { background: var(--surface); border-radius: 22px; padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .cal__head { display: flex; align-items: center; gap: 12px; }
    .cal__head img { width: 52px; height: 52px; border-radius: 14px; object-fit: cover; flex: none; }
    .cal__name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .cal__name b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cal__name span { font-size: 13px; color: var(--muted); }
    .cal__head .btn { flex: none; display: inline-flex; align-items: center; gap: 6px; }
    .strip { display: grid; grid-template-columns: repeat(14, minmax(44px, 1fr)); gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 9px; }
    .day { position: relative; height: 62px; border-radius: 14px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
      border: 1px solid var(--border); }
    .day small { font-size: 11px; color: var(--muted); }
    .day b { font-size: 16px; font-weight: 600; }
    .day em { position: absolute; bottom: -7px; padding: 0 5px; border-radius: 6px; background: #141414; color: var(--deal); font-style: normal;
      font-size: 10px; font-weight: 700; line-height: 15px; }
    .day.is-wknd small { color: var(--text); font-weight: 600; }
    .day.is-booked { border-color: #141414; color: #fff; }
    .day.is-booked small { color: rgb(255 255 255 / 0.6); }
    .day.is-blocked { border-color: transparent; color: var(--muted); }
    .day.is-deal { border-color: #e0b400; }
    .tip { display: flex; gap: 8px; align-items: flex-start; margin: 0; padding: 10px 12px; border-radius: 14px; background: var(--deal-soft);
      font-size: 13px; color: var(--deal-text); }
    .tip app-icon { flex: none; margin-top: 1px; }
    .btn--sm { height: 38px; padding: 0 16px; font-size: 14px; }
  `,
})
export class HostCalendars {
  protected host = inject(HostStore);
  private blocked = signal<Record<string, string[]>>({});

  private loadBlocks = effect(() => {
    const ids = this.host.listings().map((d) => d.id);
    Promise.all(ids.map(async (id) => [id, await this.host.blocks(id)] as const)).then((pairs) =>
      this.blocked.set(Object.fromEntries(pairs)),
    );
  });

  protected rows = computed(() => {
    const start = todayIso();
    const blocks = this.blocked();
    return this.host.listings().map((d) => {
      const busy = this.bookedDays(d);
      const shut = new Set(blocks[d.id] ?? []);
      const days = Array.from({ length: DAYS }, (_, i) => {
        const iso = addDays(start, i);
        const date = new Date(iso + 'T00:00:00');
        const pct = d.deals?.[iso] ?? 0;
        const state: DayState = busy.has(iso) ? 'booked' : shut.has(iso) ? 'blocked' : pct ? 'deal' : 'free';
        const wday = date.getDay();
        return {
          iso,
          n: date.getDate(),
          wd: WD[wday],
          wknd: wday === 0 || wday === 6,
          state,
          pct,
          title: `${iso}: ${{ free: 'bo‘sh', booked: 'bron', blocked: 'yopiq', deal: `chegirma −${pct}%` }[state]}`,
        };
      });
      return {
        d,
        days,
        free: days.filter((x) => x.state === 'free' || x.state === 'deal').length,
        booked: days.filter((x) => x.state === 'booked').length,
      };
    });
  });

  private bookedDays(d: Dacha) {
    const set = new Set<string>();
    for (const { booking: b } of this.host.bookings()) {
      if (b.dachaId !== d.id) continue;
      for (let x = b.checkIn; x < b.checkOut; x = addDays(x, 1)) set.add(x);
    }
    return set;
  }
}
