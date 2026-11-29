// Beitragsbilder auf dem Server zeichnen: Cloudflare-Browser öffnet /social-render.html (gleicher Zeichen-Code wie im Admin),
// die Seite lädt die Bilder über /api/social/render/… hoch und meldet sich mit window.__socialDone.
export interface RenderResult { ok: boolean; count?: number; error?: string }

export async function renderInBrowser(binding: Fetcher, url: string): Promise<RenderResult> {
  const puppeteer = (await import("@cloudflare/puppeteer")).default;
  const browser = await puppeteer.launch(binding as never);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 900 });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForFunction("window.__socialDone", { timeout: 90_000 });
    return (await page.evaluate("window.__socialDone")) as RenderResult;
  } finally {
    await browser.close().catch(() => {});
  }
}
