// The mastery preview page: a thin host around the machine screen (embed.tsx). It owns what a game would own:
// the machine (store.ts), its numbers (numbers.ts: the simulation's sandbox, or a stand-in), and the things only
// a preview has: preset machines that build themselves, sharing by code, a free level stepper and world age.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PresetBuild } from './contract';
import { ITEMS, ITEM_RULES } from './data/items';
import { MASTERY_RULES, PRESET_BUILDS } from './data/rules';
import { MachineScreen } from './embed';
import { CloseI, CopyI, GoldI, LaneGlyph, NextI, PlayI, PresetI, ResetI, ShareI, SkipI, UndoI } from './glyphs';
import { GRADES, TREE, ageName, encode, installCost, lanesOf, levelCap, levelGold, levelGoldSum, maxLanes, numeral, overdriveAt, pairOf } from './model';
import { numbersFor } from './numbers';
import { buildText, copyText, linkFor, loadText } from './share';
import {
  build, buyNode, canUndo, fitItem, follow, followPreset, levelStep, levelStepGold, message, plan, planName, playPreset, playing, presetId, pts, quickBuy, refundNode,
  dismissHint, hint, reset, say, setAge, setLevel, sheet, stopPlay, story, takeOff, tryPair, undo, view,
} from './store';
import { MiniTree } from './tree';
import { Hex, fmt } from './windows';
import { numberWord } from './views';

const RULES = MASTERY_RULES;
/** Built for the website (VITE_SITE=1, at <site>/tree/): links to the site's other pages, relative to this one. */
const SITE = !!import.meta.env.VITE_SITE;
const reducedMotion = (): boolean => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// ---------- presets ----------
function PresetCard({ p }: { p: PresetBuild }): JSX.Element {
  const set = new Set<string>(p.nodes);
  const run = lanesOf({ level: p.level, worldAge: p.worldAge, nodes: p.nodes });
  const pair = run.length >= 2 ? pairOf(run[0], run[1]) : null;
  const cur = presetId.value === p.id;
  return (
    <li class={'mt-pre' + (cur ? ' is-cur' : '')}>
      <div class="mt-pre-top">
        <div class="mt-pre-name">
          <b>{p.name}</b>
          <span>Level {p.level} · {ageName(p.worldAge)}</span>
        </div>
        {pair ? <Hex a={TREE.lane[run[0]].colour} b={TREE.lane[run[1]].colour} state="owned" size={40} /> : <MiniTree nodes={set} label={`Shape of ${p.name} in the tree`} />}
      </div>
      <div class="mt-pre-lanes">
        {run.map((m) => {
          const l = TREE.lane[m];
          return <span key={m} class="mt-lc" style={{ '--c': l.colour }}><LaneGlyph id={m} size={13} />{l.title} {numeral(GRADES.filter((g) => set.has(l.core[g].id)).length - 1)}</span>;
        })}
        {pair && <span class="mt-lc is-pair">{pair.name}</span>}
      </div>
      <p class="mt-pre-story">{p.story}</p>
      <div class="mt-pre-act">
        <button class="mt-btn mt-btn-main" onClick={() => playPreset(p, reducedMotion())}><PlayI size={15} /> Watch it build</button>
        <button class="mt-btn" onClick={() => followPreset(p)}><NextI size={15} /> Build it myself</button>
      </div>
    </li>
  );
}

function Modal({ title, kick, children, cls }: { title: string; kick: string; children: ComponentChildren; cls: string }): JSX.Element {
  return (
    <div class="mt-modal" role="dialog" aria-modal="true" aria-label={title} onClick={() => { sheet.value = null; }}>
      <div class={`mt-sheet is-modal ${cls}`} onClick={(e) => e.stopPropagation()}>
        <div class="mt-mo-head">
          <div><span class="mt-kick">{kick}</span><h2>{title}</h2></div>
          <button class="mt-sq" aria-label="Close" onClick={() => { sheet.value = null; }}><CloseI size={18} /></button>
        </div>
        <div class="mt-mo-body">{children}</div>
      </div>
    </div>
  );
}

function PresetSheet(): JSX.Element | null {
  if (sheet.value !== 'presets') return null;
  return (
    <Modal title="Preset machines" kick={`${PRESET_BUILDS.length} example builds`} cls="mt-mo-presets">
      {PRESET_BUILDS.length === 0
        ? <p class="mt-mo-empty">The design has not delivered preset builds yet. Build a machine by hand: choose a mastery.</p>
        : <ul class="mt-pres">{PRESET_BUILDS.map((p) => <PresetCard key={p.id} p={p} />)}</ul>}
    </Modal>
  );
}

