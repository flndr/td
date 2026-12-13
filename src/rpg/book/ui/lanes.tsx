// The book's reading of the lanes shape (concept/docs/TOWER_RPG_LANES.md): plain lists, no tree drawings. The
// rules a player meets; per weapon its four lanes, three forms (picture, sentence, best, price) with their
// upgrades and what it adds as a second weapon; per pairing its name, lane, two synergies and their bars.
// Found in the data by the contract's fields (src/rpg/ui/shape.ts), the same reading as the tower's screen.
import type { JSX } from 'preact';
import { SHAPE, type NodeDef, type PairDef, type WeaponId } from '../../contract';
import { Portrait } from '../../ui/portrait';
import { gatewayOf, pairShape, shapeOf } from '../../ui/shape';
import { RULES, W, mechText, MECHS, wname } from '../derive';
import { ELEMENT_IDS, ELEMENT_RULES, POINTS_TOTAL, STEPS_PER_TREE } from '../elements';
import { jump } from '../state';
import { bandText, level1 } from './guns';
import { Pending } from './common';

const steps = (n: NodeDef): string => n.ranks.map((r) => r.text).filter((t, i, a) => i === 0 || i === a.length - 1).join(' … ');
const lastText = (n: NodeDef): string => n.ranks[n.ranks.length - 1]?.text ?? '';

export function LaneRules(): JSX.Element {
  return (
    <>
      <h3 id="rules-lanes">What a tower can buy</h3>
      <ul class="bk-bullets">
        <li><b>Four lanes on every tower</b>, same place, colour and name: <b class="ln-speed">Speed</b> (fire rate), <b class="ln-power">Power</b> (damage), <b class="ln-reach">Reach</b> (range), <b class="ln-spread">Spread</b> (hits more enemies, each weapon in its own way). {SHAPE.laneSteps} steps each, one point a step, no conditions.</li>
        <li><b>A form at level {RULES.keystoneLevel}</b>: a free choice of the weapon's three forms, {SHAPE.formCost} points, one per tower. Each shows the tower it makes, one sentence, what it is best against and its price.</li>
        <li><b>{SHAPE.upgrades} upgrades per form</b>, {SHAPE.upgradeRanks} ranks each, one point a rank, open once the form is owned.</li>
        <li><b>A second weapon from level {RULES.gateway.level}</b> ({RULES.gateway.cost} points): it adds ONE thing to every attack, named by one word, and a bar of {SHAPE.secondLaneSteps} steps that strengthens it. A pairing is called “&lt;adds&gt; &lt;what the tower fires&gt;”.</li>
        <li><b>A synergy from level {RULES.hybridKeystoneLevel}</b> ({SHAPE.synergyCost} points): the pairing offers {SHAPE.synergies}; the tower picks one, with its own bar of {SHAPE.barSteps} steps.</li>
        <li><b>An element from level {ELEMENT_RULES.level}</b>, after the form: a free choice of {ELEMENT_IDS.length}, one per tower, with its base effect at once and a tree of {STEPS_PER_TREE} steps paid from element points of their own ({POINTS_TOTAL} by level {RULES.levelCap}). Changed between waves only, free. <button class="bk-link-btn" onClick={() => jump('elements')}>Chapter 5</button></li>
        <li>Nothing is triggered by hand in the fight. Resetting a tower's points is free.</li>
      </ul>
      <p class="bk-small">So a tower's build is its weapon, four lanes, a form with its upgrades, a second weapon with a synergy, and an element with its tree. Lanes, form, upgrades, second weapon and synergy together cost {4 * SHAPE.laneSteps + SHAPE.formCost + SHAPE.upgrades * SHAPE.upgradeRanks + RULES.gateway.cost + SHAPE.secondLaneSteps + SHAPE.synergyCost + SHAPE.barSteps} points; a tower has {RULES.levelCap * RULES.pointsPerLevel}. So nobody fills all four lanes. The element tree is paid apart: {POINTS_TOTAL} element points against {ELEMENT_RULES.branches * ELEMENT_RULES.branchCost} for a whole tree.</p>
    </>
  );
}

