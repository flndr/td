// Landing page (./): first screen with PLAY, then the six ages, the eight tower families, how a run works,
// the enemies, the Tower Lab, the leaderboard and the build it reflects.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '../shared/site.css';
import './home.css';
import { SiteNav } from '../shared/nav';
import { TowerSprite } from '../shared/sprite';
import { LeaderboardPanel } from '../shared/Board';
import { ageName, readProgress, readSavedRun } from '../shared/game-save';
import { shot, shotsMatching, type Shot } from '../shared/shots';
import { BOARDS } from 'virtual:site-art';
import { AGES, ENEMIES, FAMILIES, STEPS } from './content';

const ROOT = './';
const PLAY = ROOT + 'play/';
const boardUrl = (age: string): string => ROOT + 'play/' + (BOARDS[age]?.image ?? `art/${age}/board.webp`);
const fmtN = (n: number): string => n.toLocaleString('en-US');
/** 1x1 transparent image: what a <picture> shows on screens where its picture is not wanted. */
const NONE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function PlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M6 3.5v13l10.5-6.5z" fill="currentColor" />
    </svg>
  );
}

/** An image that gets its source only once it is (nearly) on screen, clipped by scrolling strips too. */
function LazyImg({ src, alt, w, h, class: cls }: { src: string; alt: string; w: number; h: number; class?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [on, setOn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setOn(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: '300px 120px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <img ref={ref} class={(cls ?? '') + (loaded ? ' in' : '')} src={on ? src : undefined} alt={alt} width={w} height={h} decoding="async"
      onLoad={() => setLoaded(true)} />
  );
}

function Hero() {
  const run = readSavedRun();
  const prog = readProgress();
  const tall = shot('hero-tall.webp');
  const wide = shot('hero-wide.webp');
  const [inPic, setIn] = useState(false);
  return (
    <header class="hero">
      {/* Phone: one picture behind everything (a gameplay shot when there is one, else the Stone Age board). */}
      <picture class="hero-bg">
        {wide && <source media="(min-width: 900px)" srcset={wide.url} />}
        {!wide && <source media="(min-width: 900px)" srcset={NONE} />}
        <img class={inPic ? 'in' : ''} src={tall ? tall.url : boardUrl('stone')} alt="" fetchpriority="high" decoding="async" onLoad={() => setIn(true)} />
      </picture>
      <div class="hero-in s-wrap">
        <div class="hero-copy">
          <h1 class="hero-plate s-plate brass"><span class="l1">Age of</span><span class="l2">Defense</span></h1>
          <p class="hero-tag">A tower defense game for your phone. Hold the gate from the Stone Age to the Future, one wave at a time.</p>
          <div class="hero-act">
            <a class="s-btn primary big hero-play" href={PLAY}>
              <PlayIcon />{run && run.wave > 0 ? <>Continue: wave {fmtN(run.wave)}</> : 'Play'}
            </a>
            <p class="hero-sub">
              {prog.best > 0
                ? <>Your best: wave <b>{fmtN(prog.best)}</b>, {ageName(prog.bestAge)} world.</>
                : <>Plays in the browser, held upright. Nothing to install.</>}
            </p>
            <div class="hero-links">
              <a href="#towers">Towers</a><a href="#how">How a run works</a><a href={ROOT + 'lab/'}>Tower Lab</a>
            </div>
          </div>
        </div>
        {/* Wide screens without a wide shot: the same map in two ages, side by side. */}
        {!wide && (
          <div class="hero-boards" aria-hidden="true">
            <picture><source media="(min-width: 900px)" srcset={boardUrl('stone')} /><img class="b1" src={NONE} alt="" width={780} height={1170} /></picture>
            <picture><source media="(min-width: 900px)" srcset={boardUrl('future')} /><img class="b2" src={NONE} alt="" width={780} height={1170} loading="lazy" /></picture>
          </div>
        )}
      </div>
    </header>
  );
}

function Ages() {
  return (
    <section class="s-sec ages" id="ages" aria-labelledby="ages-h">
      <div class="s-wrap">
        <span class="s-kick">Six worlds</span>
        <h2 class="s-h2" id="ages-h">One road, six ages</h2>
        <p class="s-lead">You defend the same map all run long. Every 30 waves it jumps to the next age: new ground, new buildings, new enemies on the same road.</p>
      </div>
      <ol class="ages-strip s-wrap" aria-label="The six ages">
        {AGES.map((a, i) => {
          const s: Shot | null = shot(`${a.id}-phone.webp`);
          return (
            <li class="age-card" key={a.id}>
              <div class={'age-pic' + (s ? ' shot' : '')}>
                <LazyImg src={s ? s.url : boardUrl(a.id)} alt={s ? s.alt : `The map in the ${a.name}`} w={s?.w || 780} h={s?.h || 1170} />
                <span class="age-n">{i + 1}</span>
              </div>
              <div class="age-txt">
                <h3>{a.name}</h3>
                <p class="age-w s-num">{a.waves}</p>
                <p>{a.line}</p>
                <p class="age-boss">{a.boss}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Gallery() {
  const shots = shotsMatching(/^detail-/);
  if (!shots.length) return null;
  return (
    <section class="s-sec gallery" aria-labelledby="gal-h">
      <div class="s-wrap">
        <span class="s-kick">From the game</span>
        <h2 class="s-h2" id="gal-h">Up close</h2>
      </div>
      <ul class="gal-strip s-wrap">
        {shots.map((s) => (
          <li key={s.file}><figure><LazyImg src={s.url} alt={s.alt} w={s.w || 780} h={s.h || 780} /><figcaption>{s.alt}</figcaption></figure></li>
        ))}
      </ul>
    </section>
  );
}

function Towers() {
  return (
    <section class="s-sec towers" id="towers" aria-labelledby="towers-h">
      <div class="s-wrap">
        <span class="s-kick">Eight families</span>
        <h2 class="s-h2" id="towers-h">Towers that grow up with you</h2>
        <p class="s-lead">Each family has one form per age, from a sling or a tar pit to lasers and stasis fields. Four are open at the start; the others unlock as your towers advance.</p>
        <ul class="tw-grid">
          {FAMILIES.map((f) => (
            <li key={f.id}>
              <a class="tw-card s-plate" href={`${ROOT}towers/#${f.id}`}>
                <span class="tw-pic"><TowerSprite root={ROOT} age={f.age} family={f.id} size={96} /></span>
                <span class="tw-txt">
                  <span class="tw-h"><b>{f.name}</b><span class="tw-role">{f.role}</span></span>
                  <span class="tw-line">{f.line}</span>
                  <span class="tw-forms">{f.from} <span aria-hidden="true">→</span><span class="s-sr">to</span> {f.to}</span>
                  <span class="tw-un">{f.unlock}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <a class="s-btn sec-btn" href={ROOT + 'towers/'}>All towers and their stats</a>
      </div>
    </section>
  );
}

function How() {
  return (
    <section class="s-sec how" id="how" aria-labelledby="how-h">
      <div class="s-wrap">
        <span class="s-kick">How a run works</span>
        <h2 class="s-h2" id="how-h">Build, upgrade, advance</h2>
        <ol class="how-steps">
          {STEPS.map((s, i) => (
            <li key={i} class="s-plate"><span class="how-n s-num" aria-hidden="true">{i + 1}</span><div><h3>{s.h}</h3><p>{s.p}</p></div></li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Enemies() {
  return (
    <section class="s-sec enemies" id="enemies" aria-labelledby="en-h">
      <div class="s-wrap">
        <span class="s-kick">The swarm</span>
        <h2 class="s-h2" id="en-h">Nine kinds of enemy, dressed for each age</h2>
        <p class="s-lead">The same nine kinds march in every world; only their clothes and machines change with the age, and each age makes them tougher.</p>
        <ul class="en-grid">
          {ENEMIES.map((e) => (<li key={e.name}><b>{e.name}</b><span>{e.line}</span></li>))}
        </ul>
        <a class="s-btn sec-btn" href={ROOT + 'enemies/'}>Every enemy, age by age</a>
      </div>
    </section>
  );
}

function Lab() {
  return (
    <section class="s-sec lab" id="lab" aria-labelledby="lab-h">
      <div class="s-wrap lab-in">
        <div class="lab-copy">
          <span class="s-kick">Tower Lab</span>
          <h2 class="s-h2" id="lab-h">Test before you spend</h2>
          <p class="s-lead">Four test lanes side by side. Pick towers, their age, upgrades and abilities, send any wave of the game at them and compare damage, damage per gold, kills and how fast each lane clears. It runs the game's own simulation.</p>
          <a class="s-btn lab sec-btn" href={ROOT + 'lab/'}>Open the Tower Lab</a>
        </div>
        <div class="lab-pic s-plate" aria-hidden="true">
          {['shooter', 'bombard', 'marksman', 'storm'].map((f) => (
            <div class="lab-lane" key={f}><TowerSprite root={ROOT} age="modern" family={f} size={72} /></div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Board() {
  return (
    <section class="s-sec board" id="leaderboard" aria-labelledby="lb-h">
      <div class="s-wrap">
        <span class="s-kick">Leaderboard</span>
        <h2 class="s-h2" id="lb-h">How far did you get?</h2>
        <p class="s-lead">Add your name and your best wave goes on the board.</p>
        <div class="board-panel"><LeaderboardPanel root={ROOT} compact /></div>
        <a class="s-btn sec-btn" href={ROOT + 'leaderboard/'}>Full leaderboard and your runs</a>
      </div>
    </section>
  );
}

function Footer() {
  const b = __SITE_BUILD__;
  return (
    <footer class="s-foot">
      <div class="s-wrap foot-in">
        <p><b>Age of Defense</b>. A tower defense game for the browser.</p>
        <p class="foot-links"><a href={PLAY}>Play</a><a href={ROOT + 'towers/'}>Towers</a><a href={ROOT + 'enemies/'}>Enemies</a><a href={ROOT + 'lab/'}>Tower Lab</a><a href={ROOT + 'leaderboard/'}>Leaderboard</a></p>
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
        <Ages />
        <Gallery />
        <Towers />
        <How />
        <Enemies />
        <Lab />
        <Board />
      </main>
      <Footer />
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
