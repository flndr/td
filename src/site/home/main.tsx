// Landing page (./): BFG. The weapons' names and lines, the specializations, the rules' numbers and the
// counts come from the game's data at build time (virtual:site-rpg, vite.site.config.ts); this file writes none
// of them by hand. Pictures: the towers' own layered portraits, loaded from the game's folder (rpg/art/, the
// site ships no tower art), and screenshots of the game in src/site/assets/rpg/.
//   hero      what the game is, the way in, a late board in a phone
//   sign      the "work in progress" plate (wip.tsx): what is in, what still moves
//   weapons   the six weapons; a tap on a form shows that tower and what it does
//   growth    how one tower grows: four lanes, a form, its upgrades, a second weapon's one addition, a synergy,
//             an element with its own tree (counts and levels from the contract's ELEMENT_IDS and ELEMENT_RULES)
//   run       what a run is like: the campaign, the enemies and bosses, the damage meter, copying a build (counts
//             and boss names from the contract and src/rpg/data/enemies, the campaign's length from src/rpg/data/waves)
//   workshop  the pages the game is made with: the Balance Lab (lab/), the latest balance report (lab/report/, its
//             facts from balance/published/summary.json) and the previews (preview/<id>/, src/site/preview/index.ts)
//   status    where the game stands
import { render } from 'preact';
import { useState } from 'preact/hooks';
import '../shared/site.css';
import './home.css';
import { SiteNav } from '../shared/nav';
import { RPG, type SiteWeapon } from 'virtual:site-rpg';
import { GAME, Tower } from './tower';
import { WipSign } from './wip';
import boardShot from '../assets/rpg/board.webp';
import bossShot from '../assets/rpg/boss.webp';
import meterShot from '../assets/rpg/meter.webp';
import cardShot from '../assets/rpg/card.webp';
import skillsShot from '../assets/rpg/skills.webp';
import formShot from '../assets/rpg/form.webp';
import logo from '../../rpg/art/logo.webp';
import { ARCHETYPE_IDS, BOSS_IDS, ELEMENT_IDS, ELEMENT_RULES, elementPointsAt } from '../../rpg/contract';
import { BOSSES } from '../../rpg/data/enemies';
import { CAMPAIGN_WAVES } from '../../rpg/data/waves';
import { TARGET_MODES } from '../../rpg/sim/contract';
import { PREVIEWS } from '../preview/index';
import REPORT from '../../../balance/published/summary.json';

const ROOT = './';
const BOOK = ROOT + 'book/';
const R = RPG.rules;
const SPECS = RPG.weapons.reduce((n, w) => n + w.specs.length, 0);
const words = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** What each form is best against, for a weapon whose data does not say it yet (the data's own `best` wins
 *  where it is there). Keys: '<weapon>/<path id>'. */
const BEST: Record<string, string> = {
  'gunner/rapid': 'crowds', 'gunner/heavy': 'armour', 'gunner/precision': 'bosses, range',
  'cannon/heavy': 'armour, bosses', 'cannon/cluster': 'crowds', 'cannon/siege': 'distance',
  'missile/swarm': 'crowds', 'missile/cruise': 'range', 'missile/seeker': 'bosses',
  'railgun/velocity': 'crowds', 'railgun/mass': 'armour', 'railgun/multi': 'bosses',
  'arc/chain': 'crowds', 'arc/voltage': 'armour, bosses', 'arc/network': 'swarms',
  'beam/focus': 'bosses', 'beam/sweep': 'crowds', 'beam/pulse': 'armour',
};

/** A screenshot of the game in a phone's outline. */
function Phone({ src, alt, class: cls = '' }: { src: string; alt: string; class?: string }) {
  return <figure class={'ph ' + cls}><img src={src} alt={alt} width="780" height="1180" loading="lazy" decoding="async" /></figure>;
}

