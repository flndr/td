// Full-screen overlays: title, perk pick, pause menu, game over, lab.
import { useEffect, useState } from 'preact/hooks';
import { clock, fmt, metaCost, metaDefs, metaEffect, rarity, tdef } from './data';
import { BackIcon, GfxIcon, PlayIcon, ShardIcon, SkullIcon, SoundIcon } from './icons';
import { GAME_NAME, act, level, over, perk, saveData, shares, wave } from './store';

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
    </div>
  );
}

export function Title() {
  const s = saveData.value;
  // Last word on the second line ("AGE OF" / "DEFENSE"); a plain split dropped every word after the second.
  const words = GAME_NAME.split(' ');
  const b = words.length > 1 ? words.pop() : '';
  const a = words.join(' ');
  return (
    <div class="ov ov-title" role="dialog" aria-label={GAME_NAME}>
      <div class="ttl">
        <h1 class="logo"><span class="l1">{a}</span><span class="l2">{b ?? ''}</span></h1>
        <p class="tag">Endless neon tower defense</p>
      </div>
      <div class="ttl-stats">
        <div class="tstat"><span class="lbl">BEST WAVE</span><span class="v">{s.best > 0 ? s.best : '-'}</span></div>
        <div class="tstat"><span class="lbl">SHARDS</span><span class="v shard"><ShardIcon size={14} />{fmt(s.shards)}</span></div>
      </div>
      <div class="ttl-btns">
        <button class="btn big primary" onClick={() => act().play()}><PlayIcon size={18} />PLAY</button>
        <button class="btn big lab" onClick={() => act().openLab('title')}><ShardIcon size={16} />LAB</button>
        <Toggles />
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

export function PerkPick() {
  const p = perk.value;
  if (!p) return null;
  return (
    <div class="ov ov-perk" role="dialog" aria-label={`Level ${p.level}: choose a perk`}>
      <div class="perk-head">
        <span class="perk-lv">LEVEL {p.level}</span>
        <span class="perk-sub">Choose one upgrade</span>
      </div>
      <div class="perk-cards">
        {p.cards.map(({ def, owned }, i) => {
          const r = rarity[def.rarity] ?? rarity[0];
          const cap = def.max != null ? `${owned}/${def.max}` : owned > 0 ? `x${owned}` : '';
          return (
            <button key={def.id} class="perk-card" style={`--rc:${r.color};animation-delay:${i * 60}ms`}
              aria-label={`${def.name}, ${r.name}. ${def.desc}.${owned ? ` Owned ${owned}.` : ''}`}
              onClick={() => act().pickPerk(def.id)}>
              <span class="pc-top">
                <span class="pc-rar">{r.name.toUpperCase()}</span>
                {cap && <span class="pc-own">OWNED {cap}</span>}
              </span>
              <span class="pc-name">{def.name}</span>
              <span class="pc-desc">{def.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Two-tap confirm without dialogs.
function useConfirm(): [string | null, (id: string, run: () => void) => void] {
  const [armedId, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armedId) return;
    const t = setTimeout(() => setArmed(null), 2600);
    return () => clearTimeout(t);
  }, [armedId]);
  return [armedId, (id, run) => {
    if (armedId === id) { setArmed(null); run(); } else { act().ui(); setArmed(id); }
  }];
}

export function PauseMenu() {
  const [armedId, confirm] = useConfirm();
  const rows = shares.value;
  return (
    <div class="ov ov-pause" role="dialog" aria-label="Paused">
      <div class="menu">
        <h2 class="menu-h">PAUSED</h2>
        <p class="menu-sub">Wave {Math.max(1, wave.value)} · Level {level.value} · PLAN keeps the game paused so you can build and upgrade</p>
        <div class="menu-row">
          <button class="btn big primary" onClick={() => act().resume()}><PlayIcon size={18} />RESUME</button>
          <button class="btn big plan" onClick={() => act().plan()}>PLAN</button>
        </div>
        <div class="summary" aria-label="Damage by tower type">
          <div class="sum-h">DAMAGE SHARE</div>
          {rows.length === 0 && <div class="sum-empty">No damage dealt yet.</div>}
          {rows.slice(0, 6).map((r) => {
            const d = tdef(r.type);
            return (
              <div class="sum-row" key={r.type}>
                <span class="sum-name" style={{ color: d.color }}>{d.name}</span>
                <span class="sum-bar"><span class="sum-fill" style={`background:${d.color};transform:scaleX(${r.share})`} /></span>
                <span class="sum-pct">{Math.round(r.share * 100)}%</span>
              </div>
            );
          })}
        </div>
        <Toggles />
        <div class="menu-row">
          <button class={'btn mid' + (armedId === 'restart' ? ' warn' : '')} onClick={() => confirm('restart', () => act().restart())}>
            {armedId === 'restart' ? 'TAP TO CONFIRM' : 'RESTART'}
          </button>
          <button class={'btn mid' + (armedId === 'quit' ? ' warn' : '')} onClick={() => confirm('quit', () => act().toTitle())}>
            {armedId === 'quit' ? 'TAP TO CONFIRM' : 'QUIT TO TITLE'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOver() {
  const o = over.value;
  if (!o) return null;
  return (
    <div class="ov ov-over" role="dialog" aria-label="Game over">
      <div class="menu">
        <SkullIcon size={34} />
        <h2 class="menu-h over-h">CORE BREACHED</h2>
        <div class="over-wave">
          <span class="lbl">WAVE REACHED</span>
          <span class="ow-n">{o.wave}</span>
          {o.best && <span class="newbest">NEW BEST</span>}
        </div>
        <div class="over-grid">
          <div class="og"><span class="lbl">KILLS</span><span class="v">{fmt(o.kills)}</span></div>
          <div class="og"><span class="lbl">TIME</span><span class="v">{clock(o.time)}</span></div>
          <div class="og"><span class="lbl">LEVEL</span><span class="v">{o.level}</span></div>
          <div class="og"><span class="lbl">SHARDS</span><span class="v shard"><ShardIcon size={13} />+{fmt(o.shards)}</span></div>
        </div>
        <button class="btn big primary" onClick={() => act().play()}><PlayIcon size={18} />AGAIN</button>
        <button class="btn big lab" onClick={() => act().openLab('over')}><ShardIcon size={16} />LAB</button>
        <button class="btn link" onClick={() => act().toTitle()}>Title screen</button>
      </div>
    </div>
  );
}

export function Lab() {
  const s = saveData.value;
  return (
    <div class="ov ov-lab" role="dialog" aria-label="Lab: permanent upgrades">
      <div class="lab-head">
        <button class="btn sq" aria-label="Back" onClick={() => act().closeLab()}><BackIcon /></button>
        <h2 class="menu-h">LAB</h2>
        <span class="lab-bal" aria-label="Shards"><ShardIcon size={15} />{fmt(s.shards)}</span>
      </div>
      <p class="lab-sub">Permanent upgrades. They apply to every run from now on.</p>
      <div class="lab-list scroll">
        {metaDefs.map((m) => {
          const lv = s.meta[m.id] ?? 0;
          const maxed = lv >= m.max;
          const price = metaCost(lv);
          const ok = !maxed && s.shards >= price;
          return (
            <div class="lab-row" key={m.id}>
              <div class="lab-txt">
                <span class="lab-name">{m.name} <span class="lab-lv">{lv}/{m.max}</span></span>
                <span class="lab-eff">{lv > 0 ? <>Now <b>{metaEffect(m.desc, lv)}</b></> : <>Each level: {m.desc}</>}</span>
              </div>
              <button class={'btn buy' + (ok ? '' : ' poor')} disabled={maxed}
                aria-label={maxed ? `${m.name} maxed` : `Buy ${m.name} for ${price} shards`}
                onClick={() => act().buyMeta(m.id)}>
                {maxed ? 'MAX' : <><ShardIcon size={11} color="currentColor" />{fmt(price)}</>}
              </button>
            </div>
          );
        })}
      </div>
      <button class="btn big primary lab-play" onClick={() => act().play()}><PlayIcon size={18} />PLAY</button>
    </div>
  );
}
