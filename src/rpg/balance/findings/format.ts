// Findings as plain text for a person (FINDINGS): grouped by severity, each with what was seen, the baseline, the
// figures with their provenance, the confidence, and the commands that reproduce it. Browser-safe.
import { SEVERITIES, type Finding, type FindingFigure, type FindingsReport } from './types';

/** Reproduction lines printed per finding (all of them are in the JSON). */
const REPRO_SHOWN = 3;

const num = (v: number | string | null): string => {
  if (v === null) return 'no value';
  if (typeof v === 'string') return v;
  const a = Math.abs(v);
  return Number.isInteger(v) ? String(v) : a >= 100 ? v.toFixed(0) : a >= 1 ? v.toFixed(2) : v.toPrecision(3);
};

function figure(f: FindingFigure): string {
  const iv = typeof f.low === 'number' && typeof f.high === 'number' ? ` [${num(f.low)} to ${num(f.high)}]` : '';
  const n = f.n !== undefined ? `, ${f.n} runs` : '';
  const unit = f.unit === '%' ? '%' : f.unit ? ` ${f.unit}` : '';
  return `${f.label} ${num(f.value)}${unit}${iv} (${f.provenance}${n})`;
}

export function formatFinding(f: Finding, status?: string): string {
  const lines = [
    `${f.id}${status ? ` [${status}]` : ''} ${f.title}`,
    `  rule ${f.rule} (section ${f.section})`,
    `  seen: ${f.seen}`,
    `  baseline: ${f.baseline}`,
    `  figures: ${f.figures.map(figure).join('; ')}`,
    `  severity ${f.severity}: ${f.severityReason}`,
    `  confidence: ${f.confidence.text}`,
    `  config ${f.config.id}${f.config.version !== null ? ` version ${f.config.version}` : ''}${f.config.hash ? ` (${f.config.hash})` : ''}${f.seeds.length ? `, seeds ${seedText(f.seeds)}` : ''}`,
    ...(f.members ? [`  members: ${f.members.length} (each with its own id in the JSON)`] : []),
    ...f.repro.slice(0, REPRO_SHOWN).map((c) => `  repro: ${c}`),
    ...(f.repro.length > REPRO_SHOWN ? [`  repro: ${f.repro.length - REPRO_SHOWN} more in the JSON (every seed and arm)`] : []),
  ];
  return lines.join('\n');
}

function seedText(s: readonly number[]): string {
  const sorted = [...s].sort((a, b) => a - b);
  const contiguous = sorted.length > 2 && sorted.every((x, i) => i === 0 || x === sorted[i - 1] + 1);
  return contiguous ? `${sorted[0]}..${sorted[sorted.length - 1]}` : sorted.join(',');
}

/** The whole report: a summary line, the findings by severity, the rules that ran and those that could not. */
export function formatReport(r: FindingsReport): string {
  const out: string[] = [];
  const total = r.findings.length;
  out.push(`${total} finding${total === 1 ? '' : 's'} (${SEVERITIES.map((s) => `${r.counts[s]} ${s}`).join(', ')}) from ${r.inputs.length} input${r.inputs.length === 1 ? '' : 's'}, report ${r.hash}`);
  if (r.comparison) {
    const c = r.comparison.counts;
    out.push(`against ${r.comparison.against.file ?? r.comparison.against.hash}: ${c.new} new, ${c['still-there']} still there, ${c.gone} gone`);
  }
  out.push('Findings are for review: none is a failure, none proposes a number.');
  for (const s of SEVERITIES) {
    const list = r.findings.filter((f) => f.severity === s);
    if (!list.length) continue;
    out.push('', `== ${s} (${list.length}) ==`);
    for (const f of list) out.push(formatFinding(f, r.comparison?.status[f.id]), '');
  }
  if (r.comparison?.gone.length) {
    out.push('', `== gone since the earlier report (${r.comparison.gone.length}) ==`);
    for (const f of r.comparison.gone) out.push(`${f.id} ${f.title} (${f.rule}, was ${f.severity})`);
  }
  if (r.leftOut?.length) out.push('', `left out (${r.leftOut.length}): ${r.leftOut.map((x) => `${x.kind}/${x.id}`).join(', ')} (a full result of the same kind is there; --all reads them)`);
  out.push('', '== rules ==');
  for (const x of r.rulesRan) out.push(`ran ${x.rule}: ${x.checked} checked, ${x.fired} fired${x.luck ? `; ${x.luck.text}` : ''}${x.note ? ` (${x.note})` : ''}`);
  for (const x of r.rulesSkipped) out.push(`could not run ${x.rule}: ${x.reason}`);
  return out.join('\n');
}