function ShareSheet(): JSX.Element | null {
  const area = useRef<HTMLTextAreaElement>(null);
  const [msg, setMsg] = useState('');
  const [paste, setPaste] = useState('');
  const open = sheet.value === 'share';
  useEffect(() => { if (open) { setMsg(''); setPaste(''); } }, [open]);
  if (!open) return null;
  const b = build.value;
  const code = encode(b);
  const link = linkFor(code);
  const text = buildText(b);
  const copy = async (what: string, label: string): Promise<void> => {
    const ok = await copyText(what, area.current);
    setMsg(ok ? `${label} copied.` : 'Copying is blocked here. Select the text below and copy it by hand.');
  };
  return (
    <Modal title="Share this machine" kick="Code, link and text" cls="mt-mo-share">
      <pre class="mt-sh-text">{text}</pre>
      <div class="mt-sh-act">
        <button class="mt-btn mt-btn-main" onClick={() => void copy(text, 'Text')}><CopyI size={16} /> Copy text</button>
        <button class="mt-btn" onClick={() => void copy(code, 'Code')}><CopyI size={16} /> Copy code</button>
        {link && <button class="mt-btn" onClick={() => void copy(link, 'Link')}><CopyI size={16} /> Copy link</button>}
      </div>
      {!link && <p class="mt-sh-note">This page runs inside a viewer and has no address of its own to share. The code loads the same machine.</p>}
      <p class="mt-sh-msg" role="status">{msg}</p>
      <label class="mt-lbl" for="mt-sh-in">Load a machine: paste a code, a link or a copied text</label>
      <div class="mt-sh-load">
        <input id="mt-sh-in" type="text" value={paste} placeholder="AOM1..." autocomplete="off" autocapitalize="off" spellcheck={false}
          onInput={(e) => setPaste((e.currentTarget as HTMLInputElement).value)} />
        <button class="mt-btn" disabled={!paste.trim()} onClick={() => {
          const r = loadText(paste);
          if (r.ok) { sheet.value = null; say(r.text, true); } else setMsg(r.text);
        }}>Load</button>
      </div>
      <textarea ref={area} class="mt-sh-area" aria-hidden="true" tabIndex={-1} readOnly />
    </Modal>
  );
}

// ---------- floating pieces of the preview ----------
function PlayBar(): JSX.Element | null {
  const st = playing.value;
  if (!st) return null;
  const total = st.preset.nodes.length;
  return (
    <div class="mt-float mt-play" role="status">
      <div class="mt-play-txt">
        <span class="mt-kick">Building</span>
        <b>{st.preset.name}</b>
        <span class="mt-play-bar"><i style={{ width: `${(st.done / Math.max(1, total)) * 100}%` }} /></span>
      </div>
      <button class="mt-btn mt-btn-main" onClick={() => stopPlay(true)}><SkipI size={15} /> Skip</button>
    </div>
  );
}

function StoryCard(): JSX.Element | null {
  const p = story.value;
  if (!p || playing.value) return null;
  return (
    <div class="mt-float mt-storyc" role="dialog" aria-label={`${p.name}: its story`}>
      <div class="mt-story-top">
        <div><span class="mt-kick">Preset · level {p.level} · {ageName(p.worldAge)}</span><h2>{p.name}</h2></div>
        <button class="mt-sq" aria-label="Close" onClick={() => { story.value = null; }}><CloseI size={18} /></button>
      </div>
      <p>{p.story}</p>
      <div class="mt-story-bot">
        <button class="mt-btn" onClick={() => { story.value = null; view.value = 'machine'; }}>Its sheet</button>
        <button class="mt-btn mt-btn-main" onClick={() => { story.value = null; }}>Look around</button>
      </div>
    </div>
  );
}

// ---------- the website: a first-draft note and the way to the site's other pages ----------
/** Under the head of the Combos view: the combinations are a first draft, and (on the site) the full catalogue. */
function CombosNote(): JSX.Element {
  return (
    <div class="mt-draft" role="note">
      <b>First draft</b>
      <p>The masteries and their combinations are being reworked right now: names, numbers and whole pairs will still change. Everything here is read from the game's current data.</p>
      {SITE && <a class="mt-btn mt-draft-link" href="../combinations/">All combinations, one page <NextI size={15} /></a>}
    </div>
  );
}

/** The site's pages about the machine, under the character sheet (site build only). */
function SiteLinks(): JSX.Element | null {
  if (!SITE) return null;
  const links: [string, string, string][] = [
    ['../machine/', 'The machine', 'The one tower, its frames and how it grows'],
    ['../masteries/', 'The masteries', 'All eight lanes in depth'],
    ['../combinations/', 'Combinations', 'Every pair of masteries, first draft'],
    ['../lab/', 'The lab', 'Send a wave at a build and watch the numbers'],
  ];
  return (
    <nav class="mt-card mt-sitelinks" aria-label="More about the machine">
      <div class="mt-sh-sechead"><h3>More about the machine</h3></div>
      <ul>
        {links.map(([href, title, note]) => (
          <li key={href}><a href={href}><b>{title}</b><span>{note}</span><NextI size={15} /></a></li>
        ))}
      </ul>
    </nav>
  );
}

