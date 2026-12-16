import type { Contributor } from '@sagas/contracts';

/** A contributor's name as a reader sees it, marked when the person is invented. */
export function contributorName(contributor: Contributor | undefined, contributorId: string): string {
  if (!contributor) return `contributor ${contributorId}`;

  const name = contributor.displayName;
  return contributor.fictional && !name.endsWith('(invented)') ? `${name} (invented)` : name;
}
