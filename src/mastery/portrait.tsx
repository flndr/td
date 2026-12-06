// The machine's portrait. Two ways to draw it:
// - the layered pictures of src/mastery/art.ts once MACHINE_ART.available is true (chassis, then the modules of
//   the masteries the machine runs, in MACHINE_ART.order), falling back to the schematic if a picture is missing;
// - our own schematic: a chassis whose frame changes with the world age, and eight hardpoints where a module
//   appears in its mastery's colour as soon as that mastery is installed.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { MACHINE_ART } from './art';
import type { MasteryId } from './contract';
import { MASTERY_RULES } from './data/rules';
import { GRADES, TREE, type MachineBuild } from './model';
import { spineId } from './contract';

const R = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

/** Chassis by frame style: 0 riveted boiler on girder legs, 1 plated body on hydraulic struts, 2 floating shells over a hover ring. */
function Chassis({ k }: { k: number }): JSX.Element {
  if (k <= 0) {
    return (
      <g class="mt-pt-fr" {...R}>
        <path class="mt-pt-plate" d="M72 150L58 180H80L88 150ZM128 150L142 180H120L112 150Z" />
        <path d="M50 180H150" />
        <rect class="mt-pt-plate" x="64" y="84" width="72" height="68" rx="15" />
        <path class="mt-pt-thin" d="M64 100H136M64 138H136" />
        {[72, 86, 114, 128].map((x) => <circle key={'a' + x} class="mt-pt-dot" cx={x} cy="92" r="1.5" />)}
        {[72, 86, 100, 114, 128].map((x) => <circle key={'b' + x} class="mt-pt-dot" cx={x} cy="145" r="1.5" />)}
        <path class="mt-pt-plate" d="M78 84A22 22 0 0 1 122 84Z" />
        <circle class="mt-pt-eye" cx="100" cy="75" r="7" />
        <path class="mt-pt-thin" d="M100 75L104 71" />
        <path class="mt-pt-thin" d="M84 66V60M81 60H87" />
      </g>
    );
  }
  if (k === 1) {
    return (
      <g class="mt-pt-fr" {...R}>
        <path d="M76 150L62 170M124 150L138 170" stroke-width="5" />
        <path class="mt-pt-plate" d="M52 170H74V180H50ZM126 170H148L150 180H126Z" />
        <circle class="mt-pt-dot" cx="76" cy="152" r="3" /><circle class="mt-pt-dot" cx="124" cy="152" r="3" />
        <path d="M50 180H150" />
        <path class="mt-pt-plate" d="M72 84H128L138 100L134 152H66L62 100Z" />
        <path class="mt-pt-thin" d="M62 100H138M80 152V140H120V152M72 84L78 100M128 84L122 100" />
        <rect class="mt-pt-plate" x="82" y="62" width="36" height="22" rx="5" />
        <rect class="mt-pt-eye" x="88" y="69" width="24" height="7" rx="3.5" />
      </g>
    );
  }
  return (
    <g class="mt-pt-fr" {...R}>
      <ellipse cx="100" cy="178" rx="30" ry="5" />
      <ellipse class="mt-pt-thin" cx="100" cy="178" rx="18" ry="3" />
      <path class="mt-pt-thin" d="M88 160L84 172M112 160L116 172M100 162V173" stroke-dasharray="2 3" />
      <path class="mt-pt-plate" d="M66 84H134L130 120H70Z" />
      <path class="mt-pt-plate" d="M74 126H126L116 156H84Z" />
      <path class="mt-pt-glow" d="M71 123H129" />
      <path class="mt-pt-thin" d="M82 84L86 120M118 84L114 120" />
      <path class="mt-pt-plate" d="M100 58L116 72L100 82L84 72Z" />
      <circle class="mt-pt-eye" cx="100" cy="71" r="4.5" />
    </g>
  );
}

