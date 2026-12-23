import fs from 'node:fs';

// Remotion 4.0.551 asks its public ensureBrowser callback for a custom
// version before looking in the default cache. Check that cache first,
// keeping the callback a hard stop before any network request.
export async function localBrowser(browserExecutable = process.env.HEIGE_BROWSER_PATH) {
  if (browserExecutable) {
    if (!fs.statSync(browserExecutable, {throwIfNoEntry: false})?.isFile()) {
      throw new Error('Configured browser path is not a file: ' + browserExecutable);
    }
    return {path: browserExecutable};
  }
  const {RenderInternals} = await import('@remotion/renderer');
  if (typeof RenderInternals?.internalEnsureBrowser !== 'function') {
    throw new Error('Cannot check this renderer cache offline. Set HEIGE_BROWSER_PATH.');
  }
  const browser = await RenderInternals.internalEnsureBrowser({
    browserExecutable: null,
    chromeMode: 'headless-shell',
    indent: false,
    logLevel: 'error',
    preferRequestedVersion: false,
    onBrowserDownload() {
      const error = new Error('Headless browser is missing. Explicitly run npx remotion browser ensure, or set HEIGE_BROWSER_PATH. Build never downloads implicitly.');
      error.code = 'HEIGE_NO_CACHED_BROWSER';
      throw error;
    },
  });
  if (!browser.path) throw new Error('No usable local browser');
  return browser;
}
