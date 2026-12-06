// Full-screen overlays: title, perk pick, pause menu, game over, lab.
import { useEffect, useRef, useState } from 'preact/hooks';
import { clock, fmt, metaCost, metaDefs, metaEffect, metaName, tdef } from './data';
import { BackIcon, GfxIcon, PlayIcon, ShardIcon, SkullIcon, SoundIcon } from './icons';
import { GAME_NAME, act, inSite, level, over, resume, saveData, shares, starting, techLevel, titleArt, wave, worldAge } from './store';
import { AGES, CLOCK_MASTERY } from '../data/ages';
import type { ShareRow } from './store';
import * as M from './machines/store';
import { laneColour, laneTitle } from './machines/logic';
import { Lane } from './machines/parts';

const ageName = (a: number): string => AGES[Math.max(0, Math.min(5, a))].name;

// Run summary by family: damage share bar, kills and towers built. The machine game: by mastery (lane names),
// and "built" counts the machines that installed it.
function FamilySummary({ rows, max = 8 }: { rows: ShareRow[]; max?: number }) {
  const mm = M.on.value;
  return (
    <div class="summary" aria-label={mm ? 'Damage by mastery' : 'Damage by tower family'}>
      <div class="sum-h">{mm ? 'BY MASTERY · DAMAGE · KILLS · INSTALLED' : 'BY FAMILY · DAMAGE · KILLS · BUILT'}</div>
      {rows.length === 0 && <div class="sum-empty">{mm ? 'No mastery installed yet.' : 'No towers built yet.'}</div>}
      {rows.slice(0, max).map((r) => {
        const d = mm ? { name: laneTitle(r.type), color: laneColour(r.type) } : tdef(r.type);
        return (
          <div class="sum-row" key={r.type}>
            <span class="sum-name" style={{ color: d.color }}>{d.name}</span>
            <span class="sum-bar"><span class="sum-fill" style={`background:${d.color};transform:scaleX(${r.share})`} /></span>
            <span class="sum-pct">{Math.round(r.share * 100)}%</span>
            <span class="sum-k">{fmt(r.kills)}</span>
            <span class="sum-b">{r.built}</span>
          </div>
        );
      })}
    </div>
  );
}

function Toggles() {
  const s = saveData.value;
  return (
    <div class="toggles">
      <button class={'btn tog' + (s.sound ? ' on' : '')} aria-pressed={s.sound} onClick={() => act().setSound(!s.sound)}>
        <SoundIcon on={s.sound} />
        <span>Sound <b>{s.sound ? 'ON' : 'OFF'}</b></span>
      </button>
      <button class={'btn tog' + (s.quality === 'high' ? ' on' : '')} aria-pressed={s.quality === 'high'}
        onClick={() => act().setQuality(s.quality !== 'high')}>
        <GfxIcon />
        <span>Graphics <b>{s.quality === 'high' ? 'HIGH' : 'LOW'}</b></span>
      </button>
      <button class={'btn tog' + (s.autoPerks ? ' on' : '')} aria-pressed={s.autoPerks}
        aria-label={`Open ${M.on.value ? 'item picks' : 'perks'} automatically: ${s.autoPerks ? 'on' : 'off'}`} onClick={() => act().setAutoPerks(!s.autoPerks)}>
        <span>{M.on.value ? 'Items' : 'Perks'} <b>{s.autoPerks ? 'AUTO' : 'BADGE'}</b></span>
      </button>
      {M.on.value && (
        <button class={'btn tog' + (s.treePause ? ' on' : '')} aria-pressed={s.treePause}
          aria-label={`The game pauses while a machine sheet is open (its panel, its tree, its character page, the builds, the stash):${s.treePause ? 'on' : 'off'}`} onClick={() => M.act().setTreePause(!s.treePause)}>
          <span>Panels <b>{s.treePause ? 'PAUSE' : 'LIVE'}</b></span>
        </button>
      )}
    </div>
  );
}

