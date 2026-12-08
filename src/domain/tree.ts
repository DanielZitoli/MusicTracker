import { sameName } from './names';
import type { NodeId, TreeNode } from './types';

export type Nodes = Record<NodeId, TreeNode>;

/** Sibling nodes are always shown alphabetically. */
export function childrenOf(nodes: Nodes, parentId: NodeId | null): TreeNode[] {
  return Object.values(nodes)
    .filter((node) => node.parentId === parentId)
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Parent first, then grandparent, and so on. */
export function ancestorsOf(nodes: Nodes, id: NodeId): NodeId[] {
  const found: NodeId[] = [];
  let parent = nodes[id]?.parentId;
  // The checks stop a damaged file with a loop in it from hanging the app.
  while (parent && nodes[parent] && parent !== id && !found.includes(parent)) {
    found.push(parent);
    parent = nodes[parent]!.parentId;
  }
  return found;
}

export const descendantsOf = (nodes: Nodes, id: NodeId): NodeId[] =>
  Object.keys(nodes).filter((other) => ancestorsOf(nodes, other).includes(id));

/** Labels from the top level down to the node. */
export function pathOf(nodes: Nodes, id: NodeId): string[] {
  if (!nodes[id]) return [];
  return [id, ...ancestorsOf(nodes, id)].reverse().map((step) => nodes[step]!.label);
}

export const pathLabel = (nodes: Nodes, id: NodeId) => pathOf(nodes, id).join(' › ');

/**
 * "Rock > Indie Rock" -> node ID. A bare name resolves only if exactly one node has it.
 */
export function resolvePath(nodes: Nodes, text: string): NodeId | null {
  const parts = text.split('>').map((part) => part.trim());
  if (parts.length === 1) {
    const matches = Object.values(nodes).filter((node) => sameName(node.label, text));
    return matches.length === 1 ? matches[0]!.id : null;
  }
  let parentId: NodeId | null = null;
  for (const part of parts) {
    const match: TreeNode | undefined = childrenOf(nodes, parentId).find((node) => sameName(node.label, part));
    if (!match) return null;
    parentId = match.id;
  }
  return parentId;
}

/** Songs keep only their most specific nodes: ancestors are implied. */
export function mostSpecific(nodes: Nodes, ids: NodeId[]): NodeId[] {
  const unique = [...new Set(ids)];
  const implied = new Set(unique.flatMap((id) => ancestorsOf(nodes, id)));
  return unique.filter((id) => !implied.has(id));
}

/** The whole tree in display order. */
export function flattenTree(nodes: Nodes, parentId: NodeId | null = null, depth = 0): { node: TreeNode; depth: number }[] {
  return childrenOf(nodes, parentId).flatMap((node) => [
    { node, depth },
    ...flattenTree(nodes, node.id, depth + 1),
  ]);
}
