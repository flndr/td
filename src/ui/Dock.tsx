// Bottom dock: the build tray, or the panel of the selected tower.
import { CanvasIcon } from './CanvasIcon';
import { fmt, hasTargeting, tdef, tierName, towerOrder } from './data';
import { CloseIcon, GoldIcon } from './icons';
import { act, afford, armed, buyMul, costs, selected, type BuyMul, type SelView } from './store';
import type { ComponentChild } from 'preact';
import type { TargetMode, TowerId, Track } from '../types';

function TrayButton({ type }: { type: TowerId }) {
  const d = tdef(type);
  const on = armed.value === type;
  const ok = afford.value[type];
  const price = costs.value[type];
  return (
    <button
      class={'tray-btn' + (on ? ' armed' : '') + (ok ? '' : ' poor')}
      style={`--tc:${d.color}`}
      aria-label={`${d.name}, ${d.role}, costs ${fmt(price)} gold${on ? ', armed' : ''}`}
      aria-pressed={on}
      data-tower={type}
      onPointerDown={(e) => act().trayDown(type, e as unknown as PointerEvent)}
      onClick={(e) => { if (e.detail === 0) act().trayKey(type); }}
    >
      <CanvasIcon kind="tower" type={type} size={30} />
      <span class="tray-txt">
        <span class="tray-name">{d.name}</span>
        <span class="tray-price"><GoldIcon size={9} color="currentColor" />{fmt(price)}</span>
      </span>
    </button>
  );
}

function Tray() {
  const a = armed.value;
  const d = a ? tdef(a) : null;
  return (
    <div class="tray">
      <div class="tray-info">
        {d ? (
          <>
            <span class="ti-txt" style={{ color: d.color }}>
              <b>{d.name.toUpperCase()}</b> <span class="ti-role">{d.role}</span> <span class="ti-blurb">{d.blurb}</span>
            </span>
            <button class="btn chip cancel" aria-label="Cancel placing" onClick={() => act().disarm()}>
              <CloseIcon size={10} />CANCEL
            </button>
          </>
        ) : (
          <span class="ti-hint">Tap a tower, then tap the board. Or drag it straight on.</span>
        )}
      </div>
      <div class="tray-grid">
        {towerOrder.map((t) => <TrayButton key={t} type={t} />)}
      </div>
    </div>
  );
}

const MODES: { id: TargetMode; label: string }[] = [
  { id: 'first', label: 'First' }, { id: 'strong', label: 'Strong' }, { id: 'last', label: 'Last' },
];
const MULS: { id: BuyMul; label: string }[] = [{ id: 1, label: 'x1' }, { id: 10, label: 'x10' }, { id: 0, label: 'Max' }];

function Upgrade({ s, track }: { s: SelView; track: Track }) {
  const d = tdef(s.type);
  const tr = d.tracks[track];
  const q = s.quotes[track];
  const lvl = s.lv[track];
  const capTxt = tr.max < 999 ? `${lvl}/${tr.max}` : `${lvl}`;
  const mul = buyMul.value;
  let price: ComponentChild;
  if (q.maxed) price = <span class="up-max">MAX</span>;
  else {
    price = (
      <span class="up-price">
        <span class="up-cost"><GoldIcon size={9} color="currentColor" />{fmt(q.cost)}</span>
        {mul !== 1 && q.levels > 0 && <span class="up-n">+{q.levels}</span>}
      </span>
    );
  }
  return (
    <button
      class={'up' + (q.maxed ? ' maxed' : q.afford ? '' : ' poor')}
      aria-label={`Upgrade ${tr.name}, level ${lvl}. ${tr.tip}. ${q.maxed ? 'Maxed' : `Costs ${fmt(q.cost)} gold`}`}
      disabled={q.maxed}
      onClick={() => act().upgrade(track)}
    >
      <span class="up-head"><span class="up-name">{tr.name}</span><span class="up-lv">{capTxt}</span></span>
      <span class="up-tip">{tr.tip}</span>
      {price}
    </button>
  );
}

function Panel({ s }: { s: SelView }) {
  const d = tdef(s.type);
  const stat = s.extra || `${fmt(s.dps)} DPS · ${fmt(s.kills)} kills`;
  const mul = buyMul.value;
  return (
    <div class="panel" style={`--tc:${d.color}`}>
      <div class="pn-row1">
        <span class="pn-ico"><CanvasIcon kind="tower" type={s.type} size={34} tier={s.tier} /></span>
        <span class="pn-id">
          <span class="pn-name">{d.name.toUpperCase()} <span class="pn-mk">MK {tierName(s.tier)}</span></span>
          <span class="pn-stat">{stat}</span>
        </span>
        <button class="btn sell" aria-label={`Sell for ${fmt(s.sell)} gold`} onClick={() => act().sell()}>
          <span class="sell-l">SELL</span>
          <span class="sell-v"><GoldIcon size={9} color="currentColor" />{fmt(s.sell)}</span>
        </button>
        <button class="btn sq close" aria-label="Close tower panel" onClick={() => act().closePanel()}><CloseIcon /></button>
      </div>
      <div class="pn-row2">
        {hasTargeting(s.type) ? (
          <div class="seg" role="group" aria-label="Targeting">
            {MODES.map((m) => (
              <button key={m.id} class={'seg-b' + (s.mode === m.id ? ' on' : '')} aria-pressed={s.mode === m.id}
                onClick={() => act().setMode(m.id)}>{m.label}</button>
            ))}
          </div>
        ) : <div class="seg-spacer">{s.type === 'snare' ? 'Hits everything in range' : s.type === 'rally' ? 'Boosts towers in range' : 'Pays out on a timer'}</div>}
        <div class="seg mul" role="group" aria-label="Buy amount">
          {MULS.map((m) => (
            <button key={m.id} class={'seg-b' + (mul === m.id ? ' on' : '')} aria-pressed={mul === m.id}
              onClick={() => act().setMul(m.id)}>{m.label}</button>
          ))}
        </div>
      </div>
      <div class="pn-ups">
        <Upgrade s={s} track={0} />
        <Upgrade s={s} track={1} />
        <Upgrade s={s} track={2} />
      </div>
    </div>
  );
}

export function Dock() {
  const s = selected.value;
  return <footer class="dock">{s ? <Panel s={s} /> : <Tray />}</footer>;
}
