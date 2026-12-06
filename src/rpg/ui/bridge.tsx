// The tree agent's components (src/rpg/ui/tree/index.ts) when they exist, else small stand-ins behind the same
// props. The glob below finds the real module at build time, so the page switches by itself when it lands.
import type { JSX } from 'preact';
import type { GlyphId, NodeId, TowerBuild, TreeId } from '../contract';
import { StandInGlyph, StandInNodeSheet, StandInTreeView } from './standins';

export interface TreeViewProps { build: TowerBuild; tree: TreeId; selected?: NodeId | null; onInspect: (id: NodeId) => void }
export interface NodeSheetProps { build: TowerBuild; nodeId: NodeId; onBuy: (id: NodeId) => void; onClose: () => void }
export interface GlyphProps { id: GlyphId; size?: number }

interface TreeModule {
  TreeView: (p: TreeViewProps) => JSX.Element | null;
  NodeSheet: (p: NodeSheetProps) => JSX.Element | null;
  Glyph: (p: GlyphProps) => JSX.Element | null;
}

const found = import.meta.glob('./tree/index.{ts,tsx}', { eager: true }) as Record<string, Partial<TreeModule>>;
const real: Partial<TreeModule> = Object.values(found)[0] ?? {};

export const TreeView = real.TreeView ?? StandInTreeView;
export const NodeSheet = real.NodeSheet ?? StandInNodeSheet;
export const Glyph = real.Glyph ?? StandInGlyph;
/** For the report and automated checks: which parts are still stand-ins. */
export const STAND_INS = { TreeView: !real.TreeView, NodeSheet: !real.NodeSheet, Glyph: !real.Glyph };
