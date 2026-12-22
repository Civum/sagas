/**
 * Says that the contributing screens are a preview. While `SAGAS_CAPTURE_API`
 * is the mock, whatever somebody hands over is lost when the mock restarts, but
 * their screens still say "Record saved". So this stays in view while the
 * page scrolls.
 */
export function PreviewNotice() {
  return (
    <p className="sticky top-0 z-20 border-b border-amber-300 bg-amber-50 px-6 py-2 text-center text-sm text-amber-900">
      This is a preview. The places here are invented, and nothing you add is saved yet.
    </p>
  );
}
