// Weekly health check of the LIVE portfolio (run by .github/workflows/site-check.yml).
// Opens the site in a real browser and checks, like a visitor would:
//   1. the home page loads with its project cards and no script errors
//   2. every portfolio page linked from the home page loads without script errors or missing files
//   3. every external project and link opens (no 404s / dead sites)
//   4. the LyteRoute demo does not freeze (tiny station interval + zooming)
// Any problem fails the run, and GitHub emails you. Run by hand: node .github/site-check/check.mjs
import { chromium } from 'playwright';

const BASE = process.env.SITE || 'https://mapsandmathacademy.com/';
const OWN = /(^|\.)mapsandmathacademy\.com$|(^|\.)lytegis\.com$|\.github\.io$/i;      // sites you control
const BOT_BLOCKERS = /linkedin\.com|khanacademy\.org/i;                               // refuse automated visits; not checked
const problems = [], passed = [];
const fail = (what, why) => { problems.push(`${what}: ${why}`); console.log(`FAIL  ${what}: ${why}`); };
const ok = (what, note = '') => { passed.push(what); console.log(`ok    ${what}${note ? '  (' + note + ')' : ''}`); };

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const context = await browser.newContext({ viewport: { width: 1366, height: 850 } });

// Opens a URL and reports the HTTP status, script errors and missing same-site files.
async function visit(url, { waitMs = 2500, ownErrors = true } = {}) {
  const page = await context.newPage();
  const errors = [], missing = [];
  const host = new URL(url).hostname;
  page.on('pageerror', e => errors.push(e.message.split('\n')[0].slice(0, 160)));
  page.on('response', r => {
    try { if (r.status() >= 400 && new URL(r.url()).hostname === host && r.request().method() === 'GET') missing.push(`${r.status()} ${new URL(r.url()).pathname}`); } catch (e) {}
  });
  let status = 0;
  try {
    const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    status = res ? res.status() : 0;
    await page.waitForTimeout(waitMs);
  } catch (e) { errors.push('could not load: ' + e.message.split('\n')[0].slice(0, 120)); }
  const text = status && status < 400 ? await page.evaluate(() => document.body ? document.body.innerText.length : 0).catch(() => 0) : 0;
  return { page, status, errors: ownErrors ? errors : [], missing, text };
}

// 1. Home page
const home = await visit(BASE);
const cards = await home.page.locator('#projectGrid .project').count().catch(() => 0);
const links = await home.page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.href));
if (home.status >= 400 || !home.status) fail('Home page', 'HTTP ' + home.status);
else if (cards < 20) fail('Home page', `only ${cards} project cards found`);
else if (home.errors.length) fail('Home page', 'script error: ' + home.errors[0]);
else ok('Home page', `${cards} project cards`);
if (home.missing.length) fail('Home page', 'missing files: ' + home.missing.slice(0, 5).join(', '));
await home.page.close();

const baseHost = new URL(BASE).hostname;
const unique = [...new Set(links.map(h => h.split('#')[0]))].filter(h => /^https?:/.test(h));
const internalPages = unique.filter(h => new URL(h).hostname === baseHost && /\.html$/i.test(new URL(h).pathname));
const others = unique.filter(h => !internalPages.includes(h) && h !== BASE && !/\.pdf$/i.test(h));
const pdfs = unique.filter(h => /\.pdf$/i.test(h));

// 2. Portfolio pages
for (const url of internalPages) {
  const name = new URL(url).pathname.replace(/^\//, '');
  const r = await visit(url);
  if (!r.status || r.status >= 400) fail(name, 'HTTP ' + r.status);
  else if (r.errors.length) fail(name, 'script error: ' + r.errors[0]);
  else if (r.missing.length) fail(name, 'missing files: ' + r.missing.slice(0, 5).join(', '));
  else ok(name);
  await r.page.close();
}

// Resume PDF(s)
for (const url of pdfs) {
  const res = await context.request.get(url).catch(() => null);
  if (!res || res.status() >= 400) fail(decodeURIComponent(new URL(url).pathname), 'HTTP ' + (res ? res.status() : 'no answer'));
  else ok(decodeURIComponent(new URL(url).pathname).replace(/^\//, ''));
}

// 3. External projects and links
for (const url of others) {
  const host = new URL(url).hostname;
  if (BOT_BLOCKERS.test(host)) { console.log(`skip  ${url}  (blocks automated visits)`); continue; }
  const own = OWN.test(host);
  const r = await visit(url, { waitMs: own ? 3000 : 1000, ownErrors: own });
  if (!r.status || r.status >= 400) fail(url, 'HTTP ' + r.status + (r.errors[0] ? ' ' + r.errors[0] : ''));
  else if (own && r.text < 20) fail(url, 'page opened but shows no content');
  else if (own && r.errors.length) fail(url, 'script error: ' + r.errors[0]);
  else ok(url);
  await r.page.close();
}

// 4. LyteRoute demo: the station box must not freeze the map
{
  const name = 'LyteRoute demo (station box + zoom)';
  const page = await context.newPage();
  try {
    await page.goto('https://lyteroute.lytegis.com/?demo', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#stationInterval', { timeout: 30000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => { window.__lt = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt += e.duration; }).observe({ type: 'longtask' }); });
    const box = page.locator('#stationInterval');
    await box.scrollIntoViewIfNeeded();
    await box.click({ clickCount: 3 });
    await page.keyboard.type('1');
    await page.waitForTimeout(1200);
    for (const b of ['.leaflet-control-zoom-in', '.leaflet-control-zoom-out']) { await page.locator(b).first().click({ timeout: 30000 }); await page.waitForTimeout(500); }
    const markers = await page.evaluate(() => document.querySelectorAll('.station-marker-icon').length);
    const blocked = Math.round(await page.evaluate(() => window.__lt));
    if (markers > 500 || blocked > 2500) fail(name, `${markers} station markers, page blocked ${blocked} ms`);
    else ok(name, `${markers} markers, blocked ${blocked} ms`);
  } catch (e) { fail(name, e.message.split('\n')[0].slice(0, 140)); }
  await page.close();
}

await browser.close();

const summary = [`## Site check: ${problems.length ? '❌ ' + problems.length + ' problem(s)' : '✅ all good'}`, '',
  `${passed.length} checks passed.`, '', ...problems.map(p => '- ' + p)].join('\n');
console.log('\n' + summary);
if (process.env.GITHUB_STEP_SUMMARY) { const fs = await import('fs'); fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n'); }
process.exit(problems.length ? 1 : 0);
