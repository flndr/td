// The messages between the Balance Lab page and its worker (owner: LAB). Plain JSON both ways.
import type { BenchmarkResult } from '../../bench/types';
import type { BalanceConfig } from '../../config/types';
import type { TelemetryDetail } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { LabRun } from './run';

export type ToWorker =
  | { id: number; type: 'runs'; scenario: BalanceScenario; seeds: number[]; configs: (BalanceConfig | null)[]; detail: TelemetryDetail; engine: string }
  | { id: number; type: 'bench'; bench: string; config: BalanceConfig | null; engine: string };

export type FromWorker =
  | { id: number; type: 'progress'; done: number; total: number; label: string }
  | { id: number; type: 'run'; index: number; run: LabRun }
  | { id: number; type: 'bench'; result: BenchmarkResult }
  | { id: number; type: 'done'; ms: number }
  | { id: number; type: 'error'; message: string };
