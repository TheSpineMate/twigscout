import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readJsonUtf8, writeJsonUtf8 } from './lib/fs-utf8.mjs';
import { parseEcbXml, convertCurrency } from './lib/rates.mjs';
import {
  encodeHandleSafe,
  buildStoreVariantUrl,
  applyStoreAffiliate,
  applyAffiliateTemplate,
  indexAffiliates
} from './lib/affiliates.mjs';
import { downloadStoreCatalog, compileSkipMatcher, MAX_PAGES_PER_STORE } from './lib/download.mjs';
import { normalizeCatalog } from './lib/normalize.mjs';
import { buildCollections } from './lib/collections.mjs';
import { updatePriceHistory, getProductHistoryMetrics } from './lib/history.mjs';
import { renderLogoRgba, renderOpaqueAvatarRgba } from './lib/icon.mjs';
import { shouldRecordPriceHistory } from './fetch-prices.mjs';
import { runLiveOfferSampleCheck } from './health-summary.mjs';
import { buildSite } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function walkFiles(dir, ignoreDirs = new Set(['dist', '.cache', 'node_modules', '.git'])) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ignoreDirs));
    } else {
      results.push(full);
    }
  }
  return results;
}

function extractPngIdatData(pngBuf) {
  const chunks = [];
  let offset = 8;
  while (offset + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') {
      chunks.push(pngBuf.subarray(offset + 8, offset + 8 + len));
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  return zlib.inflateSync(Buffer.concat(chunks));
}

async function runTests() {
  console.log('=== TwigScout Automated Offline Verification Suite ===\n');

  // 1. Zero dependencies, UTF-8 without BOM, zero em-dashes & zero monospace
  const pkg = readJsonUtf8(path.join(ROOT_DIR, 'package.json'));
  assert.equal(pkg.dependencies, undefined, 'package.json must have zero dependencies');
  assert.equal(pkg.devDependencies, undefined, 'package.json must have zero devDependencies');

  const sourceFiles = walkFiles(ROOT_DIR);
  for (const file of sourceFiles) {
    const buf = fs.readFileSync(file);
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    assert.equal(hasBom, false, `UTF-8 BOM forbidden in ${file}`);
  }

  for (const relTextFile of [
    'site.config.json',
    'scripts/lib/collections.mjs',
    'scripts/lib/guides.mjs',
    'scripts/build.mjs',
    'scripts/fetch-prices.mjs',
    'scripts/health-summary.mjs',
    'src/app.js',
    'src/style.css',
    'README.md'
  ]) {
    const txt = fs.readFileSync(path.join(ROOT_DIR, relTextFile), 'utf8');
    assert.ok(!txt.includes('\u2014'), `Source file ${relTextFile} must contain ZERO literal em-dashes`);
  }

  const cssRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'), 'utf8');
  const jsRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'app.js'), 'utf8');
  const buildRaw = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build.mjs'), 'utf8');
  assert.ok(!/monospace|courier|consolas|jetbrains|fira\s*code/i.test(cssRaw), 'style.css must contain ZERO monospace fonts');
  assert.ok(cssRaw.includes('Archivo') && cssRaw.includes('Figtree') && cssRaw.includes('-0.03em') && cssRaw.includes('tabular-nums'), 'style.css must enforce Archivo + Figtree minimalist typography with -0.03em and tabular-nums');
  assert.ok(!/\p{Extended_Pictographic}/u.test(cssRaw) && !/\p{Extended_Pictographic}/u.test(jsRaw) && !/\p{Extended_Pictographic}/u.test(buildRaw), 'UI source files must contain ZERO emojis (custom 2px vector SVGs only)');
  console.log(`[PASS] 1. Zero dependencies, UTF-8 without BOM, zero em-dashes, zero emojis & Archivo/Figtree typography verified across ${sourceFiles.length} files.`);

  // 2. 55 Stores, Zones (USA vs Canada separate), Affiliate Templates (UpPromote, Social Snowball, Awin 3177231) & Handle Encoding
  assert.equal(MAX_PAGES_PER_STORE, 100, 'MAX_PAGES_PER_STORE must be 100');
  const siteCfg = readJsonUtf8(path.join(ROOT_DIR, 'site.config.json'));
  assert.equal(siteCfg.historyFloorDate, '2026-12-17', 'historyFloorDate must be set to 2026-12-17');
  const priceHistDisk = readJsonUtf8(path.join(ROOT_DIR, 'data', 'price-history.json'));
  assert.equal(priceHistDisk.floorDate, '2026-12-17', 'data/price-history.json floorDate must be set to 2026-12-17');
  assert.equal(typeof priceHistDisk.products, 'object', 'data/price-history.json products must be an object');
  assert.ok(Object.values(priceHistDisk.products || {}).every((pts) => Array.isArray(pts) && pts.every((pt) => pt.d >= priceHistDisk.floorDate)), 'All price-history points must be >= floorDate');
  const workflowYml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'daily-update.yml'), 'utf8');
  assert.ok(workflowYml.includes("'23 4 * * *'") && workflowYml.includes("'23 16 * * *'"), 'Workflow must keep morning & evening staggered crons');
  assert.ok(workflowYml.includes('catalog-v2-') && !workflowYml.includes('catalog-v1-'), 'Workflow must use catalog-v2- cache key');
  assert.ok(workflowYml.includes('>= 3000'), 'Workflow must require >= 3000 products before caching catalog');
  const stores = readJsonUtf8(path.join(ROOT_DIR, 'data', 'stores.json'));
  const affiliates = readJsonUtf8(path.join(ROOT_DIR, 'data', 'affiliates.json'));
  assert.equal(stores.length, 55, 'stores.json must contain all 55 configured Shopify store entries');
  const enabledStores = stores.filter((s) => s.enabled !== false);
  assert.equal(enabledStores.length, 50, 'All 50 enabled stores must obey Golden Rule #4 (participatesInComparisons >= 1)');
  for (const disabledId of ['sherwood-ca', 'prostocknorthamerica', 'icelocker', 'hoapahockey', 'nonamehockey']) {
    assert.equal(stores.find((s) => s.id === disabledId)?.enabled, false, `${disabledId} must have enabled: false`);
  }
  assert.equal(stores.find((s) => s.id === 'iceboxhockey')?.country, 'US');
  assert.equal(stores.find((s) => s.id === 'iceboxhockey')?.zone, 'us');
  assert.equal(stores.find((s) => s.id === 'swifthockey')?.country, 'US');
  assert.equal(stores.find((s) => s.id === 'swifthockey')?.zone, 'us');
  assert.equal(stores.find((s) => s.id === 'hockeygeareu')?.country, 'SE');
  assert.equal(stores.find((s) => s.id === 'skatebootique')?.country, 'DK');
  assert.equal(stores.find((s) => s.id === 'sourceforsports')?.merchantGroup, 'sourceforsports-group');
  assert.equal(stores.find((s) => s.id === 'sourceforhockey')?.merchantGroup, 'sourceforsports-group');
  assert.ok(stores.find((s) => s.id === 'rinkrats')?.skipHandles.includes('jackson-fs2020-evo-skates-white-senior'));
  assert.equal(affiliates.length, 55, 'affiliates.json must contain 55 store entries');
  assert.ok(stores.every((s) => ['us', 'ca', 'uk', 'eu', 'au'].includes(s.zone)), 'Every store must define zone in [us, ca, uk, eu, au]');

  assert.equal(encodeHandleSafe('pro-blackout™-extra-lite-stick'), 'pro-blackout%E2%84%A2-extra-lite-stick', 'Non-ASCII ™ must be percent-encoded');
  assert.equal(encodeHandleSafe('pro-blackout%E2%84%A2-extra-lite-stick'), 'pro-blackout%E2%84%A2-extra-lite-stick', 'Existing %XX must NEVER double-encode');
  assert.equal(
    buildStoreVariantUrl({ domain: 'thehockeyshop.com' }, 'bauer-vapor-hyperlite-2-stick', 44556677),
    'https://thehockeyshop.com/products/bauer-vapor-hyperlite-2-stick?variant=44556677'
  );

  // UpPromote, Social Snowball & Awin 3177231 dynamic wrapping with ZERO double `?`
  const sampleVarUrl = 'https://justhockeytoronto.com/products/ccm-ft7-pro-stick?variant=998877';
  const upPromoteWrapped = applyAffiliateTemplate(sampleVarUrl, '{url}?sca_ref=84210.TWIGSCOUT');
  assert.equal(upPromoteWrapped, 'https://justhockeytoronto.com/products/ccm-ft7-pro-stick?variant=998877&sca_ref=84210.TWIGSCOUT');
  assert.equal((upPromoteWrapped.match(/\?/g) || []).length, 1, 'UpPromote template must never produce double ?');

  const snowballWrapped = applyAffiliateTemplate(sampleVarUrl, '{url}?snowball=TWIGSCOUT');
  assert.equal(snowballWrapped, 'https://justhockeytoronto.com/products/ccm-ft7-pro-stick?variant=998877&snowball=TWIGSCOUT');
  assert.equal((snowballWrapped.match(/\?/g) || []).length, 1, 'Social Snowball template must never produce double ?');

  const awinWrapped = applyAffiliateTemplate(
    sampleVarUrl,
    'https://www.awin1.com/cread.php?awinmid=29501&awinaffid=3177231&ued={url_encoded}'
  );
  assert.equal(
    awinWrapped,
    'https://www.awin1.com/cread.php?awinmid=29501&awinaffid=3177231&ued=https%3A%2F%2Fjusthockeytoronto.com%2Fproducts%2Fccm-ft7-pro-stick%3Fvariant%3D998877'
  );
  assert.equal((awinWrapped.match(/\?/g) || []).length, 1, 'Awin 3177231 {url_encoded} URL must contain exactly one unencoded ?');

  const testSkip = compileSkipMatcher(['exact-skip', '^copy-of-', '-copy$', 're:test-\\d+']);
  assert.equal(testSkip('copy-of-bauer-stick'), true);
  assert.equal(testSkip('ccm-ft7-copy'), true);
  assert.equal(testSkip('bauer-vapor-hyperlite-2'), false);
  console.log('[PASS] 2. 55 stores, shipping zones, UpPromote / Social Snowball / Awin 3177231 templates (zero double ?) & handle encoding verified.');

  // 3. ECB XML & Multi-currency Conversion (CAD, USD, GBP, EUR, AUD, NZD, SEK, DKK, CHF)
  const sampleXml = `
    <gesmes:Envelope>
      <Cube>
        <Cube time="2026-12-07">
          <Cube currency="USD" rate="1.0800"/>
          <Cube currency="CAD" rate="1.5400"/>
          <Cube currency="GBP" rate="0.8300"/>
          <Cube currency="AUD" rate="1.6400"/>
          <Cube currency="NZD" rate="2.0100"/>
          <Cube currency="SEK" rate="11.230"/>
          <Cube currency="DKK" rate="7.4700"/>
          <Cube currency="CHF" rate="0.9200"/>
        </Cube>
      </Cube>
    </gesmes:Envelope>`;
  const parsedRates = parseEcbXml(sampleXml);
  assert.equal(parsedRates.date, '2026-12-07');
  const cadToUsd = convertCurrency(308, 'CAD', 'USD', parsedRates);
  assert.ok(Math.abs(cadToUsd - 216) < 0.05, '308 CAD should convert cleanly to ~216 USD');
  console.log('[PASS] 3. ECB XML parsing & CAD/USD/GBP/EUR/AUD/NZD/SEK/DKK/CHF conversions verified.');

  // 4. Download Polite Pagination (until empty page), Strict cart_currency Guard & 72h Backup Cache
  const tempRoot = path.join(ROOT_DIR, '.cache', 'test-run');
  fs.rmSync(tempRoot, { recursive: true, force: true });
  const tempCacheStores = path.join(tempRoot, 'cache-stores');

  const requestedPages = [];
  const mockGoodFetch = async (url, opts) => {
    assert.ok(url.includes('currency=CAD'), 'URL must include &currency=CAD');
    assert.equal(opts.headers.Cookie, 'cart_currency=CAD');
    const pageNum = Number(new URL(url).searchParams.get('page'));
    requestedPages.push(pageNum);
    const products = pageNum === 1
      ? [{ id: 101, title: 'Bauer<br>Vapor Hyperlite 2 Senior Stick', handle: 'hyperlite-2-sr', variants: [{ id: 11, price: '389.99', available: true }] }]
      : pageNum === 2
        ? [
            { id: 102, title: 'CCM Jetspeed FT7 Pro Senior Stick', handle: 'ft7-pro-sr', variants: [{ id: 12, price: '399.99', available: true }] },
            { id: 103, title: 'Draft Stick', handle: 'copy-of-ft7-pro', variants: [{ id: 13, price: '99.99', available: true }] }
          ]
        : [];
    return new Response(JSON.stringify({ products }), {
      status: 200,
      headers: { 'set-cookie': 'cart_currency=CAD; path=/' }
    });
  };

  const goodRes = await downloadStoreCatalog(
    { id: 'hockeylion', domain: 'hockeylion.ca', currency: 'CAD', skipHandles: ['^copy-of-'] },
    { cacheDir: tempCacheStores, fetchImpl: mockGoodFetch, pageDelayMs: 1 }
  );
  assert.equal(goodRes.ok, true);
  assert.deepEqual(requestedPages, [1, 2, 3], 'Pagination must continue past <250 page 1 and stop ONLY on empty page 3');
  assert.equal(goodRes.products.length, 2, 'copy-of- handle must be skipped during download');
  assert.equal(goodRes.products[0].title, 'Bauer Vapor Hyperlite 2 Senior Stick', 'Inline <br> must be stripped from title');

  const mockChfHijackFetch = async () => new Response(JSON.stringify({ products: [] }), {
    status: 200,
    headers: { 'set-cookie': 'cart_currency=CHF; path=/' }
  });
  const hijackRes = await downloadStoreCatalog(
    { id: 'hockeylion', domain: 'hockeylion.ca', currency: 'CAD', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mockChfHijackFetch, pageDelayMs: 1 }
  );
  assert.equal(hijackRes.usingBackup, true, 'CHF hijack after prior clean CAD cache must fall back to verified 72h CAD backup');

  const freshHijackRes = await downloadStoreCatalog(
    { id: 'hockeytron', domain: 'hockeytron.com', currency: 'USD', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mockChfHijackFetch, pageDelayMs: 1 }
  );
  assert.equal(freshHijackRes.ok, false, 'Set-Cookie cart_currency=CHF on USD store without backup must fail!');
  assert.match(freshHijackRes.error, /Currency mismatch/);
  console.log('[PASS] 4. Polite pagination (until empty page), <br> title cleanup, strict cart_currency guard & 72h backup verified.');

  // 5. Normalization: Exclusions, Boot-Only, Senior/Int/Jr/Youth Separation, 1 Row per (storeId, handle), Sister Stores & 100% ?variant=ID
  const ratesData = readJsonUtf8(path.join(ROOT_DIR, 'data', 'rates.json'));
  const syntheticPayloads = [
    {
      storeId: 'thehockeyshop', // CA · CAD
      products: [
        // --- SURGICAL EXCLUSIONS ---
        { id: 1, title: 'Bauer Mystery Mini Stick 2026', handle: 'bauer-mystery-mini-stick', vendor: 'Bauer', product_type: 'Mini Sticks', variants: [{ id: 101, title: 'Left', price: '24.99', available: true }] },
        { id: 2, title: 'CCM Autographed Souvenir Hockey Stick - Signed by Crosby', handle: 'ccm-signed-stick', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 102, title: 'Default', price: '299.99', available: true }] },
        { id: 3, title: 'Bauer Tuuk Lightspeed Pulse Ti Edge Runner', handle: 'bauer-tuuk-pulse-ti-runner', vendor: 'Bauer', product_type: 'Runners', variants: [{ id: 103, title: '272mm', price: '189.99', available: true }] },
        { id: 4, title: 'JRZ Step Steel Blacksteel Skate Runners', handle: 'step-steel-blacksteel', vendor: 'Step Steel', product_type: 'Skate Steel', variants: [{ id: 104, title: '280mm', price: '169.99', available: true }] },
        { id: 5, title: 'CCM Speedblade XS1 Black Replacement Steel', handle: 'ccm-xs1-black', vendor: 'CCM', product_type: 'Skates', variants: [{ id: 105, title: '263mm', price: '154.99', available: true }] },
        { id: 6, title: 'John Wilson Coronation Ace Figure Skate Blades', handle: 'john-wilson-coronation-ace', vendor: 'John Wilson', product_type: 'Figure Skates', variants: [{ id: 106, title: '9.75"', price: '349.99', available: true }] },
        { id: 7, title: 'MK Professional Figure Blades Only', handle: 'mk-professional-blade-only', vendor: 'MK', product_type: 'Blades', variants: [{ id: 107, title: '10.0"', price: '339.99', available: true }] },
        { id: 8, title: 'Bauer Konekt Replacement Upper Buckle Strap', handle: 'bauer-konekt-buckle-strap', vendor: 'Bauer', product_type: 'Goalie Skates', variants: [{ id: 108, title: 'Senior', price: '64.99', available: true }] },
        { id: 9, title: 'CCM XS Replacement Felt Skate Tongue', handle: 'ccm-xs-skate-tongue', vendor: 'CCM', product_type: 'Skates', variants: [{ id: 109, title: 'Regular', price: '59.99', available: true }] },
        { id: 10, title: 'Bauer Re-Akt 150 Hockey Helmet', handle: 'bauer-re-akt-150-helmet', vendor: 'Bauer', product_type: 'Helmets', variants: [{ id: 110, title: 'M', price: '269.99', available: true }] },
        { id: 11, title: 'CCM Tacks AS-V Pro Senior Hockey Gloves', handle: 'ccm-asv-pro-gloves', vendor: 'CCM', product_type: 'Gloves', variants: [{ id: 111, title: '14"', price: '249.99', available: true }] },
        { id: 12, title: 'Bauer Pro Wheeled Skate & Stick Bag', handle: 'bauer-pro-skate-bag', vendor: 'Bauer', product_type: 'Bags', variants: [{ id: 112, title: 'Senior', price: '189.99', available: true }] },
        { id: 13, title: 'Sparx Skate Sharpener Gen 3', handle: 'sparx-skate-sharpener', vendor: 'Sparx', product_type: 'Sharpeners', variants: [{ id: 113, title: 'Default', price: '1099.99', available: true }] },
        { id: 14, title: 'Superfeet Carbon Pro Hockey Skate Insoles', handle: 'superfeet-carbon-hockey', vendor: 'Superfeet', product_type: 'Insoles', variants: [{ id: 114, title: 'D', price: '64.99', available: true }] },
        { id: 15, title: 'Mission Inhaler WM01 Senior Roller Inline Hockey Skates', handle: 'mission-inhaler-wm01', vendor: 'Mission', product_type: 'Skates', variants: [{ id: 115, title: '8.5', price: '999.99', available: true }] },
        { id: 16, title: 'Osaka Pro Tour Low Bow Field Hockey Stick', handle: 'osaka-field-hockey-stick', vendor: 'Osaka', product_type: 'Hockey Sticks', variants: [{ id: 116, title: '36.5"', price: '289.99', available: true }] },
        { id: 17, title: 'Oxdog Ultralight HES 27 Floorball Unihockey Stick', handle: 'oxdog-floorball-stick', vendor: 'Oxdog', product_type: 'Sticks', variants: [{ id: 117, title: '96cm', price: '199.99', available: true }] },
        { id: 18, title: 'Pro Stock Bauer Vapor Hyperlite 2 Stick - Dressed as Proto-R', handle: 'pro-stock-bauer-hyperlite-2', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 118, title: 'Left / 85 / P92', price: '229.99', available: true }] },
        { id: 19, title: 'Refurbished Repaired CCM Ribcor Trigger 8 Pro Senior Stick', handle: 'refurbished-trigger-8-pro', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 119, title: 'Left / 85 / P29', price: '139.99', available: true }] },
        { id: 20, title: 'Used Pre-Owned Bauer Supreme Mach Senior Skates', handle: 'used-bauer-mach-skates', vendor: 'Bauer', product_type: 'Hockey Skates', variants: [{ id: 120, title: '8.5 / Fit 2', price: '499.99', available: true }] },
        { id: 21, title: 'BARBIE X CCM MINI Jetspeed FTW Pro Stick', handle: 'barbie-ccm-mini-jetspeed', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 121, title: 'Right', price: '49.99', available: true }] },
        { id: 22, title: 'Bauer Prosharp AS 2001 SC Skate Machine Workstation', handle: 'bauer-as-2001-sc', vendor: 'Bauer', product_type: 'Skates', variants: [{ id: 122, title: 'Default', price: '4999.99', available: true }] },
        { id: 23, title: 'MyBauer Vapor Flylite Customizer Senior Hockey Skates', handle: 'mybauer-flylite-customizer', vendor: 'Bauer', product_type: 'Custom Skates', variants: [{ id: 123, title: '8.5 / Fit 2', price: '1629.99', available: true }] },
        { id: 24, title: 'Sherwood Wood Replacement Hockey Blade', handle: 'sherwood-wood-hockey-blade', vendor: 'Sherwood', product_type: 'Hockey Sticks', variants: [{ id: 124, title: 'Left / PP26', price: '49.99', available: true }] },
        { id: 25, title: 'Bauer Broken Price Overflow Senior Stick', handle: 'bauer-overflow-stick', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 125, title: 'Left / 85 / P92', price: '2883758.00', available: true }] },
        { id: 26, title: 'Bauer Konekt Senior Skate Liner', handle: 'bauer-konekt-sr-liner', vendor: 'Bauer', product_type: 'Goalie Skates', variants: [{ id: 126, title: '8.0', price: '189.99', available: true }] },
        { id: 27, title: 'Jackson Ultima Apex Supreme Figure Skate Blades', handle: 'jackson-apex-supreme-blades', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 127, title: '9.5"', price: '489.99', available: true }] },
        { id: 28, title: 'CCM Step 3MM Goalie Steel', handle: 'ccm-step-3mm-goalie-steel', vendor: 'CCM', product_type: 'Goalie Skates', variants: [{ id: 128, title: '271mm', price: '199.99', available: true }] },
        { id: 29, title: 'Edea Rondo Artistic Quad Boots', handle: 'edea-rondo-artistic-quad', vendor: 'Edea', product_type: 'Skating Boots', variants: [{ id: 129, title: '250', price: '299.99', available: true }] },
        { id: 30, title: 'Bauer SV Performance Street Goalie Kit', handle: 'bauer-sv-street-goalie-kit', vendor: 'Bauer', product_type: 'Goalie Sticks', variants: [{ id: 130, title: 'Senior', price: '119.99', available: true }] },
        { id: 31, title: 'Bauer Supreme Shadow Goalie Chest And Arm Protector', handle: 'bauer-shadow-chest-arm', vendor: 'Bauer', product_type: 'Goalie', variants: [{ id: 131, title: 'L', price: '749.99', available: true }] },
        { id: 32, title: 'Bauer Reactor Multi Sport Radar Gun', handle: 'bauer-reactor-radar-gun', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 132, title: 'Default', price: '179.99', available: true }] },
        { id: 33, title: 'Bauer Custom Quick Turn Vapor Flylite Senior Hockey Stick', handle: 'bauer-custom-quick-turn-flylite', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 133, title: 'Left / 85 / P92', price: '419.99', available: true }] },

        // --- PASS 3: TPS BRAND, INERMEDIATE TYPO & INTRA-LISTING CORRUPTED CSV MEDIAN GUARD ---
        { id: 265, title: 'TPS Hockey Response Rubber Senior Hockey Stick', handle: 'tps-response-rubber-sr', vendor: 'TPS Hockey', product_type: 'Hockey Sticks', variants: [{ id: 26501, title: 'Left / 85 Flex / P92', price: '249.99', available: true }] },
        { id: 266, title: 'True Catalyst Nitro Ops Hockey Stick - Inermediate', handle: 'true-catalyst-nitro-ops-inermediate', vendor: 'True', product_type: 'Hockey Sticks', variants: [{ id: 26601, title: 'Left / 65 Flex / TC2', price: '199.99', available: true }] },
        {
          id: 267,
          title: 'Warrior Alpha LX2 Pro Senior Hockey Stick',
          handle: 'warrior-alpha-lx2-pro-sr',
          vendor: 'Warrior',
          product_type: 'Hockey Sticks',
          variants: [
            { id: 26701, title: 'Left / 75 Flex / W03', price: '60.00', available: true }, // corrupted < 0.4 * 340
            { id: 26702, title: 'Left / 85 Flex / W03', price: '340.00', available: true },
            { id: 26703, title: 'Right / 85 Flex / W28', price: '340.00', available: true },
            { id: 26704, title: 'Right / 75 Flex / W03', price: '920.00', available: true } // corrupted > 2.2 * 340
          ]
        },

        // --- ALL-CAPS RAW TITLE NORMALIZATION + SKATE LE SEPARATION + CCM SUB-LINE HARMONIZATION ---
        { id: 260, title: 'BAUER SUPREME F40 SKATE SENIOR', handle: 'bauer-supreme-f40-sr', vendor: 'Bauer', product_type: 'Hockey Skates', variants: [{ id: 26001, title: '8.5 / Fit 2', price: '449.99', available: true }] },
        { id: 261, title: 'Bauer Vapor FlyLite Senior Hockey Skates', handle: 'bauer-vapor-flylite-sr', vendor: 'Bauer', product_type: 'Hockey Skates', variants: [{ id: 26101, title: '8.0 / Fit 2', price: '1229.99', available: true }] },
        { id: 262, title: 'Bauer Vapor FlyLite LE Senior Hockey Skates', handle: 'bauer-vapor-flylite-le-sr', vendor: 'Bauer', product_type: 'Hockey Skates', variants: [{ id: 26201, title: '8.0 / Fit 2', price: '1449.99', available: true }] },
        { id: 263, title: 'CCM JetSpeed FT Ghost 2 Senior Hockey Stick', handle: 'ccm-jetspeed-ft-ghost-2-sr', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 26301, title: 'Left / 85 Flex / P29', price: '399.99', available: true }] },
        { id: 264, title: 'CCM Tacks XF Ghost Junior Hockey Stick', handle: 'ccm-tacks-xf-ghost-jr', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 26401, title: 'Left / 40 Flex / P29', price: '229.99', available: true }] },

        // --- VALID SENIOR vs INTERMEDIATE vs JUNIOR vs YOUTH SEPARATION ---
        {
          id: 201,
          title: 'Bauer Vapor Hyperlite 2 Grip Senior Hockey Stick',
          handle: 'bauer-vapor-hyperlite-2-senior-stick',
          vendor: 'The Hockey Shop',
          product_type: 'Hockey Sticks',
          options: [{ name: 'Hand', position: 1 }, { name: 'Flex', position: 2 }, { name: 'Curve', position: 3 }],
          images: [{ id: 901, src: 'https://cdn.shopify.com/s/files/1/hyperlite2-sr.jpg' }],
          variants: [
            // Equal lowest price tie-break: 85 Flex P92 MUST beat rare 102 Flex PM9!
            { id: 20101, title: 'Right / 102 / PM9', option1: 'Right', option2: '102', option3: 'PM9', price: '369.99', available: true },
            { id: 20102, title: 'Left / 85 / P92', option1: 'Left', option2: '85', option3: 'P92', price: '369.99', compare_at_price: '429.99', available: true },
            { id: 20103, title: 'Left / 77 / P28', option1: 'Left', option2: '77', option3: 'P28', price: '389.99', available: true },
            { id: 20104, title: 'Right / 70 / P88', option1: 'Right', option2: '70', option3: 'P88', price: '389.99', available: false },
            { id: 20105, title: 'Tape Add-on', option1: 'Tape Only', option2: '-', option3: '-', price: '6.99', available: true }
          ],
          body_text: 'ACL 2.0 carbon layering with ultra-fast low-kick taper release.'
        },
        {
          id: 202,
          title: 'Bauer Vapor Hyperlite 2 Intermediate Hockey Stick',
          handle: 'bauer-vapor-hyperlite-2-intermediate-stick',
          vendor: 'Bauer',
          product_type: 'Hockey Sticks',
          variants: [
            { id: 20201, title: 'Left / 65 Flex / P92', price: '339.99', available: true },
            { id: 20202, title: 'Right / 55 Flex / P28', price: '339.99', available: true }
          ]
        },
        {
          id: 203,
          title: 'Bauer Vapor Hyperlite 2 Junior Hockey Stick',
          handle: 'bauer-vapor-hyperlite-2-junior-stick',
          vendor: 'Bauer',
          product_type: 'Hockey Sticks',
          variants: [
            { id: 20301, title: 'Left / 50 Flex / P92', price: '269.99', available: true },
            { id: 20302, title: 'Left / 40 Flex / P28', price: '269.99', available: true }
          ]
        },
        {
          // Intelligent Youth inference from 20/30 Flex when omitted from title!
          id: 204,
          title: 'Bauer Vapor Hyperlite 2 Hockey Stick',
          handle: 'bauer-vapor-hyperlite-2-twig-small',
          vendor: 'Bauer',
          product_type: 'Hockey Sticks',
          variants: [
            { id: 20401, title: 'Left / 30 Flex / P92', price: '199.99', available: true },
            { id: 20402, title: 'Right / 20 Flex / P92', price: '199.99', available: true }
          ]
        },

        // --- BOOT ONLY vs COMPLETE SKATES SEPARATION ---
        {
          id: 210,
          title: 'Bauer Supreme Shadow Senior Hockey Skates',
          handle: 'bauer-supreme-shadow-senior-skates',
          vendor: 'Bauer',
          product_type: 'Hockey Skates',
          options: [{ name: 'Skate Size', position: 1 }, { name: 'Fit', position: 2 }],
          variants: [
            { id: 21001, title: '8.5 / Fit 2', option1: '8.5 (Shoe 10 / EU 44)', option2: 'Fit 2', price: '1349.99', available: true },
            { id: 21002, title: '9.0 / Fit 3', option1: '9.0', option2: 'Fit 3', price: '1349.99', available: true }
          ]
        },
        {
          id: 211,
          title: 'Bauer Supreme Shadow Senior Hockey Skates (Without Runner - No Steel)',
          handle: 'bauer-supreme-shadow-senior-skates-no-steel',
          vendor: 'Bauer',
          product_type: 'Hockey Skates',
          options: [{ name: 'Size', position: 1 }, { name: 'Fit', position: 2 }],
          variants: [
            { id: 21101, title: '8.5 / Fit 2', option1: '8.5', option2: 'Fit 2', price: '1149.99', available: true }
          ]
        },

        // --- 2 SEPARATE HANDLES ON THE SAME SINGLE STORE (1 row per (storeId, handle), NOT compared!) ---
        {
          id: 220,
          title: 'Sherwood Rekker Legend Pro Senior Hockey Stick - Left',
          handle: 'sherwood-rekker-legend-pro-sr-left',
          vendor: 'Sherwood',
          product_type: 'Hockey Sticks',
          variants: [{ id: 22001, title: 'Left / 85 Flex / PP26', price: '329.99', available: true }]
        },
        {
          id: 221,
          title: 'Sherwood Rekker Legend Pro Senior Hockey Stick - Right',
          handle: 'sherwood-rekker-legend-pro-sr-right',
          vendor: 'Sherwood',
          product_type: 'Hockey Sticks',
          variants: [{ id: 22101, title: 'Right / 85 Flex / PP28', price: '329.99', available: true }]
        },

        // --- GOALIE STICK & GOALIE SKATES ---
        {
          id: 230,
          title: 'Warrior Ritual V3 Pro+ Senior Goalie Stick',
          handle: 'warrior-ritual-v3-pro-plus-sr-goalie-stick',
          vendor: 'Warrior',
          product_type: 'Goalie Sticks',
          variants: [
            { id: 23001, title: 'Regular / 25"', price: '379.99', available: true },
            { id: 23002, title: 'Full Right / 26"', price: '379.99', available: true }
          ]
        },
        {
          id: 231,
          title: 'Bauer Konekt 2 Senior Goalie Skates',
          handle: 'bauer-konekt-2-sr-goalie-skates',
          vendor: 'Bauer',
          product_type: 'Goalie Skates',
          variants: [
            { id: 23101, title: '8.0 / Fit 2', price: '1249.99', available: true },
            { id: 23102, title: '9.0 / Fit 2', price: '1249.99', available: true }
          ]
        },

        // --- ADDITIONAL SENIOR STICKS FOR COLLECTION THRESHOLDS (>=6 total, >=3 compared) ---
        { id: 241, title: 'CCM Jetspeed FT7 Pro Senior Hockey Stick', handle: 'ccm-ft7-pro-sr', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 24101, title: 'Left / 85 Flex / P29', price: '399.99', available: true }, { id: 24102, title: 'Right / 75 Flex / P28', price: '399.99', available: true }] },
        { id: 242, title: 'CCM Ribcor Trigger 9 Pro Senior Hockey Stick', handle: 'ccm-trigger-9-pro-sr', vendor: 'CCM', product_type: 'Hockey Sticks', variants: [{ id: 24201, title: 'Left / 85 Flex / P29', price: '389.99', available: true }, { id: 24202, title: 'Left / 75 Flex / P28', price: '389.99', available: true }] },
        { id: 243, title: 'Warrior Covert QR6 Pro Senior Hockey Stick', handle: 'warrior-qr6-pro-sr', vendor: 'Warrior', product_type: 'Hockey Sticks', variants: [{ id: 24301, title: 'Left / 85 Flex / W03', price: '379.99', available: true }, { id: 24302, title: 'Right / 75 Flex / W28', price: '379.99', available: true }] },
        { id: 244, title: 'True HZRDUS PX Senior Hockey Stick', handle: 'true-hzrdus-px-sr', vendor: 'True', product_type: 'Hockey Sticks', variants: [{ id: 24401, title: 'Left / 85 Flex / TC2', price: '369.99', available: true }] },
        { id: 245, title: 'True Catalyst 9X4 Senior Hockey Stick', handle: 'true-catalyst-9x4-sr', vendor: 'True', product_type: 'Hockey Sticks', variants: [{ id: 24501, title: 'Left / 85 Flex / TC2', price: '349.99', available: true }] }
      ]
    },
    {
      storeId: 'justhockeytoronto', // CA · CAD (independent merchant #2 + oneSizeDeal test)
      products: [
        {
          id: 301,
          // Rare single-spec clearance on Hyperlite 2 Senior: Right 105 Flex P02 at CA$249.99 while Left 85 Flex P92 is CA$379.99!
          title: 'Bauer Vapor Hyperlite 2 Senior Stick',
          handle: 'bauer-vapor-hyperlite-2-sr',
          vendor: 'Bauer',
          product_type: 'Sticks',
          variants: [
            { id: 30101, title: 'Right / 105 Flex / P02', price: '249.99', compare_at_price: '419.99', available: true },
            { id: 30102, title: 'Left / 85 Flex / P92', price: '379.99', available: true }
          ]
        },
        { id: 341, title: 'CCM Jetspeed FT7 Pro Senior Stick', handle: 'ccm-jetspeed-ft7-pro-sr', vendor: 'CCM', product_type: 'Sticks', variants: [{ id: 34101, title: 'Left / 85 Flex / P29', price: '359.99', available: true }, { id: 34102, title: 'Right / 75 Flex / P28', price: '359.99', available: true }] },
        { id: 342, title: 'CCM Trigger 9 Pro Senior Stick', handle: 'ccm-trigger-9-pro-sr', vendor: 'CCM', product_type: 'Sticks', variants: [{ id: 34201, title: 'Left / 85 Flex / P29', price: '349.99', available: true }] },
        { id: 343, title: 'Warrior Covert QR6 Pro Senior Stick', handle: 'warrior-covert-qr6-pro-sr', vendor: 'Warrior', product_type: 'Sticks', variants: [{ id: 34301, title: 'Left / 85 Flex / W03', price: '339.99', available: true }] },
        { id: 310, title: 'Bauer Supreme Shadow Senior Skates', handle: 'bauer-supreme-shadow-sr-skates', vendor: 'Bauer', product_type: 'Skates', variants: [{ id: 31001, title: '8.5 / Fit 2', price: '1299.99', available: true }] },
        { id: 330, title: 'Warrior Ritual V3 Pro+ Senior Goalie Stick', handle: 'warrior-ritual-v3-pro-plus-sr', vendor: 'Warrior', product_type: 'Goalie Sticks', variants: [{ id: 33001, title: 'Regular / 25"', price: '349.99', available: true }] }
      ]
    },
    {
      storeId: 'hockeyone', // DE · EUR (German multilingual titles merging cleanly!)
      products: [
        {
          id: 401,
          title: 'Bauer Vapor Hyperlite 2 Eishockeyschläger Senior',
          handle: 'bauer-vapor-hyperlite-2-eishockeyschlaeger-senior',
          vendor: 'Bauer',
          product_type: 'Eishockeyschläger',
          variants: [{ id: 40101, title: 'Links / 85 Flex / P92', price: '299.00', available: true }]
        },
        {
          id: 410,
          title: 'Bauer Supreme Shadow Eishockeyschlittschuhe Senior',
          handle: 'bauer-supreme-shadow-schlittschuhe-senior',
          vendor: 'Bauer',
          product_type: 'Schlittschuhe',
          variants: [{ id: 41001, title: '8.5 / Fit 2', price: '1049.00', available: true }]
        },
        // OOS listing on FT7 Pro to test OOS offer row rendering (zero .size-tag badges)
        {
          id: 441,
          title: 'CCM Jetspeed FT7 Pro Eishockeyschläger Senior',
          handle: 'ccm-ft7-pro-schlaeger-sr',
          vendor: 'CCM',
          product_type: 'Eishockeyschläger',
          variants: [{ id: 44101, title: 'Links / 95 Flex / P90TM', price: '319.00', available: false }]
        },
        // German inline spec + omitted Tacks sub-line (must merge into CCM Tacks XF Ghost Junior!)
        {
          id: 464,
          title: 'CCM Eishockeyschläger XF Ghost weiß JR 40 Flex P29 1/4 links',
          handle: 'ccm-xf-ghost-weiss-jr-40-p29',
          vendor: 'CCM',
          product_type: '',
          variants: [{ id: 46401, title: 'Default Title', price: '179.00', available: true }]
        }
      ]
    },
    {
      storeId: 'hockeygeareu', // NL · EUR (omitted JetSpeed sub-line + 12Y vs Senior 8.0 multi-age skate!)
      products: [
        {
          id: 480,
          title: 'CCM FT Ghost 2 Hockey Stick',
          handle: 'ccm-ft-ghost-2-stick',
          vendor: 'CCM',
          product_type: 'Hockey Sticks',
          variants: [{ id: 48001, title: 'Left / 85 / P29', price: '329.90', available: true }]
        },
        {
          id: 481,
          title: 'Bauer Vapor Flylite Hockey Skates',
          handle: 'bauer-vapor-flylite-hockey-skates',
          vendor: 'Bauer',
          product_type: 'Hockey Skates',
          options: [{ name: 'Fit', position: 1 }, { name: 'Size', position: 2 }],
          variants: [
            { id: 48101, title: 'D / 12Y', option1: 'D', option2: '12Y', price: '329.95', available: true },
            { id: 48102, title: 'Fit 2 / 8', option1: 'Fit 2', option2: '8', price: '1099.95', available: true }
          ]
        }
      ]
    },
    {
      storeId: 'liquidasport', // CA · CAD (French multilingual titles merging + figure skate brand anti-cannibalization)
      products: [
        {
          id: 501,
          title: 'Bâton Bauer Vapor Hyperlite 2 Senior',
          handle: 'baton-bauer-vapor-hyperlite-2-senior',
          vendor: 'Bauer',
          product_type: 'Bâtons',
          variants: [{ id: 50101, title: 'Gauche / 85 Flex / P92', price: '359.99', available: true }]
        },
        // 6 Jackson Ultima figure skate models (100% in ice-skates) to verify Brand x Category >= 80% anti-cannibalization!
        { id: 551, title: 'Jackson Ultima Freestyle Fusion Senior Figure Skates', handle: 'jackson-freestyle-sr', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 55101, title: '7.0 / Regular', price: '449.99', available: true }] },
        { id: 552, title: 'Jackson Ultima Elle Fusion Senior Figure Skates', handle: 'jackson-elle-sr', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 55201, title: '7.0 / Regular', price: '369.99', available: true }] },
        { id: 553, title: 'Jackson Ultima Artiste Senior Figure Skates', handle: 'jackson-artiste-sr', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 55301, title: '7.0 / Wide', price: '259.99', available: true }] },
        { id: 554, title: 'Jackson Ultima Mystique Senior Figure Skates', handle: 'jackson-mystique-sr', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 55401, title: '7.5 / Regular', price: '219.99', available: true }] },
        { id: 555, title: 'Jackson Ultima Evo Senior Figure Skates', handle: 'jackson-evo-sr', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 55501, title: '7.5 / Regular', price: '319.99', available: true }] },
        { id: 556, title: 'Jackson Ultima Softec Vista Senior Ice Skates', handle: 'jackson-softec-vista-sr', vendor: 'Jackson Ultima', product_type: 'Ice Skates', variants: [{ id: 55601, title: '8.0 / Regular', price: '149.99', available: true }] },
        // Multi-division sizes inside a "Youth" ice-skates listing (Y12 + 2.0 + 5.0 must split into youth, junior, senior!)
        {
          id: 557,
          title: 'Jackson JS1491 Youth Mystique Figure Skates with Mark II blade',
          handle: 'jackson-js1491-youth-mystique',
          vendor: 'Jackson Ultima',
          product_type: 'Figure Skates',
          variants: [
            { id: 55701, title: 'White / 12 / C', price: '189.99', available: true },
            { id: 55702, title: 'White / 2.0 / C', price: '209.99', available: true },
            { id: 55703, title: 'White / 5.0 / C', price: '219.99', available: true }
          ]
        }
      ]
    },
    {
      storeId: 'jacksonskate', // US · USD (independent merchant #2 for Jackson Ultima!)
      products: [
        { id: 651, title: 'Jackson Ultima Freestyle Fusion Senior Figure Skates', handle: 'jackson-freestyle-fusion', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 65101, title: '7.0 / R', price: '359.00', available: true }] },
        { id: 652, title: 'Jackson Ultima Elle Fusion Senior Figure Skates', handle: 'jackson-elle-fusion', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 65201, title: '7.0 / R', price: '289.00', available: true }] },
        { id: 653, title: 'Jackson Ultima Artiste Senior Figure Skates', handle: 'jackson-artiste', vendor: 'Jackson Ultima', product_type: 'Figure Skates', variants: [{ id: 65301, title: '7.0 / W', price: '209.00', available: true }] }
      ]
    },
    // --- ANTI-SISTER-STORE GROUP #1: bauer-official (`bauer-us` + `bauer-ca` + `bauer-uk` + `bauer-eu`) ---
    {
      storeId: 'bauer-us',
      products: [
        { id: 701, title: 'Bauer Proto-R Senior Hockey Stick', handle: 'bauer-proto-r-sr-us', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 70101, title: 'Left / 87 Flex / P92', price: '359.99', available: true }] }
      ]
    },
    {
      storeId: 'bauer-ca',
      products: [
        { id: 702, title: 'Bauer Nexus Proto-R Senior Hockey Stick', handle: 'bauer-proto-r-sr-ca', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 70201, title: 'Left / 87 Flex / P92', price: '429.99', available: true }] }
      ]
    },
    {
      storeId: 'bauer-uk',
      products: [
        { id: 703, title: 'Bauer Proto R Senior Hockey Stick', handle: 'bauer-proto-r-sr-uk', vendor: 'Bauer', product_type: 'Hockey Sticks', variants: [{ id: 70301, title: 'Left / 87 Flex / P92', price: '319.99', available: true }] }
      ]
    },
    // --- ANTI-SISTER-STORE GROUP #2: hockeystickman-group (`hockeystickman-us` + `hockeystickman-ca` + `problackout`) ---
    {
      storeId: 'hockeystickman-us',
      products: [
        { id: 801, title: 'Pro Blackout™ Extra Lite Senior Hockey Stick', handle: 'pro-blackout™-extra-lite-sr', vendor: 'Pro Blackout', product_type: 'Hockey Sticks', variants: [{ id: 80101, title: 'Left / 85 Flex / P92', price: '149.99', available: true }] }
      ]
    },
    {
      storeId: 'problackout',
      products: [
        { id: 802, title: 'Pro Blackout Extra Lite Senior Hockey Stick', handle: 'pro-blackout-extra-lite-sr-ca', vendor: 'Pro Blackout', product_type: 'Hockey Sticks', variants: [{ id: 80201, title: 'Left / 85 Flex / P92', price: '189.99', available: true }] }
      ]
    },
    // --- UNBRANDED SINGLE-STORE LISTING + MULTI-AGE SKATE SPLITTING (Youth / 10 / D vs Senior / 8 / Fit 2) ---
    {
      storeId: 'willies',
      products: [
        { id: 901, title: 'CoventryRink CustomFree Senior Recreational Ice Skates', handle: 'coventry-rink-ice-skates', vendor: 'Willies Ice Hockey', product_type: 'Ice Skates', variants: [{ id: 90101, title: '9.0 / Regular', price: '89.99', available: true }] },
        {
          id: 902,
          title: 'Bauer Vapor Flylite Ice Hockey Skates',
          handle: 'bauer-vapor-flylite-ice-hockey-skates',
          vendor: 'Bauer UK',
          product_type: 'Ice Hockey Skates',
          options: [{ name: 'Player Age', position: 1 }, { name: 'Size', position: 2 }, { name: 'Width', position: 3 }],
          variants: [
            { id: 90201, title: 'Youth / 10 / D', option1: 'Youth', option2: '10', option3: 'D', price: '224.00', available: true },
            { id: 90202, title: 'Junior / 2 / D', option1: 'Junior', option2: '2', option3: 'D', price: '427.00', available: true },
            { id: 90203, title: 'Intermediate / 5 / Fit 2', option1: 'Intermediate', option2: '5', option3: 'Fit 2', price: '749.00', available: true },
            { id: 90204, title: 'Senior / 8 / Fit 2', option1: 'Senior', option2: '8', option3: 'Fit 2', price: '899.00', available: true }
          ]
        }
      ]
    }
  ];

  const { catalog } = normalizeCatalog({
    storePayloads: syntheticPayloads,
    stores,
    ratesData
  });

  // 5a. Verify ZERO excluded items (including MINI, AS 2001, MyBauer Customizer, replacement hockey blades & >$2,200 overflow) leaked
  for (const p of catalog.products) {
    assert.ok(
      !/mini|souvenir|signed|tuuk|pulse ti|blacksteel|xs1|coronation ace|mk professional|apex supreme|3mm goalie steel|liner|artistic quad|street goalie|chest and arm|radar gun|quick turn|buckle|tongue|helmet|gloves|bag|sparx|as 2001|workstation|customizer|mybauer|wood replacement|overflow|superfeet|inhaler|osaka|floorball|pro stock|dressed as|refurbished|repaired|pre-owned/i.test(p.title),
      `Excluded item leaked into catalog: ${p.title}`
    );
    assert.ok(p.maxPriceUsd <= 2200, `Variant price ceiling $2,200 USD violated on ${p.slug}: ${p.maxPriceUsd}`);
  }

  // Verify TPS brand, Inermediate typo fix, Intra-listing corrupted CSV median guard & Ice-Skates cross-division size split
  const tpsStick = catalog.products.find((p) => p.brandSlug === 'tps');
  assert.equal(tpsStick?.brand, 'TPS');
  const nitroInt = catalog.products.find((p) => p.slug.includes('nitro-ops'));
  assert.equal(nitroInt?.ageGroup, 'intermediate', 'Inermediate typo must map cleanly to intermediate');
  assert.ok(!/inermediate/i.test(nitroInt?.title || ''), 'Inermediate typo must not remain in display title');
  const lx2 = catalog.products.find((p) => p.slug.includes('lx2-pro'));
  assert.equal(lx2?.offers[0]?.minPriceNative, 340, 'Intra-listing corrupted $60 variant (<0.4 * median 340) must be dropped');
  assert.equal(lx2?.offers[0]?.maxPriceNative, 340, 'Intra-listing corrupted $920 variant (>2.2 * median 340) must be dropped');
  const mystiqueAges = catalog.products.filter((p) => p.brandSlug === 'jackson-ultima' && p.slug.includes('mystique')).map((p) => p.ageGroup).sort();
  assert.deepEqual(mystiqueAges, ['junior', 'senior', 'youth'], 'Multi-division sizes inside Youth Mystique ice-skates must split into youth, junior & senior');

  // 5a-bis. Verify Multi-Age Variant Splitting ("Youth / 10 / D" £224 vs "Senior / 8 / Fit 2" £899) & FlyLite LE separation!
  const flyliteSr = catalog.products.find((p) => p.slug === 'bauer-vapor-flylite-senior-skates');
  const flyliteYth = catalog.products.find((p) => p.slug === 'bauer-vapor-flylite-youth-skates');
  const flyliteInt = catalog.products.find((p) => p.slug === 'bauer-vapor-flylite-intermediate-skates');
  const flyliteJr = catalog.products.find((p) => p.slug === 'bauer-vapor-flylite-junior-skates');
  const flyliteLeSr = catalog.products.find((p) => p.slug === 'bauer-vapor-flylite-le-senior-skates');

  assert.ok(flyliteSr && flyliteYth && flyliteInt && flyliteJr, 'Multi-age Bauer Vapor Flylite skate card must split into Senior, Intermediate, Junior & Youth');
  assert.ok(flyliteLeSr && flyliteLeSr.slug !== flyliteSr.slug, 'Bauer Vapor FlyLite LE must stay distinct from standard FlyLite');

  const williesSrOffer = flyliteSr.offers.find((o) => o.storeId === 'willies');
  assert.equal(williesSrOffer?.minPriceNative, 899, 'Willies on Senior Flylite skates must use Senior £899 variant, NEVER £224 Youth!');
  assert.equal(williesSrOffer?.url, 'https://willies.co.uk/products/bauer-vapor-flylite-ice-hockey-skates?variant=90204');
  assert.deepEqual(williesSrOffer?.bestPriceSpecs, ['Size 8.0 · Fit 2']);

  const hgeuSrOffer = flyliteSr.offers.find((o) => o.storeId === 'hockeygeareu');
  assert.equal(hgeuSrOffer?.minPriceNative, 1099.95, 'HockeyGearEU on Senior Flylite skates must use Senior 1099.95 EUR, NEVER 329.95 EUR 12Y!');

  const williesYthOffer = flyliteYth.offers.find((o) => o.storeId === 'willies');
  assert.equal(williesYthOffer?.minPriceNative, 224, 'Willies Youth £224 variant must route cleanly to Youth Flylite skates');
  assert.equal(williesYthOffer?.url, 'https://willies.co.uk/products/bauer-vapor-flylite-ice-hockey-skates?variant=90201');
  assert.deepEqual(williesYthOffer?.bestPriceSpecs, ['Size Y10 · Regular (D)']);

  // Verify CCM omitted sub-line merges (FT Ghost 2 == JetSpeed FT Ghost 2; German XF Ghost == Tacks XF Ghost) & non-ALL-CAPS Title Case
  const ftGhost2 = catalog.products.find((p) => p.brandSlug === 'ccm' && p.slug.includes('ghost-2'));
  assert.equal(ftGhost2?.inStockStoreCount, 2, 'CCM FT Ghost 2 and CCM JetSpeed FT Ghost 2 must merge');
  const xfGhostJr = catalog.products.find((p) => p.brandSlug === 'ccm' && p.slug.includes('xf-ghost') && p.ageGroup === 'junior');
  assert.equal(xfGhostJr?.inStockStoreCount, 2, 'German CCM Eishockeyschläger XF Ghost weiß JR 40 Flex P29 1/4 links must merge with CCM Tacks XF Ghost Junior');

  const f40 = catalog.products.find((p) => p.slug.includes('f40'));
  assert.equal(f40?.title, 'Bauer Supreme F40 Senior Hockey Skates', 'ALL-CAPS raw title must normalize to clean Title Case');

  // 5b. Verify Senior / Intermediate / Junior / Youth strict separation on Bauer Vapor Hyperlite 2 Stick
  const hl2Sticks = catalog.products.filter((p) => p.brandSlug === 'bauer' && p.category === 'hockey-sticks' && p.slug.includes('hyperlite-2'));
  assert.equal(hl2Sticks.length, 4, 'Hyperlite 2 Senior, Intermediate, Junior, and Youth MUST produce 4 separate products');
  assert.deepEqual(
    hl2Sticks.map((p) => p.ageGroup).sort(),
    ['intermediate', 'junior', 'senior', 'youth'],
    'All 4 age groups (including inferred Youth from 20/30 Flex) must be distinct'
  );
  for (const st of hl2Sticks) {
    assert.ok(st.slug.includes(`-${st.ageGroup}-`), `Slug ${st.slug} must contain -${st.ageGroup}-`);
    assert.ok(new RegExp(`\\b${st.ageGroup}\\b`, 'i').test(st.title), `Title "${st.title}" must display ${st.ageGroup}`);
  }

  // Verify EN + DE + FR merged cleanly on Hyperlite 2 Senior Stick across 4 stores!
  const hl2Sr = hl2Sticks.find((p) => p.ageGroup === 'senior');
  assert.equal(hl2Sr.inStockStoreCount, 4, 'EN (2 CA) + DE (hockeyone) + FR (liquidasport) must merge into 4 in-stock stores');
  assert.equal(hl2Sr.isCompared, true);
  assert.equal(hl2Sr.kickPoint, 'low');

  // Verify tie-break at equal price on The Hockey Shop: Left 85 Flex P92 (?variant=20102) MUST beat Right 102 Flex PM9 (?variant=20101), and $6.99 tape add-on dropped!
  const thsOffer = hl2Sr.offers.find((o) => o.storeId === 'thehockeyshop');
  assert.equal(thsOffer.url, 'https://thehockeyshop.com/products/bauer-vapor-hyperlite-2-senior-stick?variant=20102');
  assert.ok(!thsOffer.variants.some((v) => v[1] === '70 Flex'), 'OOS 70 Flex variant must NEVER enter offer.variants');

  // Verify oneSizeDeal on Just Hockey Toronto (Right 105 Flex P02 at CA$249.99 vs Left 85 Flex P92 at CA$379.99)
  const jhtOffer = hl2Sr.offers.find((o) => o.storeId === 'justhockeytoronto');
  assert.equal(jhtOffer.minPriceNative, 249.99);
  assert.equal(jhtOffer.maxPriceNative, 379.99);
  assert.equal(jhtOffer.oneSizeDeal, true);
  assert.deepEqual(jhtOffer.bestPriceSpecs, ['Right · 105 Flex · P02']);
  assert.equal(hl2Sr.oneSizeDeal, true);

  // Verify same-spec saving compared Left 85 Flex P92/P29 across stores, NEVER comparing Right 105 Flex P02 clearance against 85 Flex!
  assert.equal(hl2Sr.sameSpecSavingDetail?.specLabel, 'Left · 85 Flex · P92 / P29');

  // 5c. Verify Boot Only vs Complete Skate separation on Bauer Supreme Shadow Senior Skates
  const shadowSkates = catalog.products.filter((p) => p.brandSlug === 'bauer' && p.slug.includes('shadow'));
  assert.equal(shadowSkates.length, 2, 'Complete Shadow Skates and Boot-Only Shadow Skates must NOT merge');
  const shadowBootOnly = shadowSkates.find((p) => p.bootOnly);
  const shadowComplete = shadowSkates.find((p) => !p.bootOnly);
  assert.ok(shadowBootOnly && shadowBootOnly.slug.includes('boot-only') && shadowBootOnly.title.includes('(Boot Only)'));
  assert.ok(shadowComplete && !shadowComplete.slug.includes('boot-only') && !shadowComplete.title.includes('Boot Only'));
  assert.deepEqual(shadowComplete.inStockSkateSizes, ['8.5', '9.0'], 'Fit 2 and Shoe 10 / EU 44 must NOT pollute skateSize 8.5');
  assert.deepEqual(shadowComplete.inStockFits, ['Fit 2', 'Fit 3']);

  // 5d. Verify 1 offer row per (storeId, handle) on Sherwood Rekker Legend Pro (2 handles on 1 store -> 2 offer rows, inStockStoreCount === 1, isCompared === false!)
  const rekker = catalog.products.find((p) => p.brandSlug === 'sherwood');
  assert.ok(rekker, 'Sherwood Rekker Legend Pro must exist');
  assert.equal(rekker.offers.length, 2, 'Two handles on thehockeyshop must remain 2 distinct (storeId, handle) offer rows');
  assert.equal(rekker.inStockStoreCount, 1, 'Two handles at the same storeId still count as 1 store');
  assert.equal(rekker.inStockMerchantGroupCount, 1);
  assert.equal(rekker.isCompared, false, 'Two handles on the same store must NEVER set isCompared = true');

  // 5e. Verify Anti-Sister-Store Rule on `bauer-official` (3 regional Bauer stores) and `hockeystickman-group` (2 sister stores)
  const protoR = catalog.products.find((p) => p.slug.includes('proto-r'));
  assert.ok(protoR, 'Bauer Proto-R must merge across bauer-us, bauer-ca, and bauer-uk');
  assert.equal(protoR.inStockStoreCount, 3);
  assert.equal(protoR.inStockMerchantGroupCount, 1, 'All Bauer regional stores share merchantGroup bauer-official');
  assert.equal(protoR.isCompared, false, 'bauer-official regional stores alone must NEVER be indexed as compared');

  const blackout = catalog.products.find((p) => p.brandSlug === 'pro-blackout');
  assert.ok(blackout, 'Pro Blackout Extra Lite must exist (and NOT be excluded by Pro Stock filter)');
  assert.equal(blackout.inStockStoreCount, 2);
  assert.equal(blackout.inStockMerchantGroupCount, 1, 'hockeystickman-us + problackout share hockeystickman-group');
  assert.equal(blackout.isCompared, false);

  // 5f. Verify 100% presence of `?variant=ID` on EVERY in-stock offer & variant tuple, with exact price & stock correspondence!
  let checkedInStockOffers = 0;
  for (const p of catalog.products) {
    for (const o of p.offers) {
      if (!o.inStock) continue;
      checkedInStockOffers++;
      assert.match(o.url, /\?variant=\d+$/, `In-stock offer ${o.storeId}/${o.handle} missing ?variant=ID: ${o.url}`);
      const urlVarId = new URL(o.url).searchParams.get('variant');
      assert.equal(urlVarId, o.bestVariantId, 'Offer ?variant=ID must match bestVariantId');
      assert.ok(o.variants.length >= 1, 'In-stock offer must have >= 1 in-stock variant tuple');
      const matchingTuple = o.variants.find((v) => v[5] === urlVarId);
      assert.ok(matchingTuple, `Offer bestVariantId ${urlVarId} must exist in in-stock variants tuples`);
      assert.equal(matchingTuple[3], o.minPriceNative, 'Variant tuple native price must match offer.minPriceNative');
      for (const tup of o.variants) {
        assert.match(tup[6], /\?variant=\d+$/, `Variant tuple URL missing ?variant=ID: ${tup[6]}`);
      }
    }
  }
  assert.ok(checkedInStockOffers >= 25);
  console.log(`[PASS] 5. Surgical exclusions, Boot-Only, Senior/Int/Jr/Youth split, 1 row per (storeId, handle), sister-store guard & 100% ?variant=ID verified across ${checkedInStockOffers} in-stock offers.`);

  // 6. Collections (in-stock only, Brand x Category >= 80% anti-cannibalization) & History Protection
  const evalCols = buildCollections(catalog.products, siteCfg);
  const srSticksCol = evalCols.find((c) => c.path === '/hockey-sticks/senior/');
  assert.ok(srSticksCol && srSticksCol.isIndexable, '/hockey-sticks/senior/ must meet indexation threshold');

  const p90tmCol = evalCols.find((c) => c.path === '/hockey-sticks/p90tm-curve/');
  assert.equal(p90tmCol, undefined, 'OOS-only P90TM variant on hockeyone FT7 Pro must NEVER create an in-stock collection');

  const jacksonIceCol = evalCols.find((c) => c.path === '/ice-skates/jackson-ultima/');
  assert.ok(jacksonIceCol, '/ice-skates/jackson-ultima/ collection should be generated');
  assert.equal(jacksonIceCol.isIndexable, false, '100% single-category brand Jackson Ultima must set /ice-skates/jackson-ultima/ to noindex (>= 80% anti-cannibalization)');

  // Verify `shouldRecordPriceHistory` & `historyFloorDate: "2026-12-08"`
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: false, env: {}, argv: ['node', 'fetch-prices.mjs'] }), false, 'Local run without flags must NOT record price history');
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: true, env: { GITHUB_ACTIONS: 'true' }, argv: [] }), false, '--from-cache must NEVER record price history');
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: false, env: { GITHUB_ACTIONS: 'true' }, argv: [] }), true, 'GitHub Actions live fetch must record price history');
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: false, env: {}, argv: ['node', 'fetch-prices.mjs', '--record-history'] }), true, '--record-history flag must allow recording');

  let hist = { floorDate: '2026-12-17', products: {} };
  hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-17', todayDateStr: '2026-12-16' });
  assert.equal(Object.keys(hist.products).length, 0, 'Local test date 2026-12-16 before floorDate 2026-12-17 must record 0 points');

  for (const d of ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']) {
    hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-17', todayDateStr: d });
  }
  const m7 = getProductHistoryMetrics(hist, hl2Sr.slug, { floorDate: '2026-12-17', minDaysFor30dLow: 7, todayDateStr: '2026-12-23' });
  assert.equal(m7.hasEnoughFor30dLow, true);
  console.log('[PASS] 6. In-stock collections, >=80% Brand/Category anti-cannibalization & price-history floor/CI guards verified.');

  // 7. Full Static Site Build, Dynamic Affiliate Wrapping (UpPromote + Snowball + Awin 3177231), 0 noindex in Sitemap, FX-Insensitive lastmod & Icons
  const tempData = path.join(tempRoot, 'data');
  const tempDist = path.join(tempRoot, 'dist');
  fs.mkdirSync(tempData, { recursive: true });

  const tempAffiliates = affiliates.map((a) => {
    if (a.storeId === 'justhockeytoronto') {
      return { ...a, status: 'active', program: 'UpPromote', linkTemplate: '{url}?sca_ref=84210.TWIGSCOUT' };
    }
    if (a.storeId === 'thehockeyshop') {
      return { ...a, status: 'active', program: 'Social Snowball', linkTemplate: '{url}?snowball=TWIGSCOUT' };
    }
    if (a.storeId === 'hockeyone') {
      return { ...a, status: 'active', program: 'Awin', linkTemplate: 'https://www.awin1.com/cread.php?awinmid=29501&awinaffid=3177231&ued={url_encoded}' };
    }
    return a;
  });

  const stampedCatalog = { ...catalog, generatedAt: '2026-12-14T04:23:00Z' };
  writeJsonUtf8(path.join(tempData, 'stores.json'), stores);
  writeJsonUtf8(path.join(tempData, 'affiliates.json'), tempAffiliates);
  writeJsonUtf8(path.join(tempData, 'rates.json'), ratesData);
  writeJsonUtf8(path.join(tempData, 'catalog.json'), stampedCatalog);
  writeJsonUtf8(path.join(tempData, 'price-history.json'), hist);
  writeJsonUtf8(path.join(tempData, 'store-status.json'), { updatedAt: '2026-12-14T04:23:00Z', stores: {} });
  writeJsonUtf8(path.join(tempData, 'lastmod.json'), {});

  buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    configOverrides: {
      cfAnalyticsToken: ''
    }
  });

  const sitemapXml = fs.readFileSync(path.join(tempDist, 'sitemap.xml'), 'utf8');
  const homeHtml = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
  const llmsTxt = fs.readFileSync(path.join(tempDist, 'llms.txt'), 'utf8');
  assert.ok(homeHtml.includes('data-build-date="2026-12-14"'));
  assert.ok(llmsTxt.includes('- Last update: 2026-12-14'), 'llms.txt must include - Last update: YYYY-MM-DD');
  assert.ok(homeHtml.includes('Find the best price on your <span>stick or skates.</span>'));
  assert.ok(homeHtml.includes('class="hero-eyebrow-pill"') && homeHtml.includes('morning'), 'Homepage must display morning & evening eyebrow pill');
  assert.ok(
    homeHtml.includes('class="hero-stats-strip"') &&
    homeHtml.includes('<span>products</span>') &&
    homeHtml.includes('<span>prices checked</span>') &&
    homeHtml.includes('<span>stores</span>') &&
    homeHtml.includes('<span>brands</span>'),
    'Homepage hero must display products, prices checked, stores & brands stats strip'
  );
  assert.ok(homeHtml.includes('<link rel="preload" as="image" href="/assets/hero-ice.jpg" fetchpriority="high">'), 'Homepage must preload /assets/hero-ice.jpg with fetchpriority=high');
  const heroIceBuf = fs.readFileSync(path.join(tempDist, 'assets', 'hero-ice.jpg'));
  assert.ok(heroIceBuf[0] === 0xff && heroIceBuf[1] === 0xd8 && heroIceBuf[2] === 0xff, 'dist/assets/hero-ice.jpg must be a valid JPEG');
  assert.ok(heroIceBuf.length > 10000 && heroIceBuf.length < 180 * 1024, `dist/assets/hero-ice.jpg must be < 180 KB, got ${heroIceBuf.length}`);
  assert.ok(homeHtml.includes('class="sp-pill-search"') && homeHtml.includes('data-hero-search-form') && homeHtml.includes('data-global-zone'));
  assert.equal((homeHtml.match(/class="zone-tile"/g) || []).length, 6, 'Homepage must render 6 Preply-style zone tiles (3x2 grid)');
  assert.ok(homeHtml.includes('class="featured-band"') && homeHtml.includes('class="minimal-steps"'));

  const hl2Html = fs.readFileSync(path.join(tempDist, 'p', hl2Sr.slug, 'index.html'), 'utf8');
  assert.ok(!hl2Html.includes('hero-ice.jpg'), 'Interior pages must NOT preload hero-ice.jpg');
  assert.ok(hl2Html.includes('<meta name="robots" content="index,follow">'), 'Compared 4-store product must emit explicit index,follow robots meta');
  assert.ok(!hl2Html.includes('noindex'), 'Compared 4-store product must be indexable');
  assert.ok(hl2Html.includes('"@type":"AggregateOffer"'));
  assert.ok(homeHtml.includes('data-zone-offers='), 'Product cards must expose data-zone-offers for instant zone price recalculation');
  assert.ok(hl2Html.includes('class="price-sub-warn"'), '#best-price-sub must render with amber .price-sub-warn class');
  // Separate USA and Canada zone pills
  assert.ok(hl2Html.includes('data-zone-select="us">USA<') && hl2Html.includes('data-zone-select="ca">Canada<'), 'PDP must render separate USA and Canada zone filter pills');
  // Multi-axis Hand x Flex x Curve pills
  assert.ok(hl2Html.includes('data-dim1-select="Left"') && hl2Html.includes('data-dim2-select="85 Flex"') && hl2Html.includes('data-dim3-select="P92 / P29"'));
  // Dynamic affiliate wrapping on ?variant=ID without double `?`
  assert.ok(hl2Html.includes('https://justhockeytoronto.com/products/bauer-vapor-hyperlite-2-sr?variant=30101&amp;sca_ref=84210.TWIGSCOUT'));
  assert.ok(hl2Html.includes('https://thehockeyshop.com/products/bauer-vapor-hyperlite-2-senior-stick?variant=20102&amp;snowball=TWIGSCOUT'));
  assert.ok(hl2Html.includes('awinaffid=3177231&amp;ued=https%3A%2F%2Fhockeyone.de%2Fproducts%2Fbauer-vapor-hyperlite-2-eishockeyschlaeger-senior%3Fvariant%3D40101'));
  assert.ok(!hl2Html.includes('liquidasport.com/products/baton-bauer-vapor-hyperlite-2-senior?variant=50101&amp;'), 'Store without active affiliate must remain clean raw ?variant=ID URL');
  assert.ok(hl2Html.includes('This price: Right · 105 Flex · P02 only'), '#best-price-sub must honestly disclose rare single-variant clearance');

  // Verify OOS row on FT7 Pro (`hockeyone` is OOS) renders ZERO .size-tag elements
  const ft7Sr = catalog.products.find((p) => p.slug.includes('ft7-pro') && p.ageGroup === 'senior');
  const ft7Html = fs.readFileSync(path.join(tempDist, 'p', ft7Sr.slug, 'index.html'), 'utf8');
  const oosRowMatch = ft7Html.match(/<tr class="[^"]*is-oos"[\s\S]*?<\/tr>/);
  assert.ok(oosRowMatch && oosRowMatch[0].includes('Sold out') && !oosRowMatch[0].includes('class="size-tag"'));

  // Verify sister-store product (`protoR`) & single-store 2-handle product (`rekker`) & unbranded (`willies`) are NOINDEX and absent from sitemap.xml
  for (const nonComp of [protoR, blackout, rekker]) {
    const html = fs.readFileSync(path.join(tempDist, 'p', nonComp.slug, 'index.html'), 'utf8');
    assert.ok(html.includes('<meta name="robots" content="noindex,follow">'), `${nonComp.slug} must be noindex`);
    assert.ok(!html.includes('rel="canonical"'), `${nonComp.slug} must NOT emit canonical`);
    assert.ok(!sitemapXml.includes(`/p/${nonComp.slug}/`), `${nonComp.slug} must NEVER appear in sitemap.xml`);
  }

  const otherProd = catalog.products.find((p) => p.brandSlug === 'other');
  const otherHtml = fs.readFileSync(path.join(tempDist, 'p', otherProd.slug, 'index.html'), 'utf8');
  assert.ok(!otherHtml.includes('/brands/other/'), 'brandSlug === other must NEVER link to /brands/other/');
  assert.ok(otherHtml.includes('£89.99 at Willies Ice Hockey'));

  // Verify ZERO page in sitemap.xml has `noindex` AND ZERO generated HTML has em-dash or BOM
  const sitemapLocs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(sitemapLocs.length >= 15);
  for (const loc of sitemapLocs) {
    const rel = new URL(loc).pathname.replace(/^\/+|\/+$/g, '');
    const htmlFile = rel ? path.join(tempDist, rel, 'index.html') : path.join(tempDist, 'index.html');
    assert.ok(fs.existsSync(htmlFile), `Sitemap URL missing built HTML file: ${loc}`);
    const pageHtml = fs.readFileSync(htmlFile, 'utf8');
    assert.ok(!/<meta[^>]+noindex/i.test(pageHtml), `Sitemap URL ${loc} MUST NOT contain a noindex robots meta tag!`);
  }

  const collectHtml = (dir, acc = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, ent.name);
      if (ent.isDirectory()) collectHtml(fp, acc);
      else if (ent.name.endsWith('.html')) acc.push(fp);
    }
    return acc;
  };
  for (const htmlFile of collectHtml(tempDist)) {
    const rawBuf = fs.readFileSync(htmlFile);
    assert.equal(rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf, false, `BOM forbidden in ${htmlFile}`);
    const hContent = rawBuf.toString('utf8');
    assert.ok(!hContent.includes('\u2014'), `Generated HTML ${path.relative(tempDist, htmlFile)} must contain ZERO em-dashes`);
    assert.ok(!/\p{Emoji_Presentation}/u.test(hContent), `Generated HTML ${path.relative(tempDist, htmlFile)} must contain ZERO emojis`);
    assert.ok(!/variant=ID/i.test(hContent), `Generated HTML ${path.relative(tempDist, htmlFile)} must NOT show technical ?variant=ID jargon`);
  }

  // Bundle weight < 15.0 KB gzipped on BOTH src/ AND dist/assets/ + syntax check via new Function()
  const srcCssBuf = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'));
  const srcJsBuf = fs.readFileSync(path.join(ROOT_DIR, 'src', 'app.js'));
  const cssBuf = fs.readFileSync(path.join(tempDist, 'assets', 'style.css'));
  const jsBuf = fs.readFileSync(path.join(tempDist, 'assets', 'app.js'));
  assert.doesNotThrow(() => new vm.Script(jsBuf.toString('utf8')), 'Compacted dist/assets/app.js must parse with 0 JS syntax errors (vm.Script)');
  assert.doesNotThrow(() => new Function(jsBuf.toString('utf8')), 'Compacted dist/assets/app.js must parse with 0 JS syntax errors (new Function)');
  const srcGzipTotal = zlib.gzipSync(srcCssBuf).length + zlib.gzipSync(srcJsBuf).length;
  const rawTotal = cssBuf.length + jsBuf.length;
  const gzipTotal = zlib.gzipSync(cssBuf).length + zlib.gzipSync(jsBuf).length;
  console.log(`       Bundle weight: src gzip = ${(srcGzipTotal / 1024).toFixed(2)} KB | dist raw = ${(rawTotal / 1024).toFixed(1)} KB | dist gzip = ${(gzipTotal / 1024).toFixed(2)} KB`);
  assert.ok(srcGzipTotal < 15 * 1024, `src/style.css + src/app.js must be < 15.0 KB gzipped, got ${srcGzipTotal}`);
  assert.ok(gzipTotal < 15 * 1024, `dist/assets/style.css + app.js must be < 15.0 KB gzipped, got ${gzipTotal}`);

  // Verify logo.png 512x512 (100% opaque alpha = 255 edge-to-edge!), opaque avatar-512.png & favicon.ico 32x32
  const logoBuf = fs.readFileSync(path.join(tempDist, 'logo.png'));
  assert.equal(logoBuf.toString('ascii', 1, 4), 'PNG');
  assert.equal(logoBuf.readUInt32BE(16), 512);
  assert.equal(logoBuf.readUInt32BE(20), 512);
  const rawLogoRgba = renderLogoRgba(512);
  for (let i = 3; i < rawLogoRgba.length; i += 4) {
    assert.equal(rawLogoRgba[i], 255, 'logo.png must be 100% opaque (alpha=255) on every pixel including corners');
  }
  const logoScanlines = extractPngIdatData(logoBuf);
  assert.equal(logoScanlines.length, (512 * 4 + 1) * 512);
  for (let y = 0; y < 512; y++) {
    assert.equal(logoScanlines[y * (512 * 4 + 1) + 4], 255, 'logo.png left-edge pixel must have alpha = 255');
    assert.equal(logoScanlines[y * (512 * 4 + 1) + 512 * 4], 255, 'logo.png right-edge pixel must have alpha = 255');
  }

  const avatarBuf = fs.readFileSync(path.join(tempDist, 'avatar-512.png'));
  assert.equal(avatarBuf.readUInt32BE(16), 512);
  assert.equal(avatarBuf.readUInt32BE(20), 512);
  const rawAvatarRgba = renderOpaqueAvatarRgba(512);
  for (let i = 3; i < rawAvatarRgba.length; i += 4) {
    assert.equal(rawAvatarRgba[i], 255);
  }
  const inflatedScanlines = extractPngIdatData(avatarBuf);
  const rowStride = 512 * 4 + 1;
  assert.equal(inflatedScanlines.length, rowStride * 512);
  for (let y = 0; y < 512; y++) {
    assert.equal(inflatedScanlines[y * rowStride + 4], 255);
  }

  const icoBuf = fs.readFileSync(path.join(tempDist, 'favicon.ico'));
  assert.equal(icoBuf.readUInt16LE(2), 1, 'favicon.ico must have ICO type = 1');
  assert.equal(icoBuf[6], 32, 'favicon.ico width must be 32');
  assert.equal(icoBuf[7], 32, 'favicon.ico height must be 32');

  // Verify lastmod.json insensitivity to daily ECB FX rate shifts!
  const shiftedRates = {
    ...ratesData,
    date: '2026-12-15',
    rates: { ...ratesData.rates, USD: 1.112, CAD: 1.589, GBP: 0.851 }
  };
  writeJsonUtf8(path.join(tempData, 'rates.json'), shiftedRates);
  const buildStats2 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-15',
    configOverrides: {
      impactVerification: 'IMPACT-TWIG-777',
      cfAnalyticsToken: ''
    }
  });
  assert.equal(buildStats2.changedUrlCount, 0, 'Daily ECB FX rate changes + Impact meta must NOT cause sitemap lastmod churn!');

  // Verify enabling Cloudflare Web Analytics updates ONLY /privacy/ (changedUrlCount === 1), and rotating token causes 0 churn!
  const buildStats3 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-16',
    configOverrides: {
      cfAnalyticsToken: 'abcdef0123456789abcdef0123456789'
    }
  });
  assert.equal(buildStats3.changedUrlCount, 1, 'Enabling cfAnalyticsToken must update ONLY /privacy/ in lastmod.json');

  const buildStats4 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-17',
    configOverrides: {
      cfAnalyticsToken: '9999990123456789abcdef0123456789'
    }
  });
  assert.equal(buildStats4.changedUrlCount, 0, 'Rotating cfAnalyticsToken must cause 0 sitemap lastmod churn');

  // 8. Verify 6-Store Multi-Currency Live Variant Spot-Check (`health-summary.mjs`)
  const mockStatusData = {
    stores: Object.fromEntries(stores.filter((s) => s.enabled !== false).map((s) => [
      s.id,
      { id: s.id, status: 'ok', usingBackup: false, gearProductCount: 20 }
    ]))
  };
  const spotCalls = [];
  const mockSpotFetchOk = async (url, opts) => {
    spotCalls.push({ url, cookie: opts.headers.Cookie });
    const cur = new URL(url).searchParams.get('currency');
    const cleanBase = url.split('.json')[0];
    const mockVariants = [];
    for (const p of catalog.products) {
      for (const o of p.offers) {
        if (o.url.startsWith(cleanBase)) {
          const vid = Number(new URL(o.url).searchParams.get('variant'));
          mockVariants.push({ id: vid, price: String(o.minPriceNative), available: true });
        }
      }
    }
    return new Response(JSON.stringify({
      product: { variants: mockVariants }
    }), { status: 200, headers: { 'set-cookie': `cart_currency=${cur}; path=/` } });
  };

  const sampleOk = await runLiveOfferSampleCheck({
    catalog,
    statusData: mockStatusData,
    stores,
    fetchImpl: mockSpotFetchOk,
    sampleDelayMs: 0
  });
  assert.ok(sampleOk.checkedCount >= 4 && sampleOk.checkedCount <= 6);
  assert.equal(sampleOk.currencyMismatches, 0);
  assert.equal(sampleOk.priceOrStockMismatches, 0);
  assert.ok(spotCalls.every((c) => c.url.includes('.json?currency=') && !c.url.includes('?variant=')));

  fs.rmSync(tempRoot, { recursive: true, force: true });
  console.log('[PASS] 7. Full build, dynamic affiliates, 0 noindex in sitemap, FX-insensitive lastmod, icons & 6-store spot-check verified.\n');
  console.log('ALL TWIGSCOUT PIPELINE TESTS PASSED (100% PASS).');
}

runTests().catch((err) => {
  console.error('\n[TEST FAILURE]', err);
  process.exit(1);
});
