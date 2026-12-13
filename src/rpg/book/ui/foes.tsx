// Chapters 6 to 11: the enemies, how they defend themselves, their stronger versions, the bosses, the campaign of
// waves and targeting. Everything is read from the game's data through ../foes.ts; the sentences around the numbers
// are the book's.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { ArchetypeId, BossId, EnemyDef, EnemyId, ModifierId, OffspringId, WeaponId } from '../../contract';
import { ARCHETYPE_MARKS, BOSS_MARKS, DEFENCE_MARKS, MODIFIER_MARKS, OFFSPRING_MARKS, TARGET_MARKS, TIER_MARKS, WORD_MARKS } from '../../art/enemy-marks';
import { campaignWave } from '../../sim/waves';
import {
  ARCHETYPE_IDS, ARMOR_FLOOR, ARMOUR_STEPS, AREA_WEAPONS, BEAM_PACKET, BOSS_IDS, BOSSES, CAMPAIGN_WAVES, DEFAULT_TARGETING, ENDLESS_BOSSES, ENEMIES,
  FAMILIES, FORMATION_IDS, FORMATIONS, HARD_CAP, MODIFIER_IDS, MODIFIERS, OFFSPRING, OFFSPRING_IDS, PHASES, PROTECT_CAP, REPAIR_CAP, SHIELD, SHIELD_MULT,
  SPEED_AT_END, STATUS_FLOOR, TARGET_LABELS, TARGET_MODES, TIER_IDS, TIERS, TOUGH, WEAPON_IDS,
  abilityOf, armourWord, armoured, bossStates, bossWaves, campaign, firstWave, formationFirst, modifierFirst, n, num, offspringOf, ownArt, parentsOf, pct, portrait, repairing, shielded, tierFirst, words,
  type TargetMode,
} from '../foes';
import { FAIRNESS, FAIRNESS_SOURCE, SPAWNING_RULES } from '../fairness';
import { W, wname } from '../derive';
import { jump } from '../state';
import { Mark } from './mark';

const markOf = (id: EnemyId): string | undefined => ARCHETYPE_MARKS[id] ?? OFFSPRING_MARKS[id] ?? BOSS_MARKS[id];
const nameOf = (id: EnemyId): string => ENEMIES[id]?.name ?? id;
const pluralOf = (id: EnemyId): string => ENEMIES[id]?.plural ?? id;
const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const capFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- pieces ---------- */

function Pic({ id, size = 88 }: { id: EnemyId; size?: number }): JSX.Element {
  const src = portrait(id);
  return (
    <div class="bk-en-pic" style={{ minHeight: `${size}px` }}>
      {src ? <img src={src} alt={`${nameOf(id)}, concept model`} width={size - 4} height={size - 4} loading="lazy" decoding="async" /> : <Mark svg={markOf(id)} size={Math.round(size / 2)} label={nameOf(id)} />}
    </div>
  );
}

function Chips({ e }: { e: EnemyDef }): JSX.Element {
  return (
    <p class="bk-en-c">
      <span><b>{pct(e.hp)}</b> health</span>
      <span><b>{pct(e.speed)}</b> speed</span>
      {e.armour > 0 ? <span class="is-arm"><Mark svg={DEFENCE_MARKS.armour} size={13} /><b>{armourWord(e.armour)}</b> armour</span> : null}
      {e.shield > 0 ? <span class="is-sh"><Mark svg={DEFENCE_MARKS.shield} size={13} />shield <b>{pct(e.shield)}</b> of health</span> : null}
      {e.repair > 0 ? <span class="is-rep"><Mark svg={DEFENCE_MARKS.repair} size={13} />repairs <b>{pct(e.repair)}</b> a second</span> : null}
    </p>
  );
}

function Word({ e }: { e: EnemyDef }): JSX.Element {
  return <span class="bk-word"><Mark svg={WORD_MARKS[e.word]} size={13} />{e.word}</span>;
}

function EnemyCard({ id }: { id: ArchetypeId }): JSX.Element {
  const e = ENEMIES[id];
  const first = firstWave(id);
  const kids = offspringOf(id);
  return (
    <article class={`bk-en f-${e.family}`} id={`foe-${id}`}>
      <Pic id={id} />
      <div class="bk-en-t">
        <h4><Mark svg={markOf(id)} size={17} cls="bk-en-mk" />{e.name} <Word e={e} /></h4>
        <p class="bk-en-s">{e.line}</p>
        <p class="bk-en-r">{e.rule}</p>
        <Chips e={e} />
        {kids.length ? <p class="bk-en-a">Releases {list(kids.map((k) => pluralOf(k)))} (see Offspring).</p> : null}
        <p class="bk-en-w">{first ? `First in wave ${first}.` : 'Not in the campaign.'} {ownArt(id) ? 'Drawn with its own art.' : 'Drawn with a stand-in for now.'}</p>
      </div>
    </article>
  );
}