/** Where each mastery bolts on, and what its module looks like. Unknown ids get a plain plug on the chest. */
const MODULES: Record<string, { at: [number, number]; body: JSX.Element }> = {
  // right arm: three barrels
  shooter: { at: [140, 110], body: <g><rect x="136" y="100" width="12" height="20" rx="3" /><path d="M148 104H184M148 110H186M148 116H184" /><path d="M175 101V119" stroke-width="3.4" /></g> },
  // left arm: one long lance with a sight
  marksman: { at: [60, 110], body: <g><rect x="52" y="100" width="12" height="20" rx="3" /><path d="M52 107L10 99" stroke-width="4.2" /><path d="M52 114L26 109" /><path d="M42 98L30 95.6" stroke-width="3.2" /><circle cx="27" cy="95" r="2.6" /></g> },
  // right shoulder: a short fat tube
  bombard: { at: [132, 84], body: <g><path d="M126 83L145 56L156 64L137 90Z" /><path d="M142 51L160 64" stroke-width="3.6" /><circle cx="131" cy="86" r="4.5" /></g> },
  // left shoulder: a dish on a mast, sending
  rally: { at: [68, 84], body: <g><path d="M70 84L61 60" /><path d="M49 66A13 13 0 0 1 67 49Z" /><path d="M58 57.5L52 51" /><path class="mt-pt-wave" d="M41 55A20 20 0 0 1 55 41M34 51A27 27 0 0 1 51 34" /></g> },
  // top: two prongs with an arc between them
  storm: { at: [100, 62], body: <g><rect x="92" y="57" width="16" height="7" rx="2" /><path d="M95 57L88 40L91 28M105 57L112 40L109 28" /><path class="mt-pt-wave" d="M91 36L96 40L101 32L105 39L109 35" /></g> },
  // chest: a cog with a coin slot
  treasury: { at: [100, 120], body: <g><circle cx="100" cy="120" r="9.5" /><path d="M100 107V110.5M100 129.5V133M87 120H90.5M109.5 120H113M90.8 110.8L93.3 113.3M106.7 126.7L109.2 129.2M109.2 110.8L106.7 113.3M93.3 126.7L90.8 129.2" /><path class="mt-pt-solid" d="M100 115.5L104.5 120L100 124.5L95.5 120Z" /></g> },
  // left hip: two canisters and a feed tube
  plague: { at: [62, 138], body: <g><rect x="41" y="126" width="10" height="25" rx="4" /><rect x="53" y="133" width="9" height="18" rx="3.5" /><path d="M44 126V122H48V126" /><path d="M46 122C46 112 58 118 64 110" /></g> },
  // base: a cold ring round the feet
  snare: { at: [100, 176], body: <g><ellipse cx="100" cy="177" rx="52" ry="8" /><path d="M48 177L42 177M152 177L158 177M62 171L58 167M138 171L142 167M100 185V190" /><path class="mt-pt-wave" d="M70 183L66 188M130 183L134 188" /></g> },
};

export interface PortraitProps {
  build: MachineBuild;
  /** The machine's frame: an index into the world ages (0 = the first), or a frame id of MACHINE_ART.frames.
   *  Default: the build's world age. */
  frame?: number | string;
  /** Nodes bought a moment ago: a new module plays its short motion. */
  fresh?: ReadonlySet<string>;
  /** Draw the finer lines of the schematic (large portraits). */
  detail?: boolean;
  /** Where the layered pictures are, relative to the page: <base>/<frame>/chassis.webp. Default MACHINE_ART.base
   *  ('./art/machine', a page with the pictures beside it); a site page can say '../play/art/machine'. */
  base?: string;
}
const NONE: ReadonlySet<string> = new Set();
/** Frame as an index into the world ages. */
function frameIndex(frame: number | string | undefined, worldAge: number): number {
  const ages = MASTERY_RULES.worldAges.length;
  let i = worldAge;
  if (typeof frame === 'number') i = frame;
  else if (typeof frame === 'string') {
    const at = MACHINE_ART.frames.indexOf(frame);
    const byAge = MASTERY_RULES.worldAges.findIndex((a) => a.id === frame);
    i = at >= 0 ? at : byAge >= 0 ? byAge : worldAge;
  }
  return Math.max(0, Math.min(ages - 1, Math.floor(i) || 0));
}