function Hero() {
  return (
    <header class="hero">
      <div class="s-wrap hero-in">
        <div class="hero-copy">
          <span class="hero-kick">Tower defense · plays in the browser</span>
          <h1 class="hero-h">
            <img class="hero-logo" src={logo} alt="BFG: big f***ing guns" width="1600" height="533" decoding="async" />
            <span>Every tower is a build</span>
          </h1>
          <p class="hero-pitch">
            A tower defense for your phone in which towers level up like characters. {cap(words(RPG.weapons.length))} weapons, the same {words(RPG.lanes.length)} lanes
            to push on every one, a form to choose, a second weapon on top, and one of {words(ELEMENT_IDS.length)} elements. Then a campaign of {CAMPAIGN_WAVES} waves
            against {ARCHETYPE_IDS.length} kinds of enemy and {words(BOSS_IDS.length)} bosses.
          </p>
          <div class="hero-cta">
            <a class="s-btn primary big" href={GAME}>Play</a>
            <a class="s-btn" href={BOOK}>Design book</a>
          </div>
          <ul class="hero-nums" aria-label="The game in numbers">
            <li><b class="s-num">{RPG.weapons.length}</b><span>weapons</span></li>
            <li><b class="s-num">{SPECS}</b><span>forms</span></li>
            <li><b class="s-num">{RPG.pairings}</b><span>pairings</span></li>
            <li><b class="s-num">{R.levelCap}</b><span>levels</span></li>
          </ul>
        </div>
        <Phone class="hero-ph" src={boardShot} alt="The game on a phone at wave 57: towers from level 12 to 40 along the lane fire beams, lightning and shells into the wave; gold tabs mark the towers with points to spend." />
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
      <p class="wp-l">{shown?.line ?? w.line}{shown?.price && <span class="wp-price">{shown.price}</span>}</p>
      <ul class="wp-specs" aria-label={`${w.name}: forms`}>
        {w.specs.map((s) => (
          <li key={s.id}>
            <button type="button" class={spec === s.id ? 'on' : ''} aria-pressed={spec === s.id} onClick={() => setSpec(spec === s.id ? null : s.id)}>
              <b>{s.name}</b>
              {(s.best ?? BEST[`${w.id}/${s.id}`]) && <span>{(s.best ?? BEST[`${w.id}/${s.id}`]).toLowerCase()}</span>}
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
        <h2 class="s-h2">{cap(words(RPG.weapons.length))} weapons, {SPECS} forms</h2>
        <p class="s-lead">
          Every tower carries one weapon for good, and each gun fires to its own rhythm: a hose of small bullets on one, slow heavy shells or
          one huge slug on another. At level {R.keystoneLevel} you choose one of its three forms, each best against something else. Tap a form to see the tower it becomes and what it does.
        </p>
        <div class="wp-grid">
          {RPG.weapons.map((w) => <WeaponCard key={w.id} w={w} />)}
        </div>
      </div>
    </section>
  );
}

const LANE_WORDS: Record<string, [string, string]> = {
  speed: ['Speed', 'fire rate'], power: ['Power', 'damage'], reach: ['Reach', 'range'], spread: ['Spread', 'hits more enemies'],
};
/** How full each lane is drawn in the picture of the four lanes (an example tower, not data). */
const LANE_FILL = [7, 10, 2, 4];

function Growth() {
  const g = RPG.weapons.find((w) => w.id === 'gunner') ?? RPG.weapons[0];
  const sh = RPG.shape;
  const ups = g.specs[0]?.upgrades ?? [];
  const examples = ['gunner+missile', 'railgun+cannon', 'beam+arc'].map((k) => RPG.pairNames[k]).filter(Boolean);
  return (
    <section class="s-sec grow" id="growth">
      <div class="s-wrap">
        <span class="s-kick">One tower</span>
        <h2 class="s-h2">Four lanes, one form, one addition, one element</h2>
        <p class="s-lead">
          Nothing to read in the middle of a fight. Every tower grows the same way, and {R.levelCap} levels give {R.levelCap} points:
          enough for about two full lanes, not for everything.
        </p>
        <div class="grow-in">
          <div class="grow-l">
            <div class="gstep">
              <em>From level 1</em>
              <h3>The same four lanes on every tower</h3>
              <div class="lanes" role="img" aria-label="Four lanes of ten steps each: Speed, Power, Reach and Spread">
                {RPG.lanes.map((id, i) => (
                  <div key={id} class={'lane l-' + id}>
                    <b>{LANE_WORDS[id]?.[0] ?? id}</b><span>{LANE_WORDS[id]?.[1] ?? ''}</span>
                    <i>{Array.from({ length: sh.laneSteps }, (_, k) => <u key={k} class={k < (LANE_FILL[i] ?? 0) ? 'on' : ''} />)}</i>
                  </div>
                ))}
              </div>
              <p>A tap on a lane's plus in the tower's skills buys one step, {words(sh.laneSteps)} steps a lane. Spread is each weapon's own way to hit more enemies: {g.spread ? `on a ${g.name}, ${g.spread.charAt(0).toLowerCase() + g.spread.slice(1)}` : 'bullets bounce, blasts grow, lightning jumps further'}.</p>
            </div>
            <div class="gstep">
              <em>Level {R.keystoneLevel}</em>
              <h3>Choose a form, with its picture</h3>
              <ol class="grow-strip" aria-label={`The three forms of the ${g.name}`}>
                {g.specs.map((f) => <li key={f.id}><Tower k={`${g.id}/${f.id}`} label={f.name} /><span>{f.name}</span><small>{(f.best ?? BEST[`${g.id}/${f.id}`] ?? '').toLowerCase()}</small></li>)}
              </ol>
              <p>A free choice of three. You see the tower you will get, what it is best against and what it costs you, before you take it.{ups.length ? ` Each form then has ${words(ups.length)} upgrades of its own: the ${g.specs[0].name}'s are ${ups.join(', ')}.` : ''}</p>
            </div>
            <div class="gstep">
              <em>Level {R.gatewayLevel}</em>
              <h3>A second weapon adds one thing</h3>
              <ul class="adds">
                {RPG.weapons.map((w) => <li key={w.id}><b>{w.adds}</b><span>{w.name.split(' ')[0]}</span><p>{w.addsLine}</p></li>)}
              </ul>
              <p>The name says what you get{examples.length ? `: ${examples.join(', ')}` : ''}. One bar of {words(sh.secondLaneSteps)} steps makes it stronger.</p>
            </div>
            <div class="gstep">
              <em>Level {R.hybridKeystoneLevel}</em>
              <h3>Pick a synergy</h3>
              <p>Every pairing offers {words(sh.synergies)}. You pick one, and it brings its own bar of {words(sh.barSteps)} steps.</p>
            </div>
            <div class="gstep">
              <em>Level {ELEMENT_RULES.level}</em>
              <h3>An element with its own tree</h3>
              <p>One of {words(ELEMENT_IDS.length)} elements, free to choose: each brings a meter that builds up on enemies and a tree of {words(ELEMENT_RULES.branches)} branches, paid from element points of their own ({elementPointsAt(R.levelCap)} by level {R.levelCap}). Enough for one whole branch or two keystones. It changes between waves, free.</p>
            </div>
          </div>
          <div class="grow-r">
            <Phone src={skillsShot} alt="A Cannon's skills open above its card: the lanes Speed, Power, Reach and Spread, each with its plus, and the tabs Form, 2nd weapon, Element and More." />
            <Phone src={formShot} alt="Choosing a form in a Cannon's skills: its three forms with their pictures and what each is best against; the Cluster Cannon picked, what it does, and Take for 3 points." />
          </div>
        </div>
        <p class="grow-more"><a class="s-btn" href={BOOK}>Every form, pairing and element in the design book</a></p>
      </div>
    </section>
  );
}

function Run() {
  const cards: { src: string; alt: string; h: string; p: string }[] = [
    { src: bossShot, alt: 'The Hive, the boss of wave 60, walks the lane under fire, its health bar at the top of the screen.',
      h: `${cap(words(BOSS_IDS.length))} bosses`, p: `A boss every ${RPG.boss.every} waves, each with its own trick: ${BOSS_IDS.map((b) => `the ${BOSSES[b].name}`).join(', ')}. It walks the whole lane under every tower's fire; if it gets through, the gate loses up to ${RPG.boss.gate} of its ${RPG.gate}.` },
    { src: meterShot, alt: 'The full page of an Arc tower: the damage it dealt in the fight, 96 percent from the Arc and 2 percent from its second weapon, the mechanics that dealt it, and Copy build.',
      h: 'See what a build really does', p: 'Every tower counts the damage it dealt in the fight: its own weapon, its second weapon, its keystones, and which mechanic did the work. It is on the tower\'s full page, behind More in its skills, where it can also copy the build of another tower with the same weapon.' },
    { src: cardShot, alt: 'A Cannon tapped in the fight: under the board its card with Skills, Train +1, Max, Aim, Move and Sell, and gold tabs on the towers with points to spend.',
      h: 'A tap on a tower', p: 'The bar under the board becomes the tower\'s card: Skills, Train +1, Max, Aim, Move and Sell. A gold tab on a tower counts its points to spend, with a star when a form, a second weapon or a synergy is ready, and Next jumps to the next tower with something to spend.' },
  ];
  return (
    <section class="s-sec run" id="run">
      <div class="s-wrap">
        <span class="s-kick">A run</span>
        <h2 class="s-h2">Get strong. Hold the gate.</h2>
        <p class="s-lead">
          One board, one lane, a gate with {RPG.gate} strength. A campaign of {CAMPAIGN_WAVES} designed waves, the same for everyone: {ARCHETYPE_IDS.length} kinds of
          enemy with armour, shields, repair, cloaks and offspring, stronger versions later, a win at wave {CAMPAIGN_WAVES}, then endless for whoever wants.
          Every tower picks its target by one of {words(TARGET_MODES.length)} modes.
        </p>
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** '2026-12-13' as '13 December 2026'. */
const day = (iso: string | null): string => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };

function Workshop() {
  return (
    <section class="s-sec ws" id="workshop">
      <div class="s-wrap">
        <span class="s-kick">The workshop</span>
        <h2 class="s-h2">How the game is made</h2>
        <p class="s-lead">
          The pages the game is built with, open for anyone to look at. They are tools, not the game: plain to look at,
          made for reading closely, and easiest on a larger screen.
        </p>
        <div class="ws-grid">
          <article class="ws-card">
            <em>Try numbers</em>
            <h3>Balance Lab</h3>
            <p>
              Runs the game's own fight in your browser, without drawing it. Pick a stored test or build one, change numbers in a
              copy of the game's rules, and run both side by side to compare. Nothing you change reaches the game.
            </p>
            <a class="s-btn" href={ROOT + 'lab/'}>Open the lab</a>
          </article>
          <article class="ws-card">
            <em>Measured</em>
            <h3>Balance report</h3>
            <p>
              The latest summary of the measurements{REPORT.runs ? <>: {REPORT.runs.toLocaleString('en-GB')} fights of the game's own engine</> : ''}, how
              far each kind of player got, and the findings a person should look at.{REPORT.date ? ` Made on ${day(REPORT.date)}.` : ''}
            </p>
            <a class="s-btn" href={ROOT + 'lab/report/'}>Read the report</a>
          </article>
          <article class="ws-card ws-pv">
            <em>Before it is built</em>
            <h3>Previews</h3>
            <p>Ideas drawn before they go into the game: how a new gun, enemy or feature would look, fire and fit, with every number marked as a proposal.</p>
            <ul class="ws-list">
              {PREVIEWS.map((p) => (
                <li key={p.id}>
                  <a class="ws-pvl" href={`${ROOT}preview/${p.id}/`}>
                    <span class="ws-pic"><img src={`${ROOT}preview/${p.id}/${p.picture}`} alt={p.alt} loading="lazy" decoding="async" /></span>
                    <span class="ws-pvt"><small>{p.kicker}</small><b>{p.name}</b><span>{p.line}</span><i>{p.status}</i><u>See the preview</u></span>
                  </a>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}

function Status() {
  return (
    <section class="s-sec status" id="status">
      <div class="s-wrap">
        <div class="status-main">
          <span class="s-kick">Where it stands</span>
          <h2 class="s-h2">Early, and playable</h2>
          <p class="s-lead">
            The whole game runs in the browser and is made for a phone held upright; a run is saved on the device. Every lane, form,
            pairing, synergy and element is in, and so are the enemies, the bosses and the campaign. Nothing is tuned yet: the numbers are the design's. Some enemies and bosses still wear stand-in art.
          </p>
          <div class="st-btns">
            <a class="s-btn primary big" href={GAME}>Play</a>
            <a class="s-btn" href={BOOK}>Design book</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const b = __SITE_BUILD__;
  return (
    <footer class="s-foot">
      <div class="s-wrap foot-in">
        <p><b>BFG</b>. Big guns, built by you. A tower defense for the browser.</p>
        <p class="foot-links">
          <a href={GAME}>Play</a><a href={BOOK}>Design book</a><a href={ROOT + '#workshop'}>Workshop</a>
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
        <WipSign />
        <Weapons />
        <Growth />
        <Run />
        <Workshop />
        <Status />
      </main>
      <Footer />
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
