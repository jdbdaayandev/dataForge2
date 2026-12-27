export type LayoutDirection = 'RIGHT' | 'DOWN';
export type LayoutNode = { id: string; width: number; height: number };
export type LayoutEdge = { id: string; source: string; target: string };
export function buildLayoutGraph(nodes: LayoutNode[], edges: LayoutEdge[], direction: LayoutDirection) {
  const ids = new Set(nodes.map(n => n.id));
  return {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.spacing.nodeNode': '60',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
      'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    },
    children: nodes.map(n => ({ ...n })),
    // Place referenced (parent) tables before dependent (child) tables.
    edges: edges.filter(e => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
      .map(e => ({ id: e.id, sources: [e.target], targets: [e.source] })),
  };
}
export async function arrangeModel(nodes: LayoutNode[], edges: LayoutEdge[], direction: LayoutDirection) {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const elk = new ELK();
  const result = await elk.layout(buildLayoutGraph(nodes, edges, direction));
  const positions = new Map<string, { x: number; y: number }>();
  for (const n of result.children ?? []) {
    if (typeof n.x !== 'number' || typeof n.y !== 'number' || !Number.isFinite(n.x) || !Number.isFinite(n.y)) {
      throw new Error('Layout returned an invalid position.');
    }
    positions.set(n.id, { x: n.x, y: n.y });
  }
  if (positions.size !== nodes.length || nodes.some(n => !positions.has(n.id))) throw new Error('Layout returned incomplete positions.');
  return positions;
}
