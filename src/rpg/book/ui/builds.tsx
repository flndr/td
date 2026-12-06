// Chapter 5, example builds through the model, and chapter 6, the consistency page.
import type { JSX } from 'preact';
import type { NodeId, Sheet, StatLine, WeaponId } from '../../contract';
import { attempt, modelStatus, type BuildResult } from '../builds';
import { BUDGET, buildFindings, globalFindings, spreadFindings, weaponFindings, type Finding } from '../checks';
import { NODES, RULES, WEAPON_IDS, anchor, baseDps, isStub, pairOf, primaryTree, secondaryTree, totals, treeOfId, wname } from '../derive';
import * as M from '../../model';
import { builds, jump, openPair } from '../state';
import { Chip, Pending } from './common';

const dpsOf = (s: Sheet | undefined): number | null => {
  const l = s?.lines?.find((x) => x.id === 'dps');
  return l && Number.isFinite(l.value) ? l.value : null;
};
const line = (s: Sheet | undefined, id: string): StatLine | undefined => s?.lines?.find((x) => x.id === id);

export function BuildsChapter(): JSX.Element {
  const all = builds.value;
  const status = modelStatus();
  const broken = status.filter((s) => !s.ok);
  return (
    <section id="builds" class="bk-chapter">
      <p class="bk-kicker">Chapter 5</p>
      <h2>Example builds at level {RULES.levelCap}</h2>
      <p>Each build is bought point by point through the rules model, from level 1 to {RULES.levelCap}, following one priority order made the same way for every weapon: a specialist fills one path, takes its keystone as soon as it opens, then finishes the path and buys the rest; a hybrid fills one path, takes the gateway, then whatever the pairing's nodes ask for in both trees, the hybrid nodes and one hybrid keystone. If the next thing in the order only lacks points, the tower saves for it. Direct DPS counts guaranteed hits only; chains, areas and stacks are listed apart.</p>
      {broken.length ? <Pending>The rules model is not finished: {broken.map((s) => s.name).join(', ')} {broken.length === 1 ? 'does' : 'do'} not work yet ({broken[0].err}). The builds appear here by themselves when it is.</Pending> : null}
      {!all ? <Pending>Computing the builds…</Pending> : WEAPON_IDS.map((w) => <WeaponBuilds key={w} w={w} list={all[w] ?? []} />)}
    </section>
  );
}

