// "Copy build from…" on the tower page: the player's other towers with the same weapon (level, second weapon,
// specialization), then what copying one would do (the second weapon and its price, the ranks it buys, what is
// still missing and why) before anything is bought; the copy itself goes through the host (copy.ts).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { sheet } from '../model';
import { RULES } from '../data';
import { useUi } from './ctx';
import type { CopySource } from './host';
import { copySummary, missingLine, planCopy, runCopy, type CopyPlan } from './copy';
import { wname, wshortName } from './common';
import { IcCopy, IcNext } from './icons';

const specOf = (s: CopySource): string => sheet(s.build).spec?.keystoneName ?? 'no form';
const secOf = (s: CopySource): string => (s.build.secondary ? `+ ${wshortName(s.build.secondary)}` : 'no second weapon');

export function CopyBuild(): JSX.Element | null {
  const ui = useUi();
  const { host } = ui;
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const sources = host.copySources?.() ?? [];
  if (!host.copySources || sources.length === 0) return null;
  const b = ui.build.value;
  const close = () => { setOpen(false); setPick(null); };
  const src = pick !== null ? sources.find((s) => s.key === pick) ?? null : null;
  return (
    <>
      <button type="button" class="rp-btn rp-wide rp-copybtn" onClick={() => setOpen(true)}>
        <IcCopy /> Copy build from… <span>{sources.length} other {wshortName(b.weapon)}{sources.length === 1 ? '' : 's'}</span>
      </button>
      {open && (
        <div class="rp-cp" role="dialog" aria-label="Copy a build" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div class="rp-cp-panel">
            {src ? <Confirm src={src} plan={planCopy(b, src.build)} onBack={() => setPick(null)} onDone={close} /> : (
              <>
                <h2 class="rp-cp-h">Copy a build to this {wname(b.weapon)}</h2>
                <p class="rp-cp-sub">It gets the same second weapon (if it has none) and the same skills, as far as its level and points allow.</p>
                <ul class="rp-cp-list">
                  {sources.map((s) => {
                    const p = planCopy(b, s.build);
                    return (
                      <li key={s.key}>
                        <button type="button" class="rp-cp-row" onClick={() => setPick(s.key)}>
                          <span class="rp-cp-lv"><span>Lv</span><b class="rp-num">{s.build.level}</b></span>
                          <span class="rp-cp-t"><b>{s.label}</b><span>{specOf(s)} · {secOf(s)}</span></span>
                          <span class="rp-cp-n"><b class="rp-num">{p.ranks}</b><span>{p.ranks === 1 ? 'rank' : 'ranks'}</span></span>
                          <IcNext />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" class="rp-btn rp-wide" onClick={close}>Cancel</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Confirm({ src, plan, onBack, onDone }: { src: CopySource; plan: CopyPlan; onBack: () => void; onDone: () => void }): JSX.Element {
  const ui = useUi();
  const { host } = ui;
  const nothing = plan.ranks === 0 && !plan.secondary;
  const miss = missingLine(plan);
  const go = () => {
    const r = runCopy(plan, { buy: host.buy, buyMany: host.buyMany, pickSecondary: host.pickSecondary, build: host.build });
    if (r.ranks > 0 || r.secondary) host.copied?.(src.key);
    // what happened, against the build as it is now (a refusal on the way stops the copy and says why)
    const left = planCopy(host.build(), src.build);
    ui.say(r.error ? `${copySummary(left, r, plan.secondary)} Stopped: ${r.error}` : copySummary(left, r, plan.secondary), !!r.error);
    onDone();
  };
  return (
    <>
      <h2 class="rp-cp-h">Copy from {src.label} · Lv {src.build.level}</h2>
      <p class="rp-cp-sub">{specOf(src)} · {secOf(src)}</p>
      <ul class="rp-cp-plan">
        {plan.secondary && (
          <li class="is-sec"><b>Second weapon: {wname(plan.secondary)}</b><span>Costs {plan.secondaryCost} points (from level {RULES.gateway.level}). One second weapon per tower.</span></li>
        )}
        {!plan.secondary && plan.secondaryWhy && src.build.secondary && (
          <li class="is-miss"><b>Not the second weapon ({wname(src.build.secondary)})</b><span>{plan.secondaryWhy}.</span></li>
        )}
        <li><b>Buys {plan.ranks} {plan.ranks === 1 ? 'rank' : 'ranks'}</b><span>for {plan.points} {plan.points === 1 ? 'point' : 'points'}: the form and its upgrades first, then the rest.</span></li>
        {miss && <li class="is-miss"><b>Still missing</b><span>{miss}.</span></li>}
      </ul>
      <div class="rp-row2">
        <button type="button" class="rp-btn" onClick={onBack}>Back</button>
        <button type="button" class="rp-btn rp-btn-gold" aria-disabled={nothing} onClick={() => { if (!nothing) go(); }}>
          {nothing ? 'Nothing to copy' : 'Copy'}
        </button>
      </div>
    </>
  );
}
