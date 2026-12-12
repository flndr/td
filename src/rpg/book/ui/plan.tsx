// Chapter 7: the next update, as the lead planned it and the owner decided it (../plan.ts reads the lead's data).
// Nothing in it is in the game yet: a bar that stays at the top of the screen through the whole chapter says so,
// and every section heading carries the word. Pictures are the concept art beside the book (img/).
import type { JSX } from 'preact';
import { BOSSES, combatMatrix, ENEMIES, FAMILIES, FORMATIONS, GUNS, MODIFIERS, PHASES, PLAN, SIGNS, TABLE_COLS, TARGET, TIERS, WAVES, enemyName, formationName, type Enemy } from '../plan';
import { wname } from '../derive';
import type { WeaponId } from '../../contract';

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const n = (x: number): string => (Number.isInteger(x) ? x.toLocaleString('en-GB') : String(Math.round(x * 100) / 100));
const PLANNED = 'Planned · not in the game yet';
const W = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Small counts in words, as the book writes them ("five families", "Five bosses"). */
const w = (x: number, cap = false): string => { const t = W[x] ?? String(x); return cap ? t.charAt(0).toUpperCase() + t.slice(1) : t; };

function H({ id, children }: { id: string; children: string }): JSX.Element {
  return <h3 id={id} class="bk-nh">{children} <span class="bk-nh-tag">planned</span></h3>;
}