function OffspringCard({ id }: { id: OffspringId }): JSX.Element {
  const e = ENEMIES[id];
  return (
    <article class="bk-en f-offspring" id={`foe-${id}`}>
      <Pic id={id} size={72} />
      <div class="bk-en-t">
        <h4><Mark svg={markOf(id)} size={17} cls="bk-en-mk" />{e.plural}</h4>
        <p class="bk-en-s">{e.line}</p>
        <p class="bk-en-r">{e.rule}</p>
        <p class="bk-en-a">Released by {list(parentsOf(id))}.</p>
      </div>
    </article>
  );
}

/* ---------- 6. enemies ---------- */

export function EnemiesChapter(): JSX.Element {
  return (
    <section id="foes" class="bk-chapter bk-part">
      <p class="bk-kicker">Chapter 6</p>
      <h2>Enemies</h2>
      <p class="bk-lead">{capFirst(words(ARCHETYPE_IDS.length))} kinds of enemy in {words(FAMILIES.length)} families, each asking one clear question of a defence, and {words(OFFSPRING_IDS.length)} kinds of offspring that only ever come out of another enemy. Health and speed are counted against a Grunt of the same wave (100%).</p>
      <div class="bk-facts">
        <div><span class="bk-fact-n">{ARCHETYPE_IDS.length}</span><span>enemies</span></div>
        <div><span class="bk-fact-n">{OFFSPRING_IDS.length}</span><span>kinds of offspring</span></div>
        <div><span class="bk-fact-n">{BOSS_IDS.length}</span><span>bosses (chapter 9)</span></div>
        <div><span class="bk-fact-n">{MODIFIER_IDS.length}</span><span>modifiers (chapter 8)</span></div>
      </div>
      <p class="bk-small">Each card: the concept model, the enemy's mark, the word the wave bar shows for it, its one rule, and the first campaign wave it walks in. The words on the wave bar: {[...new Set(ARCHETYPE_IDS.map((a) => ENEMIES[a].word))].join(', ')}.</p>
      {FAMILIES.map((f) => (
        <div key={f.id} class={`bk-fam f-${f.id}`}>
          <h3 id={`fam-${f.id}`} class="bk-fam-h">{f.name} <span>{f.does}</span></h3>
          <div class="bk-ens">{f.list.map((a) => <EnemyCard key={a} id={a} />)}</div>
        </div>
      ))}
      <h3 id="foes-offspring">Offspring</h3>
      <p>Offspring walk at or behind the place their parent was, never spawn anything themselves and pay no gold: their parent pays for all of them.</p>
      <div class="bk-ens">{OFFSPRING_IDS.map((o) => <OffspringCard key={o} id={o} />)}</div>
    </section>
  );
}

/* ---------- 7. defences ---------- */

function DefBlock({ id, mark, title, children }: { id: string; mark: string | undefined; title: string; children: preact.ComponentChildren }): JSX.Element {
  return (
    <div class="bk-def" id={id}>
      <h3><Mark svg={mark} size={22} />{title}</h3>
      {children}
    </div>
  );
}

