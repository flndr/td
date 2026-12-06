// Enemies page (./enemies/): the nine kinds of every world age with their real numbers at a chosen wave, a wave
// browser and the health curve. Every number comes from the data layer (data.ts), which asks the game itself.
import { render } from 'preact';
import { computed, signal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../shared/site.css';
import './enemies.css';
import { SiteNav } from '../shared/nav';
import { START_LIVES } from '../../config';
import { AGE_IDS } from '../../data/ages';
import type { AgeIx } from '../../types';
import { SITE_ROOT, buildInfo } from './config';
import {
  CLOCK, KIND_IDS, MAX_WAVE, ageBossWaves, ageLength, ageSpans, spanOf, bossSlowShare, championsIn, clampWave, curve, kindStats,
  makeHash, nextAgeBossWave, nextChampionWave, parseHash, waveInAge, waveInfo, type KindId, type WaveInfo,
} from './data';
import { ART, Sprite, loadArt, unitName } from './sprite';
import { THEME_NAME, kindText, num, pct, secs, speed, times, type KindCtx } from './text';
import { Curve } from './curve';

// ---------- state ----------

const wave = signal(1);
const focus = signal<KindId | null>(null);
const age = computed(() => waveInfo(wave.value).age);
const SPANS = ageSpans();
const BOSS_WAVES = ageBossWaves();
/** Slider labels: wave 1, then thirds of the range. */
const TICKS = [1, Math.round(MAX_WAVE / 3), Math.round((MAX_WAVE * 2) / 3), MAX_WAVE];

function setWave(w: number, keepFocus = false): void {
  wave.value = clampWave(w);
  if (!keepFocus) focus.value = null;
  writeHash();
}
function writeHash(): void {
  const k = focus.value;
  const h = makeHash(k ? { age: AGE_IDS[age.value], kind: k, wave: wave.value } : { wave: wave.value });
  if (location.hash !== h) history.replaceState(null, '', h);
}

/** Applies a deep link: #wave=60, #modern, #modern/brute, #modern/brute&wave=45, #waves, #ages. A link to an age
 *  the machine game never reaches (#stone, #medieval/brute) opens the nearest one it does (data.shownAge). */
function applyHash(scroll: boolean): void {
  const l = parseHash(location.hash);
  let w = l.wave ?? wave.value;
  if (l.age) w = waveInAge(AGE_IDS.indexOf(l.age) as AgeIx, l.wave ?? w);
  wave.value = clampWave(w);
  focus.value = l.kind ?? null;
  // an old link to an age the machine game never reaches: show the address of the age that opened instead
  if (l.age && !decodeURIComponent(location.hash).toLowerCase().includes(l.age)) writeHash();
  if (!scroll) return;
  const id = l.kind ? 'k-' + l.kind : l.section ? l.section : l.age ? 'kinds' : null;
  if (id) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' })));
}

// ---------- pieces ----------

function Stepper() {
  const w = wave.value;
  const span = spanOf(age.value);
  const len = ageLength(age.value);
  const boss = nextAgeBossWave(w);
  const champ = nextChampionWave(w);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div class="en-bar" role="group" aria-label="Wave">
      <div class="en-bar-in s-wrap">
        <button class="en-step" type="button" aria-label="Previous wave" disabled={w <= 1} onClick={() => setWave(w - 1)}>&lsaquo;</button>
        <label class="en-wv">
          <span class="s-lbl">Wave</span>
          <input class="en-wv-in s-num" type="number" inputMode="numeric" min={1} max={MAX_WAVE} value={draft ?? String(w)}
            aria-label="Wave number"
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
            onBlur={() => { if (draft !== null) { setWave(Number(draft) || w); setDraft(null); } }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        </label>
        <button class="en-step" type="button" aria-label="Next wave" disabled={w >= MAX_WAVE} onClick={() => setWave(w + 1)}>&rsaquo;</button>
        <div class="en-bar-age">
          <b>{span.name}</b>
          <span>{len === null ? `wave ${w - span.first + 1} of the last age` : `wave ${w - span.first + 1} of ${len}`}</span>
          <span class="en-bar-next">
            {boss === w ? 'Champions + age boss' : champ === w ? `Champion wave · boss in ${boss - w}` : `Champion in ${champ - w} · boss in ${boss - w}`}
          </span>
        </div>
      </div>
    </div>
  );
}

function Controls() {
  const w = wave.value;
  return (
    <div class="en-ctl">
      <input class="en-range" type="range" min={1} max={MAX_WAVE} step={1} value={w} aria-label="Wave"
        onInput={(e) => setWave(Number((e.target as HTMLInputElement).value))} />
      <div class="en-ticks s-num" aria-hidden="true">{TICKS.map((t) => <span key={t}>{t}</span>)}</div>
      <div class="en-row">
        <span class="s-lbl">Jump by</span>
        {[-10, -1, 1, 10].map((d) => (
          <button key={d} type="button" class="en-chip s-num" disabled={w + d < 1 || w + d > MAX_WAVE} onClick={() => setWave(w + d)}>
            {d > 0 ? '+' + d : '−' + -d}
          </button>
        ))}
      </div>
      <div class="en-row">
        <span class="s-lbl">Age bosses</span>
        {BOSS_WAVES.map((b) => (
          <button key={b} type="button" class={'en-chip s-num' + (b === w ? ' on' : '')} aria-pressed={b === w} onClick={() => setWave(b)}>{b}</button>
        ))}
      </div>
      <div class="en-ages" role="group" aria-label="World age" style={{ '--en-n': String(SPANS.length) }}>
        {SPANS.map((s) => (
          <button key={s.id} type="button" class={'en-age' + (s.ix === age.value ? ' on' : '')} aria-pressed={s.ix === age.value}
            onClick={() => setWave(waveInAge(s.ix, w))}>
            <b>{s.name.replace(' Age', '')}</b><small class="s-num">{s.first}{'–'}{s.final ? s.last + '+' : s.last}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (<div class="en-st"><dt>{k}</dt><dd class="s-num">{v}{sub && <small>{sub}</small>}</dd></div>);
}

function KindCard({ kind, info }: { kind: KindId; info: WaveInfo }) {
  const w = wave.value;
  const ax = age.value;
  const ageId = AGE_IDS[ax];
  const art = ART.value[ageId];
  const s = kindStats(kind, w);
  const basic = kindStats('mite', s.wave);
  const champion = kindStats('champion', s.wave);
  const ctx: KindCtx = {
    s, basic, champion,
    championsThere: championsIn(s.wave),
    championGap: nextChampionWave(nextChampionWave(1) + 1) - nextChampionWave(1),
    bossGap: nextAgeBossWave(nextAgeBossWave(1) + 1) - nextAgeBossWave(1),
    bossSlow: bossSlowShare(),
    ageName: spanOf(s.age).name,
    nextAgeName: waveInfo(s.wave).advancesWorld ? spanOf(s.age + 1).name : null,
  };
  const t = kindText(kind, ctx);
  const name = unitName(art, kind) ?? (art === null ? t.role : ' ');
  const inWave = info.groups.find((g) => g.kind === kind)?.count ?? 0;
  const boss = kind === 'champion' || kind === 'ageboss';
  let note: string;
  if (boss) note = s.wave === w ? (inWave ? `${inWave} in this wave` : 'In this wave') : `Next on wave ${s.wave}`;
  else if (!s.possible) note = `From wave ${s.firstWave}`;
  else note = inWave ? `${inWave} in this wave` : 'Not in this wave';
  const on = focus.value === kind;
  return (
    <article id={'k-' + kind} class={'en-card' + (boss ? ' boss' : '') + (on ? ' focus' : '') + (!s.possible ? ' off' : '')}>
      <header class="en-card-h">
        <Sprite age={ageId} kind={kind} size={boss ? 112 : 88} maxZoom={2} label={name} />
        <div class="en-card-t">
          <span class="en-role">{t.role}</span>
          <h3><a href={makeHash({ age: ageId, kind, wave: w })} class="en-name">{name}</a></h3>
          <span class={'en-pill' + (inWave || (boss && s.wave === w) ? ' in' : '')}>{note}</span>
        </div>
      </header>
      <dl class="en-stats">
        <Stat k="Health" v={num(s.hp)} sub={boss ? (s.wave !== w ? `wave ${s.wave}` : undefined) : `${num(s.hpLo)}–${num(s.hpHi)}`} />
        {!boss && <Stat k={`Elite \u00b7 ${pct(s.eliteChance)}`} v={num(s.hp * (s.eliteLo / s.hpLo))} sub={`${num(s.eliteLo)}\u2013${num(s.eliteHi)}`} />}
        {s.shield > 0 && <Stat k="Shield" v={num(s.shield)} sub={`+${pct(s.shieldShare)} of health`} />}
        <Stat k="Armour" v={s.armor > 0 ? num(s.armor) : 'none'} sub={s.armor > 0 ? 'off every hit' : undefined} />
        <Stat k="Speed" v={speed(s.speed) + ' t/s'} sub={`lane in ${secs(s.crossSec)}`} />
        <Stat k="Kill gold" v={num(s.gold)} />
        <Stat k="Leak costs" v={String(s.lives)} sub={`of ${START_LIVES}`} />
        {s.split > 0 && <Stat k="Releases" v={`${s.split} basics`} sub={`${num(s.splitHp)} health each`} />}
        {s.heal > 0 && <Stat k="Heals" v={pct(s.heal) + '/s'} sub="of max health, nearby" />}
      </dl>
      <p class="en-txt"><b>Why it hurts.</b> {t.danger}</p>
      <p class="en-txt"><b>What works.</b> {t.answer}</p>
    </article>
  );
}

/** The ages of the machine game side by side, each with its waves and its age boss as the game data has it. */
function Ages() {
  const open = (bw: number) => {
    setWave(bw, true);
    focus.value = 'ageboss';
    writeHash();
    requestAnimationFrame(() => document.getElementById('k-ageboss')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  return (
    <section class="en-sec en-ages-sec" id="ages" aria-labelledby="ages-h">
      <div class="s-wrap">
        <span class="s-kick">The {SPANS.length === 3 ? 'three' : SPANS.length} ages</span>
        <h2 class="s-h2" id="ages-h">Every age ends with its boss</h2>
        <p class="s-lead">
          The army walks in behind its champions every {nextChampionWave(nextChampionWave(1) + 1) - nextChampionWave(1)} waves.
          On the last wave of an age its age boss comes too; once that boss is dead or through, the world moves on.
          The last age never ends: its boss comes back every {CLOCK.ageWaves} waves.
        </p>
        <ol class="en-agecards">
          {SPANS.map((s) => {
            const id = AGE_IDS[s.ix];
            const art = ART.value[id];
            const bw = nextAgeBossWave(s.first);
            const b = kindStats('ageboss', bw);
            const name = unitName(art, 'ageboss') ?? (art === null ? 'Age boss' : '\u00a0');
            const on = s.ix === age.value;
            return (
              <li key={s.id}>
                <button type="button" class={'en-agecard' + (on ? ' on' : '')} aria-pressed={on} onClick={() => open(bw)}>
                  <Sprite age={id} kind="ageboss" size={84} walk={false} maxZoom={2} label={name} />
                  <span class="en-agecard-t">
                    <b>{s.name}</b>
                    <small class="s-num">{s.final ? `From wave ${s.first}, endless` : `Waves ${s.first}\u2013${s.last}`}</small>
                    <span class="en-agecard-boss">{name}</span>
                    <small class="s-num">
                      {s.final ? `Every ${CLOCK.ageWaves} waves from wave ${bw}` : `Wave ${bw}`} {'\u00b7'} {num(b.hp)} health
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Kinds({ info }: { info: WaveInfo }) {
  const span = spanOf(age.value);
  return (
    <section class="en-sec" id="kinds" aria-labelledby="kinds-h">
      <div class="s-wrap">
        <span class="s-kick">The nine kinds</span>
        <h2 class="s-h2" id="kinds-h">{span.name}</h2>
        <p class="s-lead">
          Numbers at wave {wave.value}. Ordinary enemies vary: each one's health falls anywhere in the range shown, and a few elites
          carry {times(kindStats('mite', wave.value).eliteLo / kindStats('mite', wave.value).hpLo)} health. Speed is in tiles per second.
          Kill gold is before your bonuses.
        </p>
        <div class="en-grid">
          {KIND_IDS.map((k) => <KindCard key={k} kind={k} info={info} />)}
        </div>
      </div>
    </section>
  );
}

function WaveBrowser({ info }: { info: WaveInfo }) {
  const w = info.w;
  const ageId = AGE_IDS[info.age];
  const art = ART.value[ageId];
  const span = spanOf(info.age);
  const max = Math.max(...info.groups.map((g) => g.hp), 1);
  return (
    <section class="en-sec alt" id="waves" aria-labelledby="waves-h">
      <div class="s-wrap">
        <span class="s-kick">Wave browser</span>
        <div class="en-wh">
          <h2 class="s-h2" id="waves-h">Wave {w}</h2>
          <div class="en-wh-nav">
            <button type="button" class="s-btn" disabled={w <= 1} onClick={() => setWave(w - 1)} aria-label="Previous wave">&lsaquo;</button>
            <button type="button" class="s-btn" disabled={w >= MAX_WAVE} onClick={() => setWave(w + 1)} aria-label="Next wave">&rsaquo;</button>
          </div>
        </div>
        <p class="s-lead">
          {span.name}, wave {w - span.first + 1}{span.final ? ' of the last age' : ` of its ${span.last - span.first + 1}`}. {THEME_NAME[info.theme] ?? info.theme}.
          {info.champions > 0 && ` ${info.champions} champion${info.champions > 1 ? 's' : ''}.`}
          {info.ageBoss && ` The age boss, ${unitName(art, 'ageboss') ?? 'the age boss'}, comes behind them.`}
          {info.advancesWorld && ` Once it is resolved, the world moves to the ${spanOf(info.age + 1).name}.`}
        </p>
        <div class="en-tiles">
          <div class="en-tile"><span class="s-lbl">Enemies</span><b class="s-num">{info.count}</b></div>
          <div class="en-tile"><span class="s-lbl">Total health</span><b class="s-num">{num(info.totalHp)}</b><small>shields and riders included</small></div>
          <div class="en-tile"><span class="s-lbl">Comes in over</span><b class="s-num">{secs(info.spawnSec)}</b><small>next wave {secs(info.nextIn)} after start</small></div>
          <div class="en-tile"><span class="s-lbl">At the gate</span><b class="s-num">{secs(info.firstAtGate)}</b><small>first; last after {secs(info.lastAtGate)}, if nothing stops them</small></div>
          <div class="en-tile"><span class="s-lbl">Kill gold</span><b class="s-num">{num(info.gold)}</b><small>whole wave, before bonuses</small></div>
          <div class="en-tile"><span class="s-lbl">If all leak</span><b class="s-num">{info.leakAll}</b><small>of {START_LIVES} gate strength</small></div>
        </div>
        <ul class="en-groups">
          {info.groups.map((g) => {
            const name = unitName(art, g.kind) ?? g.kind;
            const boss = g.kind === 'champion' || g.kind === 'ageboss';
            const packs = boss
              ? (g.count > 1 ? `one by one` : g.kind === 'ageboss' ? 'last' : 'alone')
              : g.stream ? `packs of ${g.pack} back to back: one stream` : g.packs.length === 1 ? `one pack` : `${g.packs.length} packs of ${g.pack}`;
            return (
              <li key={g.kind}>
                <a class="en-g" data-kind={g.kind} data-count={g.count} href={makeHash({ age: ageId, kind: g.kind, wave: w })}>
                  <Sprite age={ageId} kind={g.kind} size={48} walk={false} maxZoom={2} label={name} />
                  <span class="en-g-t">
                    <b><span class="s-num">{g.count}</span> {'×'} {name}</b>
                    <small>{packs}, from {secs(g.from)}{g.to > g.from + 0.5 ? ` to ${secs(g.to)}` : ''}</small>
                    <span class="en-g-bar" aria-hidden="true"><i style={{ width: Math.max(1.5, (g.hp / max) * 100) + '%' }} /></span>
                    <small class="s-num">{num(g.hp)} health ({pct(g.hp / info.totalHp)})</small>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        {info.hpMul > 1 && (
          <p class="en-note">This wave would pass the game's on-screen limit, so it sends fewer enemies with {times(info.hpMul)} health each.</p>
        )}
      </div>
    </section>
  );
}

function Curves() {
  const pts = useMemo(() => curve(), []);
  const w = wave.value;
  return (
    <section class="en-sec" id="curve" aria-labelledby="curve-h">
      <div class="s-wrap">
        <span class="s-kick">The curve</span>
        <h2 class="s-h2" id="curve-h">How fast it grows</h2>
        <p class="s-lead">Waves 1 to {MAX_WAVE}, on a scale where each line up is a thousand times more. Tap a chart to jump to that wave.</p>
        <div class="en-charts">
          <Curve title="Total health of the wave" color="var(--en-c1)" points={pts.map((p) => ({ w: p.w, v: p.total, mark: p.ageBoss ? 2 : p.champion ? 1 : 0 }))}
            wave={w} onPick={(v) => setWave(v)} spans={SPANS} />
          <Curve title={`Health of one ${unitName(ART.value[AGE_IDS[age.value]], 'mite') ?? 'basic enemy'} (typical)`} color="var(--en-c2)"
            points={pts.map((p) => ({ w: p.w, v: p.basic, mark: 0 }))} wave={w} onPick={(v) => setWave(v)} spans={SPANS} />
        </div>
        <details class="en-table">
          <summary>Show as a table</summary>
          <div class="en-table-in">
            <table class="s-num">
              <thead><tr><th>Wave</th><th>Age</th><th>Wave health</th><th>Basic enemy</th></tr></thead>
              <tbody>
                {pts.filter((p) => p.w === 1 || p.w % 10 === 0).map((p) => (
                  <tr key={p.w}><td>{p.w}</td><td>{spanOf(p.age).name.replace(' Age', '')}</td><td>{num(p.total)}</td><td>{num(p.basic)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}

function App() {
  useEffect(() => {
    applyHash(true);
    const on = () => applyHash(true);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const ax = age.value;
  useEffect(() => { loadArt(AGE_IDS[ax]); }, [ax]);
  useEffect(() => { for (const s of SPANS) loadArt(s.id); }, []);
  const info = waveInfo(wave.value);
  const b = buildInfo();
  return (
    <>
      <SiteNav page="enemies" root={SITE_ROOT} />
      <main class="s-main en">
        <section class="en-hero">
          <div class="s-wrap">
            <p class="en-top">The machine game's world: it starts in the {SPANS[0].name} and runs through {SPANS.length === 3 ? 'three' : SPANS.length} ages.</p>
            <span class="s-kick">Enemies</span>
            <h1 class="s-h2">Know what is coming</h1>
            <p class="s-lead">
              One red army comes up the road, and it changes with the ages: every age sends the same nine kinds, drawn for its
              time. Pick a wave to see their real numbers, what the wave holds, and how steeply it all grows. Then grow
              your <a href={SITE_ROOT + 'machine/'}>machine</a> to meet it, or test a build in the <a href={SITE_ROOT + 'lab/'}>Lab</a>.
            </p>
          </div>
        </section>
        <Stepper />
        <div class="s-wrap"><Controls /></div>
        <Ages />
        <Kinds info={info} />
        <WaveBrowser info={info} />
        <Curves />
      </main>
      <footer class="s-foot">
        <div class="s-wrap">
          <p>
            {b ? `Numbers from build ${b.commit} (${b.date}). ` : 'Numbers from the development build. '}
            They are computed in your browser from the game's own rules each time the page opens, so they change with the
            balance. Health and gold are base values: what your machines, items and masteries add comes on top.
          </p>
        </div>
      </footer>
    </>
  );
}

const el = document.getElementById('app');
if (el) {
  applyHash(false);
  render(<App />, el);
}