export function Schematic({ build, frame, fresh = NONE, detail }: PortraitProps): JSX.Element {
  const ages = MASTERY_RULES.worldAges.length;
  const age = frameIndex(frame, build.worldAge);
  // three drawn frames, spread over however many ages the rules have
  const k = ages <= 1 ? 0 : Math.round((age / (ages - 1)) * 2);
  const runs = (m: MasteryId): number => GRADES.filter((g) => build.nodes.includes(spineId(m, g))).length;
  return (
    <svg class={`mt-pt-svg mt-pt-k${k}`} viewBox="0 0 200 200" role="img"
      aria-label={`${MASTERY_RULES.machine.name}, ${MASTERY_RULES.worldAges[age]?.frame ?? ''}: ${TREE.lanes.filter((l) => runs(l.id)).map((l) => l.title).join(', ') || 'no mastery installed'}`}>
      <circle class="mt-pt-bg" cx="100" cy="104" r="94" />
      <circle class="mt-pt-ring" cx="100" cy="104" r="94" />
      {detail && <circle class="mt-pt-ring2" cx="100" cy="104" r="70" />}
      <path class="mt-pt-ring2" d="M100 6V16M100 192V198M6 104H14M186 104H194" />
      <Chassis k={k} />
      {TREE.lanes.map((l) => {
        const m = MODULES[l.id] ?? { at: [100, 120] as [number, number], body: <circle cx="100" cy="120" r="8" /> };
        const grade = runs(l.id);
        if (!grade) return <g key={l.id} class="mt-pt-socket"><circle cx={m.at[0]} cy={m.at[1]} r="3.4" /><circle class="mt-pt-dot" cx={m.at[0]} cy={m.at[1]} r="0.9" /></g>;
        return (
          <g key={l.id} class={'mt-pt-mod' + (fresh.has(l.core[0].id) ? ' is-fresh' : '') + (grade >= 4 ? ' is-high' : '')}
            style={{ '--c': l.colour, transformOrigin: `${m.at[0]}px ${m.at[1]}px` }} {...R}>
            <g class="mt-pt-halo">{m.body}</g>
            {m.body}
          </g>
        );
      })}
    </svg>
  );
}

/** For checking the schematic while the pictures exist: mastery.html?art=0 */
const schematicOnly = ((): boolean => { try { return /[?&]art=0\b/.test(location.search); } catch { return false; } })();

/** The portrait: the layered pictures when they exist, else the schematic. */
export function Portrait({ build, frame: frameProp, fresh = NONE, detail, base = MACHINE_ART.base }: PortraitProps): JSX.Element {
  const [broken, setBroken] = useState(false);
  if (!MACHINE_ART.available || broken || schematicOnly) return <Schematic build={build} frame={frameProp} fresh={fresh} detail={detail} />;
  const frame = MACHINE_ART.frames[Math.max(0, Math.min(MACHINE_ART.frames.length - 1, frameIndex(frameProp, build.worldAge)))];
  const dir = `${base.replace(/\/+$/, '')}/${frame}`;
  const runs = MACHINE_ART.order.filter((m) => build.nodes.includes(spineId(m, 0)));
  return (
    <div class="mt-pt-layers" role="img" aria-label={`${MASTERY_RULES.machine.name}: ${runs.map((m) => TREE.lane[m]?.title ?? m).join(', ') || 'no mastery installed'}`}>
      <img src={`${dir}/chassis.webp`} alt="" draggable={false} decoding="async" onError={() => setBroken(true)} />
      {runs.map((m) => (
        <img key={frame + m} class={'mt-pt-layer' + (fresh.has(spineId(m, 0)) ? ' is-fresh' : '')} src={`${dir}/${m}.webp`} alt="" draggable={false} decoding="async"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
      ))}
    </div>
  );
}