export function DefencesChapter(): JSX.Element {
  const cloak = abilityOf('phantom', 'cloak');
  const protect = abilityOf('guardian', 'protect');
  const aura = BOSSES.overlord.abilities.find((a) => a.id === 'protect');
  const spawners = ARCHETYPE_IDS.filter((a) => offspringOf(a).length);
  const disruptors = WEAPON_IDS.map((w) => ({ w, v: Number(W(w)?.base?.[`${w}.disrupt`] ?? 0) })).filter((g) => g.v > 0);
  const gunsBy = (stat: 'shieldMult' | 'armourPen'): { w: WeaponId; v: number }[] => WEAPON_IDS.map((w) => ({ w, v: Number(W(w)?.base?.[stat] ?? (stat === 'shieldMult' ? 1 : 0)) }));
  return (
    <section id="defences" class="bk-chapter">
      <p class="bk-kicker">Chapter 7</p>
      <h2>How enemies defend themselves</h2>
      <p class="bk-lead">Health, armour, shields, repair, cloak, protection and offspring: each a different question, each with a number and a limit.</p>

      <DefBlock id="def-health" mark={DEFENCE_MARKS.health} title="Health">
        <p>Taken straight off by every hit. Health is counted against a Grunt of the same wave. An enemy with at least {num(TOUGH)} times a Grunt's health, and every boss, counts as tough: the guns' bonuses against "enemies with a lot of health" mean these.</p>
      </DefBlock>

      <DefBlock id="def-armour" mark={DEFENCE_MARKS.armour} title="Armour">
        <p>A flat bite out of every hit, counted in standard bullets (a Gunner's bullet of the same wave). A hit always keeps at least {pct(ARMOR_FLOOR)} of itself, so many small hits lose most and one big hit loses little.</p>
        <ul class="bk-steps2">{ARMOUR_STEPS.map((s) => <li key={s.word}><b>{s.word}</b><span>{s.hits === 0 ? 'nothing' : `${num(s.hits)} ${s.hits === 1 ? 'bullet' : 'bullets'} off every hit`}</span></li>)}</ul>
        <p class="bk-small">Armoured: {list(armoured().map((e) => `${e.name} (${armourWord(e.armour)})`))}. {MODIFIERS.hardened.name} adds {num(MODIFIERS.hardened.armour ?? 0)}. A beam meets armour once per {num(BEAM_PACKET)} s of its damage; burning, pools, zones and elemental damage over time ignore it. Guns that ignore part of it: {list(gunsBy('armourPen').filter((g) => g.v > 0).map((g) => `${wname(g.w)} ${pct(g.v)}`)) || 'none'} (and some forms, chapter 3).</p>
      </DefBlock>

      <DefBlock id="def-shield" mark={DEFENCE_MARKS.shield} title="Shield">
        <p>A second bar over the health that takes damage first; armour protects the health, not the shield. Every ordinary shield comes back {num(SHIELD.delay)} s after the last hit, {pct(SHIELD.regen)} of it a second: keep the pressure on. Damage over time hurts a shield but does not reset its clock.</p>
        <p class="bk-small">Shielded: {list(shielded().map((e) => `${e.name} (${pct(e.shield)} of its health)`))}; {MODIFIERS.energized.name} gives {pct(MODIFIERS.energized.shield ?? 0)}. Against shields: {list(gunsBy('shieldMult').map((g) => `${wname(g.w)} x${num(g.v)}`))}. A tower's total stays between x{num(SHIELD_MULT.min)} and x{num(SHIELD_MULT.max)}.</p>
        {disruptors.length ? <p class="bk-small"><b>Disrupted</b> means one thing: a shield that cannot regrow for a while. {list(disruptors.map((g) => `A ${wname(g.w)} shot that breaks a shield leaves the enemy Disrupted for ${num(g.v)} s`))}: the shield waits that long on top of its own delay, whoever hits the enemy next, so the towers further along the lane find it bare. Some forms and pairings keep it down longer (chapters 3 and 4).</p> : null}
      </DefBlock>

      <DefBlock id="def-repair" mark={DEFENCE_MARKS.repair} title="Repair">
        <p>Health that comes back. All repair an enemy receives, its own and every healer's together, is capped at {pct(REPAIR_CAP)} of its health a second, so it can always be out-damaged. Repair never goes above full.</p>
        <p class="bk-small">{list(repairing().map((e) => `${e.name}: ${pct(e.repair)} of its own health a second`))}. {ENEMIES.medic.name}: {ENEMIES.medic.rule} {MODIFIERS.regenerative.name}: {pct(MODIFIERS.regenerative.repair ?? 0)} a second.</p>
      </DefBlock>

      <DefBlock id="def-cloak" mark={DEFENCE_MARKS.cloak} title="Cloak">
        {cloak ? <p>Phantoms are visible {num(n(cloak.visible))} s (the last {num(n(cloak.warn))} s flickering as a warning) and hidden {num(n(cloak.hidden))} s, the whole group in one rhythm. Nothing aims at a hidden enemy: no tower picks it, no chain jumps to it. Blasts, zones, lines, burning and shots already flying still hit, so it is never immune.</p> : null}
      </DefBlock>

      <DefBlock id="def-protect" mark={DEFENCE_MARKS.protection} title="Protection">
        <p>{protect ? `A Guardian takes ${pct(n(protect.share))} off the damage of every enemy within ${num(n(protect.radius))} tiles, never its own. ` : ''}{aura ? `The ${BOSSES.overlord.name} does the same with ${pct(n(aura.share))} within ${num(n(aura.radius))} tiles. ` : ''}Protection never adds up: the strongest counts, and it never goes above {pct(PROTECT_CAP)}.</p>
      </DefBlock>

      <DefBlock id="def-spawn" mark={DEFENCE_MARKS.spawn} title="Offspring">
        <ul class="bk-bullets">{spawners.map((a) => <li key={a}><b>{ENEMIES[a].name}:</b> {ENEMIES[a].rule}</li>)}<li><b>{MODIFIERS.volatile.name}:</b> {MODIFIERS.volatile.line}</li><li><b>{BOSSES.hive.name}:</b> {BOSSES.hive.rule}</li></ul>
        <p class="bk-small">At most {num(HARD_CAP)} enemies are alive at once; {num(OFFSPRING.reserve)} of those places are kept for offspring, which wait up to {num(OFFSPRING.wait)} s for one. Offspring ease in from their parent's speed over {num(OFFSPRING.ease)} s, can be hit at once, and the blast that killed their parent does not hit them.</p>
      </DefBlock>

      <DefBlock id="def-status" mark={MODIFIER_MARKS.resistant} title="Status resistance">
        <p>{MODIFIERS.resistant.name}: {MODIFIERS.resistant.line} {MODIFIERS.unstoppable.name}: {MODIFIERS.unstoppable.line} Never below x{num(STATUS_FLOOR)}: no enemy shrugs a status off completely. On champions and bosses stuns and slows are shorter, never nothing.</p>
      </DefBlock>

      <h3 id="def-fair">Fair by rule</h3>
      <p>As {FAIRNESS_SOURCE} writes them, and the fight enforces and tests them:</p>
      <ul class="bk-quote">{FAIRNESS.map((r) => <li key={r}>{r}</li>)}</ul>
      <p class="bk-small">The spawning rules:</p>
      <ol class="bk-quote is-num">{SPAWNING_RULES.map((r) => <li key={r}>{r}</li>)}</ol>
    </section>
  );
}

/* ---------- 8. stronger versions ---------- */

export function StrongerChapter(): JSX.Element {
  const never = (m: ModifierId): string => {
    const d = MODIFIERS[m];
    const parts = [
      ...(d.notEnemies ?? []).map((e) => pluralOf(e)),
      ...(d.notFamilies ?? []).map((f) => (f === 'offspring' ? 'offspring' : f === 'boss' ? 'bosses' : `${f} enemies`)),
      ...(d.notWith ?? []).map((x) => `with ${MODIFIERS[x].name}`),
    ];
    return parts.length ? `Never on ${list(parts)}.` : '';
  };
  return (
    <section id="stronger" class="bk-chapter">
      <p class="bk-kicker">Chapter 8</p>
      <h2>Stronger versions</h2>
      <p class="bk-lead">Later waves send the same enemies with modifiers on top. A modifier shows by its mark; a tier by its outline, size and mark. No new bodies: a Grunt stays a Grunt.</p>
      <h3 id="str-mods">The {words(MODIFIER_IDS.length)} modifiers</h3>
      <ul class="bk-mods">
        {MODIFIER_IDS.map((m) => {
          const d = MODIFIERS[m];
          const first = modifierFirst(m);
          return (
            <li key={m} id={`mod-${m}`}>
              <b><Mark svg={MODIFIER_MARKS[d.mark] ?? MODIFIER_MARKS[m]} size={16} />{d.name}</b>
              <span>{d.line} <em>{first ? `First in wave ${first}.` : `From wave ${d.from}.`} {never(m)}</em></span>
            </li>
          );
        })}
      </ul>
      <h3 id="str-tiers">Tiers</h3>
      <ul class="bk-mods">
        {TIER_IDS.filter((t) => TIERS[t].mods > 0).map((t) => {
          const d = TIERS[t];
          const first = tierFirst(t);
          return (
            <li key={t}>
              <b><Mark svg={TIER_MARKS[t]} size={16} />{d.name}</b>
              <span>{d.line} <em>{d.mods} {d.mods === 1 ? 'modifier' : 'modifiers'}{d.hp !== 1 ? `, health x${num(d.hp)}` : ''}{d.size !== 1 ? `, drawn x${num(d.size)}` : ''}. {first ? `First in wave ${first}.` : `From wave ${d.from}.`}</em></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- 9. bosses ---------- */

const share = (x: number): string => `${Math.round(x * 100)}%`;

function BossCard({ id }: { id: BossId }): JSX.Element {
  const b = BOSSES[id];
  const ws = bossWaves(id);
  const states = bossStates(id);
  const guard = campaign().find((w) => w.boss?.id === id)?.boss?.guards ?? [];
  const mods = campaign().filter((w) => w.boss?.id === id && w.boss.modifiers.length).map((w) => `wave ${w.wave}: ${w.boss!.tier === 'boss' ? '' : `${TIERS[w.boss!.tier as keyof typeof TIERS]?.name ?? w.boss!.tier}, `}${w.boss!.modifiers.map((m) => MODIFIERS[m].name).join(', ')}`);
  return (
    <article class="bk-bo" id={`boss-${id}`}>
      <div class="bk-bo-top">
        <div class="bk-bo-pic">{portrait(id) ? <img src={portrait(id)!} alt={`${b.name}, concept model`} width={120} height={120} loading="lazy" decoding="async" /> : null}</div>
        <div>
          <h4><Mark svg={BOSS_MARKS[id]} size={20} />{b.name}</h4>
          <p class="bk-small">{ws.length ? `${ws.length > 1 ? 'Waves' : 'Wave'} ${ws.join(', ')}` : 'Endless only'} · <Word e={b} /></p>
          <p class="bk-small">{ownArt(id) ? 'Drawn with its own art.' : 'Drawn with a stand-in for now.'}</p>
        </div>
      </div>
      <p>{b.line}</p>
      <p class="bk-en-r">{b.rule}</p>
      {b.phases.length > 1 ? (
        <ol class="bk-bo-ph">
          {b.phases.map((p, i) => <li key={i}><b>{p.name}</b>{p.at < 1 ? ` (from ${share(p.at)} health)` : ''}: {p.line}</li>)}
        </ol>
      ) : null}
      {b.cycle ? (
        <>
          <p class="bk-small"><b>By the clock</b>, over and over (a warning {num(b.cycle.warn)} s before each change):</p>
          <ol class="bk-bo-ph">{b.cycle.steps.map((s, i) => <li key={i}><b>{s.name}, {num(s.seconds)} s:</b> {s.line}</li>)}</ol>
        </>
      ) : null}
      {b.stagger > 0 ? <p class="bk-small">Each change of phase stalls it for {num(b.stagger)} s{b.staggerSpeed === 0 ? ', standing still' : ''}; it is never invulnerable and never heals back above a line it passed.</p> : null}
      {guard.length ? <p class="bk-small"><b>Guard:</b> {list(guard.map((g) => `${g.count} ${g.tier !== 'normal' ? `${TIERS[g.tier].name} ` : ''}${pluralOf(g.archetype)}`))}.</p> : null}
      {mods.length ? <p class="bk-small"><b>Carries modifiers:</b> {mods.join('; ')}.</p> : null}
      {states.length ? (
        <div class="bk-bo-st">{states.map((s) => <figure key={s.pic}><img src={s.pic} alt={`${b.name}: ${s.means}`} width={96} height={96} loading="lazy" decoding="async" /><figcaption>{s.means}</figcaption></figure>)}</div>
      ) : null}
    </article>
  );
}

export function BossesChapter(): JSX.Element {
  const main = BOSS_IDS.filter((b) => bossWaves(b).length === 1);
  return (
    <section id="bosses" class="bk-chapter">
      <p class="bk-kicker">Chapter 9</p>
      <h2>Bosses</h2>
      <p class="bk-lead">{capFirst(words(main.length))} bosses, each a test of one thing the run has taught, and the {BOSSES.harvester.name} as the mini-boss between them. Bosses follow the same fairness rules as every enemy.</p>
      <div class="bk-bos">{[...BOSS_IDS].sort((a, b) => (bossWaves(a)[0] ?? 999) - (bossWaves(b)[0] ?? 999)).map((id) => <BossCard key={id} id={id} />)}</div>
    </section>
  );
}

/* ---------- 10. the campaign ---------- */

export function CampaignChapter(): JSX.Element {
  const ws = campaign();
  const bw = ws.filter((w) => w.boss).map((w) => w.wave);
  const gaps = [...new Set(bw.slice(1).map((w, i) => w - bw[i]))];
  const every = gaps.length === 1 ? (gaps[0] === 10 ? 'every tenth wave' : `every ${gaps[0]} waves`) : `on waves ${bw.join(', ')}`;
  const ps = PHASES.filter((p) => p.to !== Infinity);
  const endlessPhase = PHASES.find((p) => p.to === Infinity);
  const endlessBosses = useMemo(() => {
    const out: { wave: number; id: BossId; rank: number }[] = [];
    for (let w = CAMPAIGN_WAVES + 1; w <= CAMPAIGN_WAVES + 10 * ENDLESS_BOSSES.length && out.length < ENDLESS_BOSSES.length; w++) {
      const s = campaignWave(w);
      if (s.boss) out.push({ wave: w, id: s.boss.id, rank: s.boss.rank });
    }
    return out;
  }, []);
  return (
    <section id="campaign" class="bk-chapter">
      <p class="bk-kicker">Chapter 10</p>
      <h2>The campaign</h2>
      <p class="bk-lead">A run is {num(CAMPAIGN_WAVES)} designed waves, the same for everyone, in {words(ps.length)} phases. A new enemy always comes alone first; mixed waves come later; a boss {every}. Clearing wave {num(CAMPAIGN_WAVES)} wins the campaign; endless play goes on after it for whoever wants.</p>
      <div class="bk-strip2" role="img" aria-label={ps.map((p) => `waves ${p.from} to ${p.to}: ${p.name}`).join('; ')}>
        {ps.map((p, i) => <div key={p.name} class={`ph-${i % 7}`} style={{ flex: p.to - p.from + 1 }}><b>{p.from}</b></div>)}
      </div>
      <ol class="bk-phases">
        {ps.map((p, i) => {
          const pw = ws.filter((w) => w.wave >= p.from && w.wave <= p.to);
          const news = pw.filter((w) => w.preview.newRule).map((w) => `${w.preview.isNew ? nameOf(w.preview.isNew) : w.preview.newRule.split(':')[0]} (${w.wave})`);
          const bosses = pw.filter((w) => w.boss).map((w) => `${nameOf(w.boss!.id)} (${w.wave})`);
          return (
            <li key={p.name} class={`ph-${i % 7}`}>
              <p class="bk-ph-h"><b>Waves {p.from} to {p.to}: {p.name}</b></p>
              {news.length ? <p class="bk-ph-n"><span class="bk-lbl">New</span>{news.join(', ')}</p> : null}
              {bosses.length ? <p class="bk-ph-n"><span class="bk-lbl">Bosses</span>{bosses.join(', ')}</p> : null}
              <details class="bk-fold bk-wlist">
                <summary>The {pw.length} waves</summary>
                <ul>
                  {pw.map((w) => (
                    <li key={w.wave} class={w.boss ? 'is-boss' : w.preview.newRule ? 'is-new' : ''}>
                      <b>{w.preview.text[0]}</b>
                      <span>{w.preview.text[1]}</span>
                      {w.preview.newRule ? <span class="bk-wl-new">New: {w.preview.newRule}</span> : null}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>
      <p class="bk-small">Each line is what the wave panel says before the wave: its number, formation and size, then the kinds with the most threat, the stronger versions and the defences that matter. Everyone walks a little faster as the run goes on: x{num(SPEED_AT_END)} by wave {num(CAMPAIGN_WAVES)}.</p>

      <h3 id="camp-win">The win, and endless</h3>
      <p>Clearing wave {num(CAMPAIGN_WAVES)} shows the win screen and sends no further wave. {endlessPhase ? `"${endlessPhase.name}" goes on from wave ${endlessPhase.from} with the same generator` : 'Endless goes on with the same generator'}, a boss {every} in the order {list(ENDLESS_BOSSES.map((b) => BOSSES[b].name))}, a rank stronger each round{endlessBosses.length ? ` (${endlessBosses.map((e) => `${e.wave}: ${nameOf(e.id)}`).join(', ')}, ...)` : ''}.</p>

      <h3 id="camp-formations">The {words(FORMATION_IDS.length)} formations</h3>
      <p>A formation is a wave's question. The wave bar names the one defence that matters; the formation's name and question are in the wave panel and here.</p>
      <div class="bk-fos">
        {FORMATION_IDS.map((fid) => {
          const f = FORMATIONS[fid];
          const named = f.parts.filter((p) => p.archetype !== '*').map((p) => `${pluralOf(p.archetype as ArchetypeId)} ${share(p.share)}`);
          const any = f.parts.filter((p) => p.archetype === '*').length;
          const first = formationFirst(fid);
          return (
            <article key={fid} class="bk-fo" id={`form-${fid}`}>
              <h4>{f.name} <em>{first ? `first in wave ${first}` : 'not used in the campaign'}</em></h4>
              <p class="bk-fo-q">{f.question}</p>
              <p class="bk-small">{[...named, ...(any ? [`${any === 1 ? 'any one kind' : `any ${words(any)} kinds`} the run has shown`] : [])].join(', ')}.</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- 11. targeting ---------- */

/** What each mode picks, in a line. The modes and their names are the fight's (TARGET_MODES, TARGET_LABELS); these
 *  lines are the book's own reading of the fight's rules (src/rpg/sim/contract.ts). */
const MODE_LINES: Record<Exclude<TargetMode, 'near'>, string> = {
  first: 'the enemy furthest along the lane, closest to the gate',
  last: 'the enemy furthest back',
  strong: 'the enemy with the most health',
  weak: 'the enemy with the least health',
  fast: 'the fastest enemy',
  support: 'Medics, Guardians and other supports',
  shielded: 'the enemy with the most shield',
  armoured: 'the enemy with the most armour',
  thickest: 'the thickest crowd, for a blast or a chain',
};

export function TargetingChapter(): JSX.Element {
  const modes = TARGET_MODES.filter((m): m is Exclude<TargetMode, 'near'> => m !== 'near');
  return (
    <section id="targeting" class="bk-chapter">
      <p class="bk-kicker">Chapter 11</p>
      <h2>Targeting</h2>
      <p class="bk-lead">Every tower chooses its target by one of {words(modes.length)} modes, set in its panel at any time. The specialised modes fall back to {TARGET_LABELS.first} when nothing in range matches.</p>
      <ul class="bk-modes">
        {modes.map((m) => <li key={m}><b><Mark svg={TARGET_MARKS[m]} size={18} />{TARGET_LABELS[m]}</b><span>{MODE_LINES[m]}{m === 'thickest' ? `: only for ${list(AREA_WEAPONS.map((w) => wname(w as WeaponId)))}` : ''}.</span></li>)}
      </ul>
      <h3 id="target-default">Where each gun starts</h3>
      <table class="bk-gun-t bk-deft">
        <thead><tr><th scope="col">Gun</th><th scope="col">Starts on</th><th scope="col">Modes</th></tr></thead>
        <tbody>{WEAPON_IDS.map((w) => <tr key={w}><th scope="row">{wname(w)}</th><td>{TARGET_LABELS[DEFAULT_TARGETING[w]]}</td><td>{modes.filter((m) => m !== 'thickest' || AREA_WEAPONS.includes(w)).length}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

/** For the search. */
export function foeDocs(): { title: string; where: string; body: string; go: () => void }[] {
  const go = (id: string) => (): void => jump(id);
  return [
    ...ARCHETYPE_IDS.map((a) => ({ title: ENEMIES[a].name, where: 'Enemy', body: `${ENEMIES[a].line} ${ENEMIES[a].rule}`, go: go(`foe-${a}`) })),
    ...OFFSPRING_IDS.map((o) => ({ title: ENEMIES[o].plural, where: 'Offspring', body: `${ENEMIES[o].line} ${ENEMIES[o].rule}`, go: go(`foe-${o}`) })),
    ...BOSS_IDS.map((b) => ({ title: BOSSES[b].name, where: 'Boss', body: [BOSSES[b].rule, ...BOSSES[b].phases.map((p) => `${p.name}: ${p.line}`)].join(' · '), go: go(`boss-${b}`) })),
    ...MODIFIER_IDS.map((m) => ({ title: MODIFIERS[m].name, where: 'Modifier', body: MODIFIERS[m].line, go: go(`mod-${m}`) })),
    ...FORMATION_IDS.map((f) => ({ title: FORMATIONS[f].name, where: 'Formation', body: FORMATIONS[f].question, go: go(`form-${f}`) })),
    ...TARGET_MODES.filter((m) => m !== 'near').map((m) => ({ title: TARGET_LABELS[m], where: 'Targeting', body: MODE_LINES[m as Exclude<TargetMode, 'near'>], go: go('targeting') })),
  ];
}