export function Title() {
  const s = saveData.value;
  const r = resume.value;
  const [armedId, confirm] = useConfirm();
  const busy = starting.value;
  // Last word on its own line ("AGE OF" / "DEFENSE").
  const words = GAME_NAME.split(' ');
  const b = words.length > 1 ? words.pop() : '';
  const a = words.join(' ');
  // The machine game starts in the Industrial Age and keeps its own records.
  const mm = M.on.value;
  const best = mm ? s.bestM : s.best;
  const bestAge = mm ? Math.max(CLOCK_MASTERY.firstAge, s.bestAgeM) : s.bestAge;
  const firstAge = mm ? 'Industrial Age' : 'Stone Age';
  return (
    <div class="ov ov-title" role="dialog" aria-label={GAME_NAME}>
      {/* The picture: the first age's board in daylight, shown once the renderer has fetched it (same file). */}
      <img class={'ttl-pic' + (titleArt.value === 'ready' ? ' on' : '')} src={titleArt.value === 'ready' ? (mm ? 'art/industrial/board.webp' : 'art/stone/board.webp') : undefined} alt="" aria-hidden="true" />
      <div class="ttl">
        <h1 class="ttl-plate"><span class="l1">{a}</span><span class="l2">{b ?? ''}</span></h1>
        <p class="tag">{mm ? 'One machine, your build: hold the gate from steam into the future' : 'Hold the gate from the Stone Age to the Future'}</p>
        {/* The classic tower game on the website (classic/): it says what it is, and where the new game is. */}
        {!mm && inSite.value && <p class="ttl-classic">The classic tower game. The new machine game is under <a href="../play/">Play</a>.</p>}
      </div>
      <div class="ttl-foot">
        <div class="ttl-stats">
          <div class="tstat"><span class="lbl">BEST WAVE</span><span class="v">{best > 0 ? fmt(best) : '-'}</span></div>
          <div class="tstat"><span class="lbl">FURTHEST AGE</span><span class="v age">{best > 0 ? ageName(bestAge).replace(/ Age$/, '') : '-'}</span></div>
          <div class="tstat"><span class="lbl">SHARDS</span><span class="v shard"><ShardIcon size={14} />{fmt(s.shards)}</span></div>
        </div>
        <div class="ttl-btns">
          {r ? (
            <>
              <button class={'btn big primary' + (busy ? ' wait' : '')} aria-busy={busy} onClick={() => act().continueRun()}>
                {busy ? <><i class="ttl-spin" />LOADING</> : <><PlayIcon size={18} />CONTINUE · WAVE {fmt(r.wave)}</>}
              </button>
              <button class={'btn big' + (armedId === 'new' ? ' warn' : '')} onClick={() => confirm('new', () => act().play())}>
                {armedId === 'new' ? `END WAVE ${fmt(r.wave)} RUN? TAP AGAIN` : 'NEW RUN'}
              </button>
            </>
          ) : (
            <button class={'btn big primary' + (busy ? ' wait' : '')} aria-busy={busy} onClick={() => act().play()}>
              {busy ? <><i class="ttl-spin" />LOADING</> : <><PlayIcon size={18} />PLAY</>}
            </button>
          )}
          <button class="btn big lab" onClick={() => act().openLab('title')}><ShardIcon size={16} />UPGRADES</button>
          <Toggles />
          {inSite.value && <div class="site-links"><a class="site-link" href="../">Website</a></div>}
          {r && armedId === 'new' && <p class="ttl-note">The run in progress ends and pays its shards, as if lost at wave {fmt(r.wave)}.</p>}
          {/* Always laid out (visibility only), so the title never jumps when the art arrives. */}
          <p class={'ttl-load' + (titleArt.value === 'loading' ? ' on' : '')} role="status" aria-hidden={titleArt.value !== 'loading'}>
            <i class="ttl-spin" />Loading the {firstAge}…
          </p>
        </div>
      </div>
    </div>
  );
}