export function LaneWeapon({ w }: { w: WeaponId }): JSX.Element {
  const sh = shapeOf(w);
  const d = W(w);
  if (!sh) return <Pending>The {wname(w)} is being rebuilt into lanes and forms.</Pending>;
  const gate = gatewayOf(w);
  return (
    <>
      <h3 id={`w-${w}-primary`} class="bk-treeh t-p"><span class="bk-swatch" />Lanes</h3>
      <ul class="bk-lanes">
        {sh.lanes.map((n) => <li key={n.id}><b class={`ln-${n.lane}`}>{n.name}</b> <span class="bk-small">{n.ranks.length} steps:</span> {steps(n)}</li>)}
      </ul>
      <h3 class="bk-treeh t-p"><span class="bk-swatch" />Forms, from level {RULES.keystoneLevel}</h3>
      {sh.forms.map((f) => (
        <article key={f.id} class="bk-form" id={`f-${f.id}`}>
          <Portrait weapon={w} spec={f.path ?? null} secondary={null} class="bk-form-pic" frame={0.8} label={f.name} />
          <div>
            <p class="bk-form-n">{f.name} {f.best ? <span class="bk-best">{f.best}</span> : null} <span class="bk-small">{f.cost[0]} points</span></p>
            {f.band ? <p class="bk-small">Its own rhythm: {bandText(f.band, level1(w).salvo > 1)}.</p> : null}
            <p>{f.ranks[0]?.text}</p>
            {f.tradeoff ? <p class="bk-price">Price: {f.tradeoff}</p> : null}
            {f.grants?.map((g) => { const m = MECHS.get(g); return m ? <p key={g} class="bk-small"><b>{m.name}:</b> {mechText(m, f.ranks[0]?.mods, d.base)}</p> : null; })}
            <ul class="bk-ups">
              {sh.upgrades(f).map((u) => <li key={u.id}><b>{u.name}</b> · {lastText(u)} <span class="bk-small">(at {u.ranks.length} ranks)</span></li>)}
            </ul>
          </div>
        </article>
      ))}
      <h3 id={`w-${w}-secondary`} class="bk-treeh t-s"><span class="bk-swatch" />As a second weapon</h3>
      <p><span class="bk-lbl">Adds</span><b class="bk-sigbig">{d.secondary.adds}:</b> {d.secondary.signature}</p>
      <p class="bk-small">Any other tower can take it from level {RULES.gateway.level}{gate ? ` (${gate.name}, ${RULES.gateway.cost} points)` : ''}; what it does on that tower is written in each pairing (chapter 4).</p>
    </>
  );
}

/** A pairing's page in the lanes shape; an old-shape pairing gets the placeholder line. */
export function LanePair({ p }: { p: PairDef }): JSX.Element {
  const ps = pairShape(p.primary, p.secondary);
  if (!ps) return <Pending>{p.name}: this pairing is being rebuilt.</Pending>;
  return (
    <>
      <p class="bk-lead">{p.gateway.text || p.text}</p>
      <p class="bk-small">From level {RULES.gateway.level}, {RULES.gateway.cost} points. {p.role}</p>
      {ps.lane ? <p><span class="bk-lbl">Lane</span><b>{ps.lane.name}</b> · {ps.lane.ranks.length} steps: {steps(ps.lane)}</p> : null}
      <h3 class="bk-treeh t-x"><span class="bk-swatch" />Synergies, from level {RULES.hybridKeystoneLevel} (one of {ps.synergies.length})</h3>
      {ps.synergies.map((k) => {
        const bar = ps.bar(k);
        return (
          <article key={k.id} class="bk-kcard" id={`k-${k.id}`}>
            <p class="bk-kcard-n">{k.name} {k.best ? <span class="bk-best">{k.best}</span> : null}</p>
            <p>{k.ranks[0]?.text}</p>
            {k.tradeoff ? <p class="bk-price">Price: {k.tradeoff}</p> : null}
            {bar ? <p class="bk-small"><b>Bar</b>, {bar.ranks.length} steps: {steps(bar)}</p> : null}
          </article>
        );
      })}
    </>
  );
}
