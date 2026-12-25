import type { CoreNetwork } from "../types";

export function indexNetwork(nodes: CoreNetwork[]) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const childrenByParent = new Map<string, CoreNetwork[]>();
  const sources: CoreNetwork[] = [];
  const detached: CoreNetwork[] = [];

  for (const node of nodes) {
    if (node.parentId === null) {
      sources.push(node);
    } else if (!nodesById.has(node.parentId)) {
      detached.push(node);
    } else {
      const children = childrenByParent.get(node.parentId);
      if (children) children.push(node);
      else childrenByParent.set(node.parentId, [node]);
    }
  }

  return { nodesById, childrenByParent, sources: [...sources, ...detached] };
}

export function getNetworkPath(
  { nodesById, sources }: ReturnType<typeof indexNetwork>,
  selection: string[],
): CoreNetwork[] {
  const selected = selection.reduce<CoreNetwork | undefined>(
    (current, id) => nodesById.get(id) ?? current,
    undefined,
  );
  const defaultSource = sources.length === 1 && sources[0].parentId === null
    ? sources[0]
    : undefined;

  const visited = new Set<string>();
  const path: CoreNetwork[] = [];
  let node = selected ?? defaultSource;
  while (node && !visited.has(node.id)) {
    visited.add(node.id);
    path.push(node);
    node = node.parentId === null ? undefined : nodesById.get(node.parentId);
  }
  return path.reverse();
}

export function getNetworkBranchIds(
  { childrenByParent }: ReturnType<typeof indexNetwork>,
  nodeId: string,
): Set<string> {
  const branchIds = new Set<string>();
  const pending = [nodeId];
  while (pending.length > 0) {
    const id = pending.pop()!;
    if (branchIds.has(id)) continue;
    branchIds.add(id);
    for (const child of childrenByParent.get(id) ?? []) {
      pending.push(child.id);
    }
  }
  return branchIds;
}

export function usesDarkNetworkLogoTile(bankName?: string): boolean {
  const name = bankName?.toLowerCase().replace(/[\s-]/g, "");
  return name === "maya" || name === "mayabank" || name === "gotyme" || name === "gotymebank";
}
