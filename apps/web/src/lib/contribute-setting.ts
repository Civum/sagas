/**
 * Whether `/contribute`, the content layer's screens (P9), answers at all, and
 * whether the footer links to it.
 *
 * `SAGAS_CONTRIBUTE=on` turns them on and `off` turns them off. Unset, they are
 * on in development and tests and off in a production build, so a deployment
 * that forgets the setting doesn't serve them. The preview and the public site
 * both set it to `on`, in their Wrangler files. While `SAGAS_CAPTURE_API` is the
 * mock, the page says that nothing is saved.
 *
 * It is separate from `SAGAS_DEV_SANDBOX`, which stays off on the public site,
 * so opening `/contribute` there never opens `/dev`.
 *
 * `/contribute` reads `process.env.SAGAS_CONTRIBUTE` when the request arrives.
 * The footer is also part of pages built ahead of time, where it reads the
 * setting during the build, so the deploy workflow gives the build the same
 * value as the Wrangler file (`.github/workflows/deploy-app.yml`).
 */
export function contributeEnabled(): boolean {
  const setting = process.env.SAGAS_CONTRIBUTE;
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return process.env.NODE_ENV !== 'production';
}