function EnemyCard({ e }: { e: Enemy }): JSX.Element {
  return (
    <article class="bk-en">
      <div class="bk-en-pic"><img src={e.pic} alt={`${e.name}, concept model`} width={88} height={88} loading="lazy" decoding="async" /></div>
      <div class="bk-en-t">
        <h4>{e.name} {e.was ? <em>today's {e.was}</em> : <em class="is-new">new</em>}</h4>
        <p class="bk-en-s">{e.special}</p>
        <p class="bk-en-c">
          <span><b>{pct(e.hp)}</b> health</span>
          <span><b>{pct(e.speed)}</b> speed</span>
          {e.armour !== 'None' ? <span class="is-arm"><b>{e.armour}</b> armour</span> : null}
          {e.shield !== 'None' ? <span class="is-sh"><b>{e.shield}</b> shield</span> : null}
        </p>
        {e.counters.length ? <p class="bk-en-a"><b>Answer:</b> {e.counters.slice(0, 4).join(', ')}</p> : null}
        {e.struggles.length ? <p class="bk-en-a is-bad"><b>Struggles:</b> {e.struggles.slice(0, 3).join(', ')}</p> : null}
        {e.first ? <p class="bk-en-w">First seen in wave {e.first}, alone.</p> : null}
      </div>
    </article>
  );
}

function Enemies(): JSX.Element {
  return (
    <>
      <H id="next-enemies">{`${ENEMIES.length} enemies in ${w(FAMILIES.length)} families`}</H>
      <p>{PLAN.enemiesLead}</p>
      {FAMILIES.map((f) => {
        const list = ENEMIES.filter((e) => e.family === f.id);
        if (!list.length) return null;
        return (
          <div key={f.id} class={`bk-fam f-${f.id}`}>
            <h4 class="bk-fam-h">{f.name} <span>{f.does}</span></h4>
            <div class="bk-ens">{list.map((e) => <EnemyCard key={e.id} e={e} />)}</div>
          </div>
        );
      })}
      <H id="next-defences">How enemies defend themselves</H>
      <dl class="bk-defs">
        {PLAN.defences.map((d) => <div key={d.id + d.name}><dt>{d.name}</dt><dd>{d.text}</dd></div>)}
      </dl>
      <p class="bk-small">{PLAN.fairness}</p>
    </>
  );
}

function Guns(): JSX.Element {
  return (
    <>
      <H id="next-guns">{`The ${w(GUNS.length)} guns, today and planned`}</H>
      <p>{PLAN.weaponsLead}</p>
      <div class="bk-guns">
        {GUNS.map((g) => (
          <article key={g.id} class="bk-gun">
            <h4>{wname(g.id as WeaponId)}</h4>
            <p class="bk-gun-i">{g.identity}</p>
            <table class="bk-gun-t">
              <thead><tr><th scope="col"><span class="bk-vh">Number</span></th><th scope="col">Today</th><th scope="col">Planned</th></tr></thead>
              <tbody>
                <tr><th scope="row">{g.rateLabel}</th><td>{n(g.now.rate)}</td><td>{n(g.next.rate)}</td></tr>
                <tr><th scope="row">{g.damageLabel}</th><td>{n(g.now.damage)}</td><td>{n(g.next.damage)}</td></tr>
                <tr><th scope="row">Range in tiles</th><td>{n(g.now.range)}</td><td>{n(g.next.range)}</td></tr>
              </tbody>
            </table>
            {g.feel.length ? <ul class="bk-gun-f">{g.feel.slice(0, 4).map((f, i) => <li key={i}>{f}</li>)}</ul> : null}
            <p class="bk-small"><span class="bk-good">Strong: {g.strong.map(enemyName).join(', ')}</span> · <span class="bk-badw">Weak: {g.weak.map(enemyName).join(', ')}</span></p>
            {g.cost ? <p class="bk-small">{g.cost}</p> : null}
          </article>
        ))}
      </div>
    </>
  );
}

const RANK: Record<string, number> = { '-': 0, '~': 1, '+': 2, '++': 3 };
function Table(): JSX.Element {
  const m = combatMatrix;
  const computed = (enemy: string, col: string): string => {
    if (col !== 'ab') return String(m[enemy]?.[col] ?? '');
    const a = String(m[enemy]?.arc ?? ''), b = String(m[enemy]?.beam ?? '');
    return (RANK[a] ?? -1) >= (RANK[b] ?? -1) ? a : b;
  };
  let open = 0;
  const rows = ENEMIES.map((e) => {
    const t = TARGET[e.id] ?? [];
    return (
      <tr key={e.id}>
        <th scope="row">{e.name}</th>
        {TABLE_COLS.map((c, i) => {
          const want = String(t[i] ?? '');
          const got = computed(e.id, c.id);
          const s = SIGNS[want];
          const dif = want && got && RANK[got] !== RANK[want];
          if (dif) open++;
          const who = c.id === 'ab' && t[5] ? <small>{t[5]}</small> : null;
          return <td key={c.id} class={`s-${s?.cls ?? 'n'}${dif ? ' is-dif' : ''}`} title={s ? `${c.weapons.map((w) => wname(w as WeaponId)).join(' and ')} against ${e.name}: ${s.word}` : ''}>{s?.show ?? want}{who}</td>;
        })}
      </tr>
    );
  });
  return (
    <>
      <H id="next-table">The owner's table: guns against enemies</H>
      <p>{PLAN.tableLead}</p>
      <table class="bk-mx">
        <thead>
          <tr><th scope="col"><span class="bk-vh">Enemy</span></th>{TABLE_COLS.map((c) => <th key={c.id} scope="col">{c.weapons.map((w) => wname(w as WeaponId).split(' ')[0]).join(' + ')}</th>)}</tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
      <p class="bk-mx-key">
        {Object.entries(SIGNS).map(([k, s]) => <span key={k}><b class={`s-${s.cls}`}>{s.show}</b>{s.word}</span>)}
        <span><b class="is-dif-key">□</b>framed: not reached yet by the planned numbers ({open} of {ENEMIES.length * TABLE_COLS.length})</span>
      </p>
    </>
  );
}

function Waves(): JSX.Element {
  const ps = PHASES.filter((p) => p.to != null);
  const after = PHASES.filter((p) => p.to == null);
  return (
    <>
      <H id="next-waves">{`A campaign of ${WAVES.length} waves in ${w(ps.length)} phases`}</H>
      <p>{PLAN.wavesLead}</p>
      <div class="bk-strip2" role="img" aria-label={ps.map((p) => `waves ${p.from} to ${p.to}: ${p.name}`).join('; ')}>
        {ps.map((p, i) => <div key={p.name} class={`ph-${i % 7}`} style={{ flex: (p.to ?? p.from) - p.from + 1 }}><b>{p.from}</b></div>)}
      </div>
      <ol class="bk-phases">
        {ps.map((p, i) => {
          const ws = WAVES.filter((w) => w.n >= p.from && w.n <= (p.to ?? 1e9));
          return (
            <li key={p.name} class={`ph-${i % 7}`}>
              <p class="bk-ph-h"><b>Waves {p.from} to {p.to}: {p.name}</b></p>
              <p class="bk-ph-n">{p.news.join(', ')}</p>
              {p.note ? <p class="bk-small">{p.note}</p> : null}
              <details class="bk-fold bk-wlist">
                <summary>The {ws.length} waves</summary>
                <ul>
                  {ws.map((w) => (
                    <li key={w.n} class={w.boss ? 'is-boss' : ''}>
                      <b>{w.lines[0] ?? `Wave ${w.n} · ${formationName(w.formation)}`}</b>
                      {w.lines.slice(1).map((l, k) => <span key={k}>{l}</span>)}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
        {after.map((p) => <li key={p.name} class="ph-0"><p class="bk-ph-h"><b>After wave {p.from - 1}: {p.name}</b></p>{p.note ? <p class="bk-small">{p.note}</p> : null}</li>)}
      </ol>

      <H id="next-formations">{`${FORMATIONS.length} formations`}</H>
      <p>{PLAN.formationsLead}</p>
      <div class="bk-fos">
        {FORMATIONS.map((f) => {
          const named = f.parts.filter((p) => p !== '*');
          const any = f.parts.length - named.length;
          return (
            <article key={f.id} class="bk-fo">
              <h4>{f.name} <em>from wave {f.from}</em></h4>
              <p class="bk-fo-q">{f.question}</p>
              <p class="bk-small">{[...named.map(enemyName), ...(any ? [any === 1 ? 'any one kind the run has shown' : `any ${any} kinds the run has shown`] : [])].join(', ')}. {f.rhythm.replace(/^./, (c) => c.toUpperCase())}.</p>
            </article>
          );
        })}
      </div>

      <H id="next-modifiers">Stronger versions: modifiers and tiers</H>
      <ul class="bk-mods">
        {MODIFIERS.map((m) => <li key={m.id}><b>{m.name}</b><span>{m.effect} <em>From wave {m.from}.</em></span></li>)}
      </ul>
      <ul class="bk-mods">
        {TIERS.map((t) => <li key={t.id}><b>{t.name}</b><span>{t.text.replace(/^./, (c) => c.toUpperCase())}. <em>From wave {t.from}.</em></span></li>)}
      </ul>
    </>
  );
}

function Bosses(): JSX.Element {
  const main = BOSSES.filter((b) => b.id !== 'harvester').length;
  return (
    <>
      <H id="next-bosses">{`${w(main, true)} bosses and the Harvester`}</H>
      <p>{PLAN.bossesLead}</p>
      <div class="bk-bos">
        {BOSSES.map((b) => (
          <article key={b.id} class="bk-bo">
            <div class="bk-bo-top">
              <div class="bk-bo-pic">{b.pic ? <img src={b.pic} alt={`${b.name}, concept model`} width={120} height={120} loading="lazy" decoding="async" /> : null}</div>
              <div>
                <h4>{b.name}</h4>
                <p class="bk-small">{b.waves.length > 1 ? `Waves ${b.waves.join(', ')}` : `Wave ${b.waves[0]}`}</p>
              </div>
            </div>
            <p>{b.fight}</p>
            <p class="bk-small"><b>Asks for:</b> {b.asks}</p>
            {b.phases.length ? <ol class="bk-bo-ph">{b.phases.map((p, i) => <li key={i}>{p}</li>)}</ol> : null}
            {b.states.length ? (
              <div class="bk-bo-st">
                {b.states.map((s) => <figure key={s.pic}><img src={s.pic} alt={`${b.name}: ${s.means}`} width={96} height={96} loading="lazy" decoding="async" /><figcaption>{s.means}</figcaption></figure>)}
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </>
  );
}

function Order(): JSX.Element {
  return (
    <>
      <H id="next-order">The order of work</H>
      <p>{PLAN.orderLead}</p>
      <ol class="bk-order">
        {PLAN.order.map((o, i) => <li key={i}><b>{i + 1}. {o.name}</b><span>{Array.isArray(o.does) ? o.does.join('; ') : o.does}</span>{o.size ? <em>{o.size}</em> : null}</li>)}
      </ol>
      {PLAN.risks.length ? <><h4 class="bk-sub">What could go wrong</h4><ul class="bk-bullets">{PLAN.risks.map((r, i) => <li key={i}>{r}</li>)}</ul></> : null}
    </>
  );
}

function Decisions(): JSX.Element {
  return (
    <>
      <H id="next-decided">What the owner decided</H>
      <p>{PLAN.decideLead}</p>
      <ol class="bk-dcs">
        {PLAN.decisions.map((d, i) => {
          const chosen = d.options.filter((o) => o.chosen);
          const rec = d.options.find((o) => o.recommended && !o.chosen);
          return (
            <li key={i}>
              <p class="bk-dc-q"><span>{i + 1}</span>{d.q}</p>
              {chosen.map((o) => <p key={o.name} class="bk-dc-a"><b>{o.name}</b>{o.what ? `: ${o.what}` : ''}</p>)}
              {rec ? <p class="bk-small">The lead had recommended: {rec.name}.</p> : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function NextChapter(): JSX.Element {
  return (
    <section id="next" class="bk-chapter bk-next">
      <div class="bk-planned" role="note">{PLANNED}</div>
      <p class="bk-kicker">Chapter 7</p>
      <h2>The next update</h2>
      <p class="bk-lead">{PLAN.title}. {PLAN.intro}</p>
      <p class="bk-state">{PLAN.state}</p>
      <div class="bk-five">{PLAN.lines.map((l) => <div key={l.head}><b>{l.head}</b><span>{l.text}</span></div>)}</div>
      <Enemies />
      <Guns />
      <Table />
      <Waves />
      <Bosses />
      <Order />
      <Decisions />
      <p class="bk-small bk-next-src">Read from the lead's plan data (concept/docs/next/data): plan.json, plan-overrides.json, combat.json, waves.json, art-c.json. Pictures: the concept models the owner approved.</p>
    </section>
  );
}

/** For the search: the planned enemies, bosses, formations and modifiers. */
export function planDocs(go: (id: string) => () => void): { title: string; where: string; body: string; go: () => void }[] {
  return [
    ...ENEMIES.map((e) => ({ title: e.name, where: 'Planned enemy', body: e.special, go: go('next-enemies') })),
    ...BOSSES.map((b) => ({ title: b.name, where: 'Planned boss', body: [b.fight, ...b.phases].join(' · '), go: go('next-bosses') })),
    ...FORMATIONS.map((f) => ({ title: f.name, where: 'Planned formation', body: `${f.question} ${f.rhythm}`, go: go('next-formations') })),
    ...MODIFIERS.map((m) => ({ title: m.name, where: 'Planned modifier', body: m.effect, go: go('next-modifiers') })),
  ];
}