export function RotateHint() {
  return (
    <div class="ov ov-rotate" role="dialog" aria-label="Turn your phone upright to play">
      <svg class="rot-ico" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <rect x="20" y="6" width="24" height="42" rx="4" fill="none" stroke="currentColor" stroke-width="3" />
        <path d="M29 42H35" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
        <path d="M10 46A24 24 0 0 0 30 58" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round" />
        <path d="M24 54L30 58L26 63" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <h2 class="menu-h">ROTATE YOUR PHONE</h2>
      <p class="rot-sub">The battlefield needs portrait. The game is on hold until you turn it upright.</p>
    </div>
  );
}

// Two-tap confirm without dialogs.
// The "tap again" state ignores taps for 350 ms after it appears (a quick double tap must not confirm).
function useConfirm(): [string | null, (id: string, run: () => void) => void] {
  const [armedId, setArmed] = useState<string | null>(null);
  const at = useRef(0);
  useEffect(() => {
    if (!armedId) return;
    const t = setTimeout(() => setArmed(null), 2600);
    return () => clearTimeout(t);
  }, [armedId]);
  return [armedId, (id, run) => {
    if (armedId === id) { if (performance.now() - at.current >= 350) { setArmed(null); run(); } }
    else { act().ui(); at.current = performance.now(); setArmed(id); }
  }];
}

export function PauseMenu() {
  const [armedId, confirm] = useConfirm();
  const rows = shares.value;
  return (
    <div class="ov ov-pause" role="dialog" aria-label="Paused">
      <div class="menu">
        <h2 class="menu-h">PAUSED</h2>
        <p class="menu-sub">Wave {fmt(Math.max(1, wave.value))} · {ageName(worldAge.value)} · {M.on.value ? `${M.boardCount.value} ${M.boardCount.value === 1 ? 'machine' : 'machines'}` : `Tech ${ageName(techLevel.value).replace(/ Age$/, '')}`} · {M.on.value ? 'Your level' : 'Level'} {fmt(level.value)}<br />PLAN keeps the game paused so you can build and {M.on.value ? 'level up' : 'upgrade'}</p>
        <div class="menu-row">
          <button class="btn big primary" onClick={() => act().resume()}><PlayIcon size={18} />RESUME</button>
          <button class="btn big plan" onClick={() => act().plan()}>PLAN</button>
        </div>
        {!M.on.value && <button class="btn mid abil" onClick={() => act().openRef({ fromTower: false })}>ABILITIES &amp; PLANS</button>}
        <FamilySummary rows={rows} max={6} />
        <Toggles />
        <div class="menu-row">
          <button class={'btn mid' + (armedId === 'restart' ? ' warn' : '')} onClick={() => confirm('restart', () => act().restart())}>
            {armedId === 'restart' ? 'TAP TO CONFIRM' : 'RESTART'}
          </button>
          <button class={'btn mid' + (armedId === 'quit' ? ' warn' : '')} onClick={() => confirm('quit', () => act().toTitle())}>
            {armedId === 'quit' ? 'TAP TO CONFIRM' : 'QUIT TO TITLE'}
          </button>
        </div>
        {inSite.value && <div class="site-links"><a class="site-link" href="../">Website</a><span class="site-note">your run is kept</span></div>}
      </div>
    </div>
  );
}

