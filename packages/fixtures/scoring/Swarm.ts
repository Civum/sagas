export interface SwarmItem {
    id: string;
    createdAt: string;
    text: string;
  }
  
  export interface SwarmOptions {
    windowMs: number;
    minSimilarity: number;
    decay: number;
  }
  
  export const DEFAULT_SWARM: SwarmOptions = {
    windowMs: 10 * 60_000,
    minSimilarity: 0.8,
    decay: 0.1,
  };
  
  type Similarity = (a: string, b: string) => number;

const WINDOW_MS = 10 * 60_000; // guess: 10 minutes
const MIN_SIMILARITY = 0.8;
const DECAY = 0.1;             // guess: each later member counts a tenth of the one before


/** How much each claim counts. The first in a swarm counts 1, the next 0.1, then 0.01... */
export function clusterSwarms(
    items: readonly SwarmItem[],
    similarity: Similarity,
    options: SwarmOptions = DEFAULT_SWARM,
  ): string[][] {
  const sorted = [...items].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
  const parent = sorted.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  // Put each claim in the first swarm that has a close, similar member. Otherwise start a new one.
  for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const gap =
            Date.parse(sorted[j]!.createdAt) - Date.parse(sorted[i]!.createdAt);
          if (gap > options.windowMs) break; // sorted, so nothing later is closer
          if (similarity(sorted[i]!.text, sorted[j]!.text) >= options.minSimilarity)
            parent[find(j)] = find(i);
        }
  }
  const groups = new Map<number, string[]>();
    sorted.forEach((item, i) => {
      const root = find(i);
      groups.set(root, [...(groups.get(root) ?? []), item.id]);
    });
    return [...groups.values()];
  }
  
  export function swarmWeights(
    items: readonly SwarmItem[],
    similarity: Similarity,
    options: SwarmOptions = DEFAULT_SWARM,
  ): Map<string, number> {
  const weights = new Map<string, number>();
  for (const group of clusterSwarms(items, similarity, options)) {
        group.forEach((id, k) => weights.set(id, options.decay ** k));
  }
  return weights;
}

/** Total agreement after damping: close to the number of swarms, not claims. */
export const dampedCount = (
  items: readonly SwarmItem[],
  similarity: Similarity,
  options: SwarmOptions = DEFAULT_SWARM,
): number =>
  [...swarmWeights(items, similarity, options).values()].reduce(
        (sum, w) => sum + w,
        0,
      );