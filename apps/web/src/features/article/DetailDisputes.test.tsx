import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ClaimState, GraphState } from '@sagas/contracts';
import { loadSiteState } from '@sagas/fixtures/acceptance';
import { ArticleView } from './ArticleView';
import { ClaimView } from './ClaimView';
import { DetailDisputes } from './DetailDisputes';

const SITES = [
  'corner-shop',
  'freight-depot',
  'gaskells-lunch-counter',
  'hays-1114',
  'hays-1116',
  'hoefer-bench',
] as const;
const MOMENTS = ['t0', 't1', 't2', 't3'] as const;

function claimAt(state: GraphState, id: string): ClaimState {
  const found = state.claims.find((claim) => claim.claim.id === id);
  if (!found) throw new Error(`no claim ${id} in the fixture`);
  return found;
}

function contributorsOf(state: GraphState) {
  return new Map(state.contributors.map((contributor) => [contributor.id, contributor]));
}

/** What a reader sees: tags removed, the escaped characters back. */
function readable(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ');
}

const shopState = loadSiteState('corner-shop', 't2');
const shop = claimAt(shopState, 'cl-cs-shop');
const people = contributorsOf(shopState);

describe('DetailDisputes', () => {
  it('shows both readings of the year, each with who gave it, and the reasoning', () => {
    const text = readable(renderToStaticMarkup(<DetailDisputes claim={shop} contributors={people} />));

    expect(text).toContain('Different readings of “around 1950”');
    expect(text).toContain('around 1950 Given by Ray Okafor (invented)');
    expect(text).toContain('1956 or later Given by Owen Pike (invented)');
    expect(text).toContain("It can't be 1950. The awning in the photo went up in 1956.");
  });

  it('contests the year and nothing else in the claim', () => {
    const html = renderToStaticMarkup(<DetailDisputes claim={shop} contributors={people} />);

    expect(html.match(/<aside/g)).toHaveLength(1);
    expect(html).not.toContain('Mr. Ferris');
    expect(renderToStaticMarkup(<ClaimView claim={shop} contributors={people} />)).toContain(
      shop.claim.text.replaceAll("'", '&#x27;'),
    );
  });

  it('shows no count of how many people gave a reading', () => {
    const crowded: ClaimState = {
      ...shop,
      detailStatuses: shop.detailStatuses.map((status) => ({
        ...status,
        competingValues: status.competingValues.map((reading) => ({ ...reading, count: 4173 })),
      })),
    };

    expect(renderToStaticMarkup(<DetailDisputes claim={crowded} contributors={people} />)).not.toContain('4173');
  });

  it('keeps the reasoning of a dispute that offers no other reading', () => {
    const objecting: ClaimState = {
      ...shop,
      detailStatuses: shop.detailStatuses.map((status) => ({
        ...status,
        competingValues: status.competingValues.slice(0, 1),
        disputes: status.disputes.map((dispute) => ({ ...dispute, to: undefined })),
      })),
    };
    const text = readable(renderToStaticMarkup(<DetailDisputes claim={objecting} contributors={people} />));

    expect(text).toContain("It can't be 1950.");
    expect(text).toContain('Given by Owen Pike (invented)');
  });

  it('shows a dispute of the whole claim apart from its details', () => {
    const whole: ClaimState = {
      ...shop,
      disputes: [
        {
          claimId: 'cl-test-whole',
          contributorId: 'c-owen',
          reasoning: 'This is a different shop.',
          createdAt: '2026-04-07T00:00:00Z',
        },
      ],
      detailStatuses: shop.detailStatuses.map((status) => ({ ...status, disputes: [] })),
    };
    const html = renderToStaticMarkup(<DetailDisputes claim={whole} contributors={people} />);

    expect(html).toContain('This is a different shop.');
    expect(html).toContain('Owen Pike (invented)');
    expect(html).not.toContain('Different readings');
  });

  it('does not repeat readings the section already shows', () => {
    const shown = new Set(['cl-cs-shop#50-61']);
    expect(
      renderToStaticMarkup(<DetailDisputes claim={shop} contributors={people} shownDetailIds={shown} />),
    ).toBe('');
  });

  it('renders nothing for a claim nobody disputes', () => {
    const sign = claimAt(loadSiteState('corner-shop', 't3'), 'cl-cs-sign');
    expect(renderToStaticMarkup(<DetailDisputes claim={sign} />)).toBe('');
  });

  it('leaves no placeholder on any claim or page, at any moment', () => {
    for (const site of SITES) {
      for (const moment of MOMENTS) {
        const state = loadSiteState(site, moment);
        const contributors = contributorsOf(state);
        // A claim behind a phrase isn't in the page until somebody opens it, so
        // every claim is rendered on its own as well.
        const html = [
          renderToStaticMarkup(<ArticleView state={state} />),
          ...state.claims.map((claim) =>
            renderToStaticMarkup(<ClaimView claim={claim} contributors={contributors} />),
          ),
        ].join('');

        expect(html, `${site} at ${moment}`).not.toContain('TODO');
      }
    }
  });
});