export function GameOver() {
  const o = over.value;
  if (!o) return null;
  const mo = M.on.value ? M.over.value : null; // the machine game's figures of the run
  return (
    <div class="ov ov-over" role="dialog" aria-label="Game over">
      <div class="menu">
        <SkullIcon size={34} />
        <h2 class="menu-h over-h">THE GATE HAS FALLEN</h2>
        <div class="over-wave">
          <span class="lbl">WAVE REACHED</span>
          <span class="ow-n">{fmt(o.wave)}</span>
          {o.best && <span class="newbest">NEW BEST</span>}
        </div>
        <div class="over-grid">
          <div class="og"><span class="lbl">KILLS</span><span class="v">{fmt(o.kills)}</span></div>
          <div class="og"><span class="lbl">TIME</span><span class="v">{clock(o.time)}</span></div>
          <div class="og"><span class="lbl">WORLD AGE</span><span class="v">{ageName(o.age).replace(/ Age$/, '')}{o.bestAge && <span class="newbest sm">BEST</span>}</span></div>
          {mo
            ? <div class="og"><span class="lbl">MACHINES BUILT</span><span class="v">{fmt(mo.built)}</span></div>
            : <div class="og"><span class="lbl">TECH</span><span class="v">{ageName(o.tech).replace(/ Age$/, '')}</span></div>}
          {mo && <div class="og"><span class="lbl">HIGHEST LEVEL</span><span class="v">{mo.topLevel > 0 ? fmt(mo.topLevel) : '-'}</span></div>}
          <div class="og"><span class="lbl">{mo ? 'YOUR LEVEL' : 'LEVEL'}</span><span class="v">{fmt(o.level)}</span></div>
          <div class="og"><span class="lbl">SHARDS</span><span class="v shard"><ShardIcon size={13} />+{fmt(o.shards)}</span></div>
          {mo && (
            <div class="og wide"><span class="lbl">MAIN LANES</span>
              <span class="v lanes">{mo.lanes.length ? mo.lanes.slice(0, 4).map((l) => <span class="og-lane" key={l} style={{ color: laneColour(l) }}><Lane id={l} size={15} />{laneTitle(l)}</span>) : '-'}</span>
            </div>
          )}
        </div>
        <FamilySummary rows={shares.value} max={8} />
        <div class="over-actions">
          <button class="btn big primary" onClick={() => act().play()}><PlayIcon size={18} />AGAIN</button>
          <button class="btn big lab" onClick={() => act().openLab('over')}><ShardIcon size={16} />UPGRADES</button>
          <button class="btn link" onClick={() => act().toTitle()}>Title screen</button>
        </div>
        {inSite.value && (
          <div class="site-links"><a class="site-link" href="../leaderboard/">Leaderboard</a><a class="site-link" href="../">Website</a></div>
        )}
      </div>
    </div>
  );
}

export function Lab() {
  const s = saveData.value;
  return (
    <div class="ov ov-lab" role="dialog" aria-label="Upgrades: permanent upgrades paid in shards">
      <div class="lab-head">
        <button class="btn sq" aria-label="Back" onClick={() => act().closeLab()}><BackIcon /></button>
        <h2 class="menu-h">UPGRADES</h2>
        <span class="lab-bal" aria-label="Shards"><ShardIcon size={15} />{fmt(s.shards)}</span>
      </div>
      <p class="lab-sub">Permanent upgrades. They apply to every run from now on.</p>
      <div class="lab-list scroll">
        {metaDefs.map((m) => {
          const lv = s.meta[m.id] ?? 0;
          const mm = M.on.value; // the machine game's words: machine damage, levels; two entries renamed
          const name = metaName(m, mm);
          const maxed = lv >= m.max;
          const price = metaCost(lv);
          const ok = !maxed && s.shards >= price;
          return (
            <div class="lab-row" key={m.id}>
              <div class="lab-txt">
                <span class="lab-name">{name} <span class="lab-lv">{lv}/{m.max}</span></span>
                <span class="lab-eff">
                  {lv > 0 ? <>Now <b>{metaEffect(m.id, lv, mm)}</b>{!maxed && <> · next {metaEffect(m.id, lv + 1, mm)}</>}</> : <>Level 1: {metaEffect(m.id, 1, mm)}</>}
                </span>
              </div>
              <button class={'btn buy' + (ok ? '' : ' poor')} disabled={maxed}
                aria-label={maxed ? `${name} maxed` : `Buy ${name} for ${price} shards`}
                onClick={() => act().buyMeta(m.id)}>
                {maxed ? 'MAX' : <><ShardIcon size={11} color="currentColor" />{fmt(price)}</>}
              </button>
            </div>
          );
        })}
      </div>
      <button class={'btn big primary lab-play' + (starting.value ? ' wait' : '')} aria-busy={starting.value} onClick={() => act().play()}>
        {starting.value ? <><i class="ttl-spin" />LOADING</> : <><PlayIcon size={18} />PLAY</>}
      </button>
    </div>
  );
}