function WeaponBuilds({ w, list }: { w: WeaponId; list: BuildResult[] }): JSX.Element {
  const stub = isStub(w);
  const ok = list.filter((b) => b.ok);
  const failed = list.filter((b) => !b.ok);
  const strip = ok.find((b) => b.plan.kind === 'hybrid') ?? ok[0];
  const l1 = attempt(() => M.sheet(M.newBuild(w, 1)));
  const rows: { id: string; label: string }[] = [];
  for (const b of ok) for (const l of b.sheet?.lines ?? []) if (!rows.some((r) => r.id === l.id)) rows.push({ id: l.id, label: l.label });
  return (
    <div id={`builds-${w}`} class="bk-wbuilds">
      <h3>{wname(w)}</h3>
      {stub ? <Pending>The {wname(w)} is being designed; no builds yet.</Pending> : !list.length ? <Pending>No plans could be made from the data.</Pending> : (
        <>
          {failed.length ? <Pending>{failed.length === list.length ? 'Pending' : `${failed.length} of ${list.length} builds pending`}: the model says “{failed[0].err}”.</Pending> : null}
          {ok.length ? (
            <>
              <div class="bk-tablebox" role="region" aria-label={`${wname(w)} builds compared`} tabIndex={0}>
                <table class="bk-cmp">
                  <thead>
                    <tr><th />
                      <th class="is-l1">Level 1</th>
                      {ok.map((b) => <th key={b.plan.key} class={b.plan.kind === 'hybrid' ? 'is-hy' : ''}>{b.plan.kind === 'hybrid' ? b.plan.pair?.name : b.plan.title.replace(' specialist', '')}<small>{b.plan.kind === 'hybrid' ? `+ ${wname(b.plan.pair!.secondary)} · ${b.plan.keystone?.name ?? ''}` : 'specialist'}</small></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} class={r.id === 'dps' ? 'is-dps' : ''}>
                        <th>{r.label}</th>
                        <td class="is-l1">{l1.ok ? line(l1.v, r.id)?.text ?? '—' : '—'}</td>
                        {ok.map((b) => <td key={b.plan.key}>{line(b.sheet, r.id)?.text ?? '—'}</td>)}
                      </tr>
                    ))}
                    <tr class="is-pts"><th>Specialization</th><td class="is-l1">—</td>{ok.map((b) => <td key={b.plan.key}>{b.sheet?.spec?.keystoneName ?? '—'}</td>)}</tr>
                    <tr class="is-pts"><th>Synergy</th><td class="is-l1">—</td>{ok.map((b) => <td key={b.plan.key}>{b.sheet?.synergy?.name ?? '—'}</td>)}</tr>
                    <tr class="is-pts"><th>Points: {wname(w)} tree</th><td class="is-l1">0</td>{ok.map((b) => <td key={b.plan.key}>{b.points.p}</td>)}</tr>
                    <tr class="is-pts"><th>Points: secondary</th><td class="is-l1">—</td>{ok.map((b) => <td key={b.plan.key}>{b.plan.pair ? b.points.s : '—'}</td>)}</tr>
                    <tr class="is-pts"><th>Points: pairing</th><td class="is-l1">—</td>{ok.map((b) => <td key={b.plan.key}>{b.plan.pair ? b.points.x : '—'}</td>)}</tr>
                    <tr class="is-pts"><th>Unspent</th><td class="is-l1">{l1.ok ? l1.v.pointsFree : '—'}</td>{ok.map((b) => <td key={b.plan.key}>{b.sheet?.pointsFree ?? '—'}</td>)}</tr>
                  </tbody>
                </table>
              </div>
              <div class="bk-bcards">
                {ok.map((b) => <BuildCard key={b.plan.key} b={b} />)}
              </div>
              {strip ? <Strip b={strip} /> : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

function BuildCard({ b }: { b: BuildResult }): JSX.Element {
  const s = b.sheet;
  const dps = dpsOf(s);
  const total = Math.max(1, b.points.p + b.points.s + b.points.x);
  const cond = s?.mechanics ?? [];
  return (
    <article class={`bk-bcard${b.plan.kind === 'hybrid' ? ' is-hy' : ''}`}>
      <p class="bk-small">{b.plan.kind === 'hybrid' ? `Hybrid with ${wname(b.plan.pair!.secondary)}` : 'Pure specialist'}</p>
      <h4>{b.plan.title}</h4>
      <p class="bk-bdps"><span>{dps != null ? Math.round(dps).toLocaleString('en-US') : '—'}</span> direct DPS</p>
      <div class="bk-pbar" aria-label={`Points: ${b.points.p} primary, ${b.points.s} secondary, ${b.points.x} pairing`}>
        <span class="t-p" style={{ flexGrow: b.points.p }}>{b.points.p}</span>
        {b.points.s ? <span class="t-s" style={{ flexGrow: b.points.s }}>{b.points.s}</span> : null}
        {b.points.x ? <span class="t-x" style={{ flexGrow: b.points.x }}>{b.points.x}</span> : null}
      </div>
      <p class="bk-small">{total} points spent: {b.points.p} in the primary tree{b.plan.pair ? `, ${b.points.s} in the ${wname(b.plan.pair.secondary)} mastery, ${b.points.x} in the pairing` : ''}.</p>
      <p><span class="bk-lbl">Specialization</span>{s?.spec?.keystoneName ?? 'none'}</p>
      {b.plan.pair ? <p><span class="bk-lbl">Synergy</span><span class="bk-syn">{s?.synergy?.name ?? 'none'}</span></p> : null}
      {b.missed.length ? <p class="bk-warnline">Not reached by level {RULES.levelCap}: {b.missed.join(', ')}.</p> : null}
      {cond.length ? (
        <div class="bk-mechs">
          <span class="bk-lbl">Mechanics on ({cond.length})</span>
          {cond.map((m) => <p key={m.def.id} class="bk-mech"><b>{m.def.name}</b> — {m.text}{m.lines?.length ? <span class="bk-small"> ({m.lines.map((l) => `${l.label} ${l.text}`).join(', ')})</span> : null}</p>)}
        </div>
      ) : null}
      <details class="bk-fold">
        <summary>How the points were chosen</summary>
        <p>{b.plan.how}</p>
      </details>
    </article>
  );
}

function Strip({ b }: { b: BuildResult }): JSX.Element {
  const byLevel = new Map<number, typeof b.buys>();
  for (const x of b.buys) byLevel.set(x.level, [...(byLevel.get(x.level) ?? []), x]);
  const rows: JSX.Element[] = [];
  let gapFrom = 0;
  const flushGap = (to: number): void => {
    if (gapFrom && to > gapFrom) rows.push(<li key={`g${gapFrom}`} class="bk-strip-gap"><span class="bk-strip-lv">{gapFrom === to - 1 ? `Lv ${gapFrom}` : `Lv ${gapFrom}–${to - 1}`}</span><span>saving points</span></li>);
    gapFrom = 0;
  };
  for (let L = 1; L <= RULES.levelCap; L++) {
    const list = byLevel.get(L);
    if (!list) { if (!gapFrom) gapFrom = L; continue; }
    flushGap(L);
    rows.push(
      <li key={L}>
        <span class="bk-strip-lv">Lv {L}</span>
        <span class="bk-strip-buys">
          {list.map((x, i) => {
            const n = NODES.get(x.id);
            const tree = treeOfId(x.id);
            const tone = tree.startsWith('p:') ? 'p' : tree.startsWith('s:') ? 's' : 'x';
            const max = n?.def.ranks?.length ?? 1;
            return <span key={i} class={`bk-buy t-${tone}${n && (n.def.kind === 'keystone' || n.def.kind === 'hybridKeystone' || n.def.kind === 'gateway') ? ' is-key' : ''}`}>{n?.def.name ?? x.id}{max > 1 ? ` ${x.rank}/${max}` : ''}<small>{x.cost}</small></span>;
          })}
        </span>
      </li>,
    );
  }
  flushGap(RULES.levelCap + 1);
  return (
    <details class="bk-fold bk-strip">
      <summary>Level by level: {b.plan.title} <span class="bk-h-n">tap to open</span></summary>
      <p class="bk-small">What was bought at each level, with its cost. <span class="bk-wn t-p">Primary</span>, <span class="bk-wn t-s">secondary</span>, <span class="bk-wn t-x">pairing</span>.</p>
      <ol>{rows}</ol>
    </details>
  );
}

/* ---------- 6. consistency ---------- */

export function ChecksChapter(): JSX.Element {
  const all = builds.value;
  const findings = new Map<WeaponId, Finding[]>(WEAPON_IDS.map((w) => [w, weaponFindings(w)]));
  const glob = globalFindings();
  const cap = RULES.levelCap * RULES.pointsPerLevel;
  const dps = WEAPON_IDS.map((w) => {
    const l1 = attempt(() => M.sheet(M.newBuild(w, 1)));
    const list = (all?.[w] ?? []).filter((b) => b.ok);
    return { w, l1: l1.ok ? dpsOf(l1.v) : null, base: baseDps(w), list };
  });
  const bf = [
    ...buildFindings(dps.flatMap((d) => d.list.map((b) => ({ w: d.w, title: b.plan.title, stats: b.sheet?.stats ?? {}, free: b.sheet?.pointsFree ?? 0, missed: b.missed })))),
    ...spreadFindings(dps.map((d) => ({ w: d.w, specs: d.list.filter((b) => b.plan.kind === 'specialist').map((b) => ({ title: b.plan.title, dps: dpsOf(b.sheet) ?? 0 })) }))),
  ];
  const builtAll = dps.flatMap((d) => d.list.map((b) => ({ w: d.w, b, v: dpsOf(b.sheet) ?? 0 })));
  const notes: string[] = [];
  if (builtAll.length) {
    const top = [...builtAll].sort((a, b) => b.v - a.v);
    notes.push(`Strongest example build: ${wname(top[0].w)}, ${top[0].b.plan.title}, ${Math.round(top[0].v)} direct DPS; weakest: ${wname(top[top.length - 1].w)}, ${top[top.length - 1].b.plan.title}, ${Math.round(top[top.length - 1].v)}.`);
    for (const d of dps) {
      const spec = d.list.filter((b) => b.plan.kind === 'specialist').map((b) => dpsOf(b.sheet) ?? 0);
      const hy = d.list.filter((b) => b.plan.kind === 'hybrid').map((b) => dpsOf(b.sheet) ?? 0);
      if (spec.length && hy.length) {
        const s = Math.max(...spec), h = Math.max(...hy);
        const r = h / Math.max(1, s);
        if (r > 1.25) notes.push(`${wname(d.w)}: the best hybrid has ${Math.round((r - 1) * 100)}% more direct DPS than the best specialist; specialists may fall behind (before counting chains and areas).`);
        else if (r < 0.7) notes.push(`${wname(d.w)}: the best hybrid has only ${Math.round(r * 100)}% of the best specialist's direct DPS; its value must come from conditional damage.`);
      }
    }
  }
  return (
    <section id="checks" class="bk-chapter">
      <p class="bk-kicker">Chapter 6</p>
      <h2>Consistency</h2>
      <p>For the lead and the owner: the data checked against the designers' rules (src/rpg/data/README.md) and the example builds side by side. Problems break a rule; notes are worth a look.</p>

      <h3 id="checks-budgets">Tree budgets</h3>
      <div class="bk-tablebox" role="region" aria-label="Tree budgets" tabIndex={0}>
        <table class="bk-cmp bk-budget">
          <thead><tr><th /><th>Primary tree<small>rule {BUDGET.primary[0]}–{BUDGET.primary[1]}</small></th><th>One tower can own<small>vs {cap}</small></th><th>Secondary<small>rule {BUDGET.secondary[0]}–{BUDGET.secondary[1]}</small></th><th>Pairings<small>designed</small></th></tr></thead>
          <tbody>
            {WEAPON_IDS.map((w) => {
              if (isStub(w)) return <tr key={w}><th>{wname(w)}</th><td colSpan={4} class="bk-muted">being designed</td></tr>;
              const t = totals(primaryTree(w));
              const st = secondaryTree(w);
              const s = totals(st);
              const sPts = s.all - (st.nodes[0]?.kind === 'gateway' ? (st.nodes[0].cost?.[0] ?? 0) : 0);
              const pairs = WEAPON_IDS.filter((x) => x !== w && !!pairOf(w, x)).length;
              const bad = (v: number, r: readonly [number, number]): string => (v < r[0] || v > r[1] ? 'is-bad' : '');
              return (
                <tr key={w}>
                  <th>{wname(w)}</th>
                  <td class={bad(t.all, BUDGET.primary)}>{t.all}</td>
                  <td>{t.reachable}</td>
                  <td class={bad(sPts, [BUDGET.secondary[0], BUDGET.secondary[1] + 4])}>{sPts}</td>
                  <td class={pairs < 5 ? 'is-bad' : ''}>{pairs} of 5</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="bk-small">Secondary: every node besides the gateway, keystones included (the rule counts 16–20 besides the gateway, plus optional keystones). Red: outside the rule.</p>

      <h3 id="checks-dps">Direct DPS side by side</h3>
      <div class="bk-tablebox" role="region" aria-label="DPS by weapon" tabIndex={0}>
        <table class="bk-cmp">
          <thead><tr><th /><th>Base<small>no crits</small></th><th>Level 1<small>model</small></th><th>vs {BUDGET.yardstickDps}</th><th>Specialists, Lv {RULES.levelCap}</th><th>Hybrids, Lv {RULES.levelCap}</th></tr></thead>
          <tbody>
            {dps.map((d) => (
              <tr key={d.w}>
                <th>{wname(d.w)}{isStub(d.w) ? <small>placeholder</small> : null}</th>
                <td>{d.base != null ? Math.round(d.base) : '—'}</td>
                <td>{d.l1 != null ? Math.round(d.l1) : 'pending'}</td>
                <td>{d.l1 != null ? `${Math.round((d.l1 / BUDGET.yardstickDps) * 100)}%` : d.base != null ? `${Math.round((d.base / BUDGET.yardstickDps) * 100)}%*` : '—'}</td>
                <td>{d.list.filter((b) => b.plan.kind === 'specialist').map((b) => Math.round(dpsOf(b.sheet) ?? 0)).join(' · ') || (isStub(d.w) ? '—' : 'pending')}</td>
                <td>{d.list.filter((b) => b.plan.kind === 'hybrid').map((b) => Math.round(dpsOf(b.sheet) ?? 0)).join(' · ') || (isStub(d.w) ? '—' : 'pending')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="bk-small">The yardstick is the Gunner's {BUDGET.yardstickDps} direct DPS at level 1; weapons that hit several enemies are meant to have less of it. {dps.some((d) => d.l1 == null) ? '* from the base numbers, while the model is pending. ' : ''}Placeholders carry stand-in numbers.</p>
      {notes.length ? <ul class="bk-bullets">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}

      <h3 id="checks-findings">Findings</h3>
      <FindingSummary findings={[...glob, ...bf, ...[...findings.values()].flat()]} />
      {glob.length ? <FindingList title="All data and the owner's names" list={glob} /> : null}
      {all ? <FindingList title="Example builds" list={bf} /> : null}
      {WEAPON_IDS.map((w) => <FindingList key={w} title={wname(w)} list={findings.get(w) ?? []} />)}
    </section>
  );
}


function FindingSummary({ findings }: { findings: Finding[] }): JSX.Element {
  const problems = findings.filter((f) => f.level === 'problem').length;
  const noKey = findings.filter((f) => /has no hybrid keystone/.test(f.text)).length;
  const noEffect = findings.filter((f) => /changes nothing/.test(f.text)).length;
  const words = findings.filter((f) => /does not show the number/.test(f.text)).length;
  const missing = findings.filter((f) => /is not designed yet/.test(f.text)).length;
  return (
    <ul class="bk-bullets">
      <li>{problems ? <b>{problems} problem{problems === 1 ? '' : 's'} break a rule of the README.</b> : 'No finding breaks a rule of the README.'}</li>
      <li>{missing ? `${missing} pairing${missing === 1 ? ' is' : 's are'} not designed yet.` : 'All thirty pairings are designed.'} {noKey ? `${noKey} pairing${noKey === 1 ? ' has' : 's have'} no hybrid keystone.` : 'Every designed pairing has at least one hybrid keystone.'}</li>
      <li>{words} rank text{words === 1 ? '' : 's'} do not print the number their modifier carries. Most say it another way (“every 8th hit”, “all armour”); they are listed per weapon so a designer can check each.</li>
      {noEffect ? <li>{noEffect} node{noEffect === 1 ? '' : 's'} change nothing on the sheet (no modifier, no mechanic).</li> : null}
    </ul>
  );
}

function FindingList({ title, list }: { title: string; list: Finding[] }): JSX.Element {
  const problems = list.filter((f) => f.level === 'problem');
  const notes = list.filter((f) => f.level === 'note');
  const go = (f: Finding): void => {
    if (!f.anchor) return;
    const tree = treeOfId(f.anchor as NodeId);
    if (tree.startsWith('x:')) { openPair.value = tree.slice(2) as never; return; }
    jump(anchor(f.anchor));
  };
  return (
    <details class="bk-fold bk-findings" open={problems.length > 0 && problems.length < 12}>
      <summary>{title} <Chip tone={problems.length ? 'warn' : 'ok'}>{problems.length} problem{problems.length === 1 ? '' : 's'}</Chip> <Chip tone="muted">{notes.length} note{notes.length === 1 ? '' : 's'}</Chip></summary>
      {!list.length ? <p class="bk-small">Nothing found.</p> : (
        <ul>
          {[...problems, ...notes].map((f, i) => (
            <li key={i} class={`bk-f is-${f.level}`}>
              <span class="bk-f-tag">{f.level === 'problem' ? 'Problem' : 'Note'}</span>
              <span>{f.text}{f.anchor ? <> <button class="bk-link-btn" onClick={() => go(f)}>show</button></> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
