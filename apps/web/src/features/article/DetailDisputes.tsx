import type { ClaimDispute, ClaimState, Contributor, DetailStatus } from '@sagas/contracts';
import { contributorName } from './contributorName';

/**
 * Where people disagree about a claim.
 *
 * Only the disputed detail is named, so the rest of the claim still reads as
 * undisputed. Marking the whole claim would make somebody's account look
 * discredited because one date is in question. A dispute of the whole claim is
 * shown apart from the details, because it points at none of them.
 *
 * `count` in `competingValues` is how many contributors gave a reading. It
 * never reaches the page, because a number beside a reading works as a vote.
 * Neither reading is marked as the answer.
 *
 * Acceptance criteria: one-detail-disputed-others-not,
 * competing-readings-shown-together.
 */
export function DetailDisputes({
  claim,
  contributors,
  shownDetailIds,
}: {
  claim: ClaimState;
  contributors?: Map<string, Contributor>;
  /** Details whose readings the section already shows, so they aren't repeated here. */
  shownDetailIds?: ReadonlySet<string>;
}) {
  const disputed = claim.detailStatuses.filter((status) => status.disputes.length > 0);
  const onDetails = new Set(
    disputed.flatMap((status) => status.disputes.map((dispute) => dispute.claimId)),
  );
  const onWholeClaim = claim.disputes.filter((dispute) => !onDetails.has(dispute.claimId));
  const toShow = disputed.filter((status) => !shownDetailIds?.has(status.detail.id));
  if (toShow.length === 0 && onWholeClaim.length === 0) return null;

  // The claim carries its own contributor, so that name is known even when the
  // caller passes no list.
  const known = new Map(contributors);
  known.set(claim.contributor.id, claim.contributor);

  return (
    <div className="space-y-3 py-2">
      {toShow.map((status) => (
        <DetailReadings key={status.detail.id} status={status} contributors={known} />
      ))}
      {onWholeClaim.length > 0 && (
        <aside
          aria-label="Objections to this claim"
          className="space-y-2 rounded border border-neutral-300 p-3"
        >
          <h3 className="text-sm font-medium">Somebody sees this differently</h3>
          <Objections disputes={onWholeClaim} contributors={known} />
        </aside>
      )}
    </div>
  );
}

/** Every reading of one disputed detail, side by side, the claim's own first. */
export function DetailReadings({
  status,
  contributors,
}: {
  status: DetailStatus;
  contributors: Map<string, Contributor>;
}) {
  const values = new Set(status.competingValues.map((reading) => reading.value));
  // A dispute can object to a detail without offering other words for it.
  const withoutReading = status.disputes.filter(
    (dispute) => !dispute.to || !values.has(dispute.to.text),
  );

  return (
    <aside
      aria-label={`Different readings of “${status.detail.excerpt.text}”`}
      className="space-y-2 rounded border border-neutral-300 p-3"
    >
      <h3 className="text-sm font-medium">
        Different readings of “{status.detail.excerpt.text}”
      </h3>
      <ul className="grid gap-3 sm:grid-cols-2">
        {status.competingValues.map((reading) => (
          <li key={reading.value} className="space-y-1 rounded border border-neutral-200 bg-neutral-50 p-3">
            <p className="font-medium">{reading.value}</p>
            <p className="text-xs text-neutral-600">
              Given by{' '}
              {reading.contributorIds
                .map((id) => contributorName(contributors.get(id), id))
                .join(', ')}
            </p>
            {/* Contract 2.6.0: a dispute names the words that replace this detail in `to`. */}
            {status.disputes
              .filter((dispute) => dispute.to?.text === reading.value)
              .map((dispute) => (
                <p key={dispute.claimId} className="text-sm">
                  {dispute.reasoning}
                </p>
              ))}
          </li>
        ))}
      </ul>
      {withoutReading.length > 0 && (
        <Objections disputes={withoutReading} contributors={contributors} />
      )}
    </aside>
  );
}

/** Disputes that give a reason without another reading to set beside the claim's. */
function Objections({
  disputes,
  contributors,
}: {
  disputes: ClaimDispute[];
  contributors: Map<string, Contributor>;
}) {
  return (
    <ul className="space-y-2">
      {disputes.map((dispute) => (
        <li key={dispute.claimId} className="space-y-1 border-l-2 border-neutral-300 pl-3">
          <p className="text-sm">{dispute.reasoning}</p>
          <p className="text-xs text-neutral-600">
            Given by {contributorName(contributors.get(dispute.contributorId), dispute.contributorId)}
          </p>
        </li>
      ))}
    </ul>
  );
}
