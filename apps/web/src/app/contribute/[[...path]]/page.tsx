import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { ContributeScreens } from '@/features/contribute/ContributeScreens';
import { PreviewNotice } from '@/features/contribute/PreviewNotice';
import { contributeEnabled } from '@/lib/contribute-setting';
import { captureApi, MOCK_CAPTURE_API } from '@/lib/layer-addresses';

export const metadata = { title: 'Contribute · Sagas' };

/**
 * `/contribute` and everything under it: the content layer's screens for
 * handing something over (P9). Their router takes the rest of the path.
 *
 * This part is a server component, not `'use client'` as P9 sketches it,
 * because `SAGAS_CAPTURE_API` is read on the server and handed to browser
 * code as a prop (`src/lib/layer-apis.ts`). It comes from
 * `layer-addresses.ts`, so this page doesn't load the mocks. It's read when the
 * request arrives, so the setting belongs to the deployment, not the build.
 *
 * It answers 404 unless `SAGAS_CONTRIBUTE` is on (`src/lib/contribute-setting.ts`).
 * While the screens' API is the mock, which keeps nothing, every screen starts
 * with a notice that says so.
 */
export default async function ContributePage() {
  // Waiting for the request first keeps the setting the deployment's, as on
  // `/dev`. Checked before it, the build would read it and save a 404.
  await connection();
  if (!contributeEnabled()) notFound();
  const api = captureApi();
  return (
    <>
      {api === MOCK_CAPTURE_API ? <PreviewNotice /> : null}
      <ContributeScreens api={api} />
    </>
  );
}
