// Landing page (./): the Tower RPG. The weapons' names and lines, the specializations, the rules' numbers and the
// counts come from the game's data at build time (virtual:site-rpg, vite.site.config.ts); this file writes none
// of them by hand. Pictures: the towers' own layered portraits, loaded from the game's folder (rpg/art/, the
// site ships no tower art), and screenshots of the game in src/site/assets/rpg/.
//   hero      what the game is, the way in, a late board in a phone
//   weapons   the six weapons; a tap on a specialization shows that tower
//   growth    how one tower grows: levels, a specialization, a second weapon, a synergy
//   run       what a run is like: bosses, the damage meter, copying a build
//   status    where the game stands, and the earlier games as a footnote
import { render } from 'preact';
import { useState } from 'preact/hooks';
import '../shared/site.css';
import './home.css';
import { SiteNav } from '../shared/nav';
import { RPG, type SiteWeapon } from 'virtual:site-rpg';
import boardShot from '../assets/rpg/board.webp';
import bossShot from '../assets/rpg/boss.webp';
import meterShot from '../assets/rpg/meter.webp';
import panelShot from '../assets/rpg/panel.webp';
import treeShot from '../assets/rpg/tree.webp';
import towerShot from '../assets/rpg/tower.webp';

const ROOT = './';
const GAME = ROOT + 'rpg/';
const BOOK = ROOT + 'book/';
const R = RPG.rules;
const SPECS = RPG.weapons.reduce((n, w) => n + w.specs.length, 0);
const words = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** What each specialization is best at: the one thing here that is not in the game's data. It is what the bots
 *  measured in the second round on every weapon (concept/docs/TOWER_RPG_ROUND2.md and the owners' reports); a
 *  specialization missing here simply shows no label. Keys: '<weapon>/<path id>'. */
const BEST: Record<string, string> = {
  'gunner/rapid': 'crowds', 'gunner/heavy': 'armour', 'gunner/precision': 'bosses, range',
  'cannon/heavy': 'armour, bosses', 'cannon/cluster': 'crowds', 'cannon/siege': 'distance',
  'missile/swarm': 'crowds', 'missile/cruise': 'range', 'missile/seeker': 'bosses',
  'railgun/velocity': 'crowds', 'railgun/mass': 'armour', 'railgun/multi': 'bosses',
  'arc/chain': 'crowds', 'arc/voltage': 'armour, bosses', 'arc/network': 'swarms',
  'beam/focus': 'bosses', 'beam/sweep': 'crowds', 'beam/pulse': 'armour',
};

/** A tower's portrait: the game's layers stacked, framed by the drawn box so every tower's base ring has the same
 *  size (the game's own rule, src/rpg/ui/portrait.tsx). */
function Tower({ k, label, frame = 0.8 }: { k: string; label: string; frame?: number }) {
  const a = RPG.portraits[k];
  if (!a) return <div class="tw" role="img" aria-label={label} style={{ aspectRatio: `1 / ${frame}` }} />;
  const ring = RPG.ring;
  let s = ring ? 0.56 / ring.w : Math.min(0.9 / a.box.w, (frame * 0.9) / a.box.h);
  if (ring) s = Math.min(s, 1.25 / a.box.w, (frame * 0.95) / a.box.h);
  const cx = a.box.x + a.box.w / 2, cy = a.box.y + a.box.h / 2;
  return (
    <div class="tw" role="img" aria-label={label} style={{ aspectRatio: `1 / ${frame}` }}>
      <div class="tw-c" style={{ left: (0.5 - cx * s) * 100 + '%', top: ((frame / 2 - cy * s) / frame) * 100 + '%', width: a.w * s * 100 + '%', aspectRatio: `${a.w} / ${a.h}` }}>
        {a.layers.map((src) => <img key={src} src={GAME + src} alt="" loading="lazy" decoding="async" draggable={false} />)}
      </div>
    </div>
  );
}

/** A screenshot of the game in a phone's outline. */
function Phone({ src, alt, class: cls = '' }: { src: string; alt: string; class?: string }) {
  return <figure class={'ph ' + cls}><img src={src} alt={alt} width="780" height="1180" loading="lazy" decoding="async" /></figure>;
}

function Hero() {
  return (
    <header class="hero">
      <div class="s-wrap hero-in">
        <div class="hero-copy">
          <span class="hero-kick">Tower RPG · plays in the browser</span>
          <h1 class="hero-h">Every tower is a build</h1>
          <p class="hero-pitch">
            A tower defense for your phone in which towers level up like characters. {cap(words(RPG.weapons.length))} weapons, a skill tree for each,
            a second weapon on top, and keystones that turn a gun into a monster. Then you see how many waves it holds.
          </p>
          <div class="hero-cta">
            <a class="s-btn primary big" href={GAME}>Play</a>
            <a class="s-btn" href={BOOK}>Design book</a>
          </div>
          <ul class="hero-nums" aria-label="The game in numbers">
            <li><b class="s-num">{RPG.weapons.length}</b><span>weapons</span></li>
            <li><b class="s-num">{SPECS}</b><span>specializations</span></li>
            <li><b class="s-num">{RPG.pairings}</b><span>pairings</span></li>
            <li><b class="s-num">{RPG.nodes}</b><span>skill nodes</span></li>
          </ul>
        </div>
        <Phone class="hero-ph" src={boardShot} alt="The game on a phone: a board of level 40 towers firing beams, lightning and shells at a boss and its swarm at wave 101." />
      </div>
    </header>
  );
}

function WeaponCard({ w }: { w: SiteWeapon }) {
  const [spec, setSpec] = useState<string | null>(null);
  const shown = spec ? w.specs.find((s) => s.id === spec) : null;
  return (
    <article class="wp">
      <div class="wp-pic">
        <Tower k={`${w.id}/${spec ?? 'plain'}`} label={shown ? `${w.name}, specialized as ${shown.name}` : w.name} />
      </div>
      <h3 class="wp-n">{w.name}{shown && <em>{shown.name}</em>}</h3>
      <p class="wp-l">{w.line}</p>
      <ul class="wp-specs" aria-label={`${w.name}: specializations`}>
        {w.specs.map((s) => (
          <li key={s.id}>
            <button type="button" class={spec === s.id ? 'on' : ''} aria-pressed={spec === s.id} onClick={() => setSpec(spec === s.id ? null : s.id)}>
              <b>{s.name}</b>
              {BEST[`${w.id}/${s.id}`] && <span>{BEST[`${w.id}/${s.id}`]}</span>}
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}

function Weapons() {
  return (
    <section class="s-sec" id="weapons">
      <div class="s-wrap">
        <span class="s-kick">The weapons</span>
        <h2 class="s-h2">{cap(words(RPG.weapons.length))} weapons, {SPECS} specializations</h2>
        <p class="s-lead">
          Every tower carries one weapon for good. From level {R.keystoneLevel} a keystone turns it into one of three forms, each best at something
          else. Tap a form to see the tower it becomes.
        </p>
        <div class="wp-grid">
          {RPG.weapons.map((w) => <WeaponCard key={w.id} w={w} />)}
        </div>
      </div>
    </section>
  );
}

function Growth() {
  const g = RPG.weapons.find((w) => w.id === 'gunner') ?? RPG.weapons[0];
  const first = g.specs[0];
  const hw = Object.keys(RPG.portraits).find((k) => k.startsWith(`${g.id}/${first.id}+`));
  const steps: { n: string; h: string; p: string }[] = [
    { n: `Level 1 to ${R.levelCap}`, h: 'It levels by fighting', p: `A tower earns experience from the damage it deals, and gold can train it. Every level gives ${words(R.pointsPerLevel)} skill point${R.pointsPerLevel === 1 ? '' : 's'} for its tree.` },
    { n: `Level ${R.gatewayLevel}`, h: 'A second weapon', p: `Any of the other ${words(RPG.weapons.length - 1)} weapons can be fitted as a second mastery: ${RPG.pairings} pairings, each with its own nodes, and the tower grows the hardware to show it.` },
    { n: `Level ${R.keystoneLevel}`, h: 'A specialization', p: 'The keystone at the end of a branch changes how the weapon fires, at a price the tree states as a number.' },
    { n: `Level ${R.hybridKeystoneLevel}`, h: 'A synergy', p: 'A hybrid keystone lets the two weapons work as one attack. A specialist and a hybrid are both strong, in different ways.' },
  ];
  return (
    <section class="s-sec grow" id="growth">
      <div class="s-wrap">
        <span class="s-kick">One tower</span>
        <h2 class="s-h2">From a plain gun to your build</h2>
        <div class="grow-in">
          <div class="grow-l">
            <ol class="grow-strip" aria-label={`A ${g.name} growing`}>
              <li><Tower k={`${g.id}/plain`} label={g.name} /><span>{g.name}</span></li>
              <li><Tower k={`${g.id}/${first.id}`} label={`${g.name} as ${first.name}`} /><span>{first.name}</span></li>
              {hw && <li><Tower k={hw} label={`${first.name} with a second weapon's hardware`} /><span>with a second weapon</span></li>}
            </ol>
            <ol class="grow-steps">
              {steps.map((s) => <li key={s.n}><em>{s.n}</em><b>{s.h}</b><p>{s.p}</p></li>)}
            </ol>
          </div>
          <div class="grow-r">
            <Phone src={treeShot} alt="A Gunner's skill tree on the phone: three branches, Rapid Fire, Heavy Fire and Precision, with the Sniper keystone taken." />
            <Phone src={towerShot} alt="A tower's page: a level 40 Sniper with the Railgun as its second weapon, its damage, fire rate and range." />
          </div>
        </div>
        <p class="grow-more"><a class="s-btn" href={BOOK}>Every tree and pairing in the design book</a></p>
      </div>
    </section>
  );
}

function Run() {
  const cards: { src: string; alt: string; h: string; p: string }[] = [
    { src: bossShot, alt: 'A boss, the Harvester, walks the lane under fire with its health bar at the top of the screen.',
      h: `A boss every ${RPG.boss.every} waves`, p: `It walks the whole lane under every tower's fire. If it gets through, the gate loses ${RPG.boss.gate} of its ${RPG.gate}, less by the health it lost, and the waves after it win that back.` },
    { src: meterShot, alt: 'The damage meter of an Arc tower: 93 percent from the Arc, 7 percent from its second weapon, and the mechanics that dealt it.',
      h: 'See what a build really does', p: 'Every tower counts the damage it dealt in the fight: its own weapon, its second weapon, its keystones, and which mechanic did the work.' },
    { src: panelShot, alt: 'A Sniper with Railgun hardware is selected in the middle of a boss fight: its range, its numbers, and its next skill one tap away.',
      h: 'Twenty towers, a tap each', p: 'The star at the top jumps to the next tower with points, its panel offers the next skill of its branch, and a tower can copy the build of another one with the same weapon.' },
  ];
  return (
    <section class="s-sec run" id="run">
      <div class="s-wrap">
        <span class="s-kick">A run</span>
        <h2 class="s-h2">Get strong. Hold the gate.</h2>
        <p class="s-lead">One board, one lane, a gate with {RPG.gate} strength. The waves do not end: a run lasts as long as your towers do.</p>
        <div class="run-grid">
          {cards.map((c) => (
            <article key={c.h} class="run-card">
              <Phone src={c.src} alt={c.alt} />
              <h3>{c.h}</h3>
              <p>{c.p}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Status() {
  return (
    <section class="s-sec status" id="status">
      <div class="s-wrap status-in">
        <div class="status-main">
          <span class="s-kick">Where it stands</span>
          <h2 class="s-h2">Early, and playable</h2>
          <p class="s-lead">
            The whole game runs in the browser and is made for a phone held upright; a run is saved on the device. Every tree, pairing and
            keystone is in. The balance is still moving, and more of the second weapons' hardware is being drawn.
          </p>
          <div class="st-btns">
            <a class="s-btn primary big" href={GAME}>Play</a>
            <a class="s-btn" href={BOOK}>Design book</a>
          </div>
        </div>
        <aside class="older" aria-label="Earlier versions">
          <p><b>Earlier versions.</b> Before the Tower RPG this was a game about one machine and its mastery tree, and before that a game of eight tower types and six ages. Both stay playable.</p>
          <p class="older-links"><a class="s-btn" href={ROOT + 'play/'}>The machine game</a><a class="s-btn" href={ROOT + 'classic/'}>The classic game</a></p>
        </aside>
      </div>
    </section>
  );
}

function Footer() {
  const b = __SITE_BUILD__;
  return (
    <footer class="s-foot">
      <div class="s-wrap foot-in">
        <p><b>Age of Defense</b>. A tower RPG for the browser.</p>
        <p class="foot-links">
          <a href={GAME}>Play</a><a href={BOOK}>Design book</a><a href={ROOT + 'play/'}>Machine game</a><a href={ROOT + 'classic/'}>Classic game</a>
        </p>
        <p class="foot-build">This page reflects build <code>{b.commit}</code> of {b.date}.</p>
      </div>
    </footer>
  );
}

function App() {
  return (
    <>
      <SiteNav page="home" root={ROOT} />
      <main class="s-main">
        <Hero />
        <Weapons />
        <Growth />
        <Run />
        <Status />
      </main>
      <Footer />
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