// ---------- under the character sheet: what only the preview has ----------
function PreviewExtra({ real }: { real: boolean }): JSX.Element {
  const b = build.value;
  const od = overdriveAt(b.level, b.worldAge);
  const gold = levelGoldSum(0, b.level);
  const ins = RULES.cost.install;
  const growth = Math.round((RULES.levelGold.growth - 1) * 100);
  const ages = RULES.worldAges.map((a, i) => {
    const gs = GRADES.filter((g) => RULES.gradeAge[g] === i);
    const grades = gs.length === 0 ? 'no new grade' : gs.length === 1 ? `grade ${numeral(gs[0])}` : `grades ${numeral(gs[0])} to ${numeral(gs[gs.length - 1])}`;
    return `the ${a.name} opens ${grades} and levels up to ${levelCap(i)}`;
  });
  const n = maxLanes();
  return (
    <>
      <div class="mt-card mt-px">
        <div class="mt-sh-sechead"><h3>The preview's own controls</h3></div>
        <span class="mt-lbl">World age</span>
        <div class="mt-ages" role="radiogroup" aria-label="World age">
          {RULES.worldAges.map((a, i) => (
            <button key={a.id} class={'mt-age' + (i === b.worldAge ? ' is-on' : '')} role="radio" aria-checked={i === b.worldAge} onClick={() => setAge(i)}><span>{a.name}</span></button>
          ))}
        </div>
        <div class="mt-px-stats">
          <div><span class="mt-lbl">Gold spent on levels</span><b class="mt-num"><GoldI size={13} /> {fmt(gold)}</b><span>next level: {fmt(levelGold(b.level + 1))}</span></div>
          {od > 0 && <div><span class="mt-lbl">Of that on overdrive</span><b class="mt-num"><GoldI size={13} /> {fmt(levelGoldSum(b.level - od, b.level))}</b><span>{od} {od === 1 ? 'level' : 'levels'}: power only, no point</span></div>}
        </div>
        {!real && <p class="mt-px-note">The figures on this page are stand-ins: this build has no simulation behind it. The words, prices and rules are the game's own.</p>}
      </div>
      <details class="mt-how mt-card">
        <summary><span class="mt-kick">How it works</span><b>The rules of the tree</b></summary>
        <ol>
          <li>Every level costs gold (the first {fmt(levelGold(1))}, each one {growth}% more than the last) and gives the machine one mastery point and +{RULES.perLevel.damagePct}% damage.</li>
          <li>A machine never has more than {RULES.pointCap} points, and levels past the cap are overdrive: power only, no point.</li>
          <li>A machine runs {n === 1 ? 'one mastery' : `at most ${numberWord(n)} masteries`}: a lane's first core socket installs it (the 1st costs {pts(installCost(0))}, the 2nd {ins[1]}), the other core sockets follow in order, and a branch node needs the node before it and the core socket of its column.</li>
          <li>Any two masteries fuse: the nodes of their combination need both lanes' core sockets of their column and the rank below.</li>
          <li>The world age opens the columns and raises the level cap: {ages.join(', ')}.</li>
          {RULES.focus && <li>A machine with one mastery has Focus: +{RULES.focus.pctPerPoint}% on its damage and payouts for every point it has not spent, gone the moment a second mastery is installed.</li>}
          <li>Items are fitted to one machine: it has a slot at levels {ITEM_RULES.slotsAtLevel.join(', ')}{ITEM_RULES.stackOnOneMachine ? '' : ', and carries one of each item'}.</li>
        </ol>
        <p class="mt-how-note">Any node can be refunded while nothing the machine owns depends on it.</p>
      </details>
      <p class="mt-foot">A preview of the machine's mastery tree. Numbers are starting values. Nothing here is saved to a game.</p>
    </>
  );
}

/** mastery.html?as=game: the same screen with only what the game passes it (a close button, a purse, a stash, no
 *  preview controls), in a 480 px column as the game's shell has it. For checking the embed. */
const AS_GAME = ((): boolean => { try { return /[?&]as=game\b/.test(location.search); } catch { return false; } })();

function GameLike(): JSX.Element {
  const b = build.value;
  const numbers = numbersFor(b);
  const [gold, setGold] = useState(25000);
  const [stash, setStash] = useState<readonly string[]>(() => ITEMS.filter((it) => it.kind === 'fit').slice(0, 9).map((it) => it.id));
  const price = (c: number): { levels: number; cost: number } => {
    let levels = 0, cost = 0;
    const want = isFinite(c) ? c : 999;
    while (levels < want && cost + levelGold(b.level + levels + 1) <= gold) { cost += levelGold(b.level + levels + 1); levels++; }
    return { levels, cost: levels ? cost : levelGold(b.level + 1) };
  };
  return (
    <div class="mt-gamelike">
      <div class="mt-gamelike-col">
        <MachineScreen
          build={b}
          frame={b.worldAge}
          gold={gold}
          sheet={numbers.sheet()}
          offer={(n) => numbers.nodeOffer(n)}
          quote={() => ({ refundPause: 2 })}
          levelQuote={price}
          levelOffer={(c) => numbers.levelOffer(Math.max(1, price(c).levels))}
          stash={stash}
          itemOffer={(it, slot) => numbers.itemOffer(it, slot)}
          takeOffOffer={(slot) => numbers.takeOffOffer(slot)}
          onFit={(it, slot) => { if (fitItem(it, slot)) setStash(stash.filter((id) => id !== it)); }}
          onTakeOff={(slot) => { const id = b.items?.[slot]; if (id && takeOff(slot)) setStash([...stash, id]); }}
          onBuy={(n) => buyNode(n)}
          onRefund={(n) => refundNode(n)}
          onBuyLevel={(c) => { const q = price(c); if (q.levels) { setGold(gold - q.cost); setLevel(b.level + q.levels); } }}
          onClose={() => say('The game would close the tree here')}
          plan={plan.value}
          planName={planName.value}
          onFollow={(p, name) => follow(p, name)}
          onCopy={() => copyText(encode(build.value), null).then((ok) => (ok ? 'Build copied' : encode(build.value)))}
          onPaste={(code) => loadText(code).text}
          message={message.value}
        />
      </div>
    </div>
  );
}

// ---------- the page ----------
export function App(): JSX.Element {
  if (AS_GAME) return <GameLike />;
  return <PreviewPage />;
}

function PreviewPage(): JSX.Element {
  const b = build.value;
  const numbers = numbersFor(b);
  const preset = PRESET_BUILDS.find((p) => p.id === presetId.value && p.nodes.length === b.nodes.length);
  const last = playing.value ? b.nodes[b.nodes.length - 1] ?? null : null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (playing.value) stopPlay(true); else if (sheet.value) sheet.value = null;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <MachineScreen
      build={b}
      name={preset?.name}
      sheet={numbers.sheet()}
      offer={(n) => numbers.nodeOffer(n)}
      levelOffer={(c) => numbers.levelOffer(levelStep(c))}
      levelQuote={(c) => ({ levels: levelStep(c), cost: levelStepGold(c) })}
      itemOffer={(it, slot) => numbers.itemOffer(it, slot)}
      takeOffOffer={(slot) => numbers.takeOffOffer(slot)}
      onFit={(it, slot) => fitItem(it, slot)}
      onTakeOff={(slot) => takeOff(slot)}
      onBuy={(n) => buyNode(n)}
      onRefund={(n) => refundNode(n)}
      onBuyLevel={(c) => setLevel(build.value.level + levelStep(c))}
      onLevelDown={() => setLevel(build.value.level - 1)}
      plan={plan.value}
      planName={planName.value}
      onFollow={(p, name) => follow(p, name)}
      onTryPair={(p) => tryPair(p)}
      onWorldAge={(age) => setAge(age)}
      view={view.value}
      onView={(v) => { view.value = v; }}
      quickBuy={quickBuy.value}
      onQuickBuy={(on) => { quickBuy.value = on; }}
      busy={!!playing.value}
      reveal={last}
      message={message.value}
      dock={
        <>
          <button class="mt-act" onClick={() => { sheet.value = 'presets'; }}><PresetI size={19} /><span>Presets</span></button>
          <button class="mt-act" disabled={!canUndo.value} onClick={() => undo()}><UndoI size={19} /><span>Undo</span></button>
          <button class="mt-act" onClick={() => { sheet.value = 'share'; }}><ShareI size={19} /><span>Share</span></button>
          <button class="mt-act" onClick={() => reset()}><ResetI size={19} /><span>Reset</span></button>
        </>
      }
      sheetExtra={<><PreviewExtra real={numbers.real} /><SiteLinks /></>}
      combosNote={<CombosNote />}
      hint={hint.value ? { text: hint.value, onDismiss: dismissHint } : null}
      overlay={<><PlayBar /><StoryCard /><PresetSheet /><ShareSheet /></>}
    />
  );
}
