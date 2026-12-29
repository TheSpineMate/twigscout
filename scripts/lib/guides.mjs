import { formatMoney } from './rates.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeStatsForSubset(products) {
  const inStock = products.filter((p) => p.inStock && Number.isFinite(p.minPriceUsd));
  if (inStock.length === 0) {
    return { count: products.length, compared: 0, minUsd: null, medianUsd: null };
  }
  const sortedPrices = inStock.map((p) => p.minPriceUsd).sort((a, b) => a - b);
  const mid = Math.floor(sortedPrices.length / 2);
  const medianUsd = sortedPrices.length % 2 === 0
    ? (sortedPrices[mid - 1] + sortedPrices[mid]) / 2
    : sortedPrices[mid];

  return {
    count: inStock.length,
    compared: inStock.filter((p) => p.isCompared).length,
    minUsd: sortedPrices[0],
    medianUsd: Math.round(medianUsd)
  };
}

function renderTopComparedLinks(products, heading, limit = 4) {
  const compared = products.filter((p) => p.isCompared && !p.oneSizeDeal).slice(0, limit);
  const pool = compared.length >= 2 ? compared : products.filter((p) => p.isCompared).slice(0, limit);
  if (pool.length === 0) return '';
  const items = pool.map((p) => (
    `<li><a href="/p/${escapeHtml(p.slug)}/"><strong>${escapeHtml(p.title)}</strong></a> · from <span data-price-amount="${p.minPriceUsd}" data-price-currency="USD">${formatMoney(p.minPriceUsd, 'USD')}</span> (${p.inStockStoreCount} shops in stock)</li>`
  )).join('');
  return `<div class="guide-live-box"><h4>${escapeHtml(heading)}</h4><ul>${items}</ul></div>`;
}

/**
 * Returns 3 hand-written pro-shop buying guides backed by live TwigScout catalog numbers.
 * Strictly zero AI filler and zero em-dashes.
 */
export function buildGuides(catalog, config) {
  const products = catalog?.products || [];
  const totalModels = catalog?.stats?.totalProducts || 0;
  const totalCompared = catalog?.stats?.comparedProducts || 0;
  const storeCount = catalog?.stats?.totalStores || 55;

  const sticks = products.filter((p) => p.category === 'hockey-sticks');
  const goalieSticks = products.filter((p) => p.category === 'goalie-sticks');
  const hockeySkates = products.filter((p) => p.category === 'hockey-skates');
  const goalieSkates = products.filter((p) => p.category === 'goalie-skates');
  const iceSkates = products.filter((p) => p.category === 'ice-skates');

  const srSticks = sticks.filter((p) => p.ageGroup === 'senior');
  const intSticks = sticks.filter((p) => p.ageGroup === 'intermediate');
  const jrSticks = sticks.filter((p) => p.ageGroup === 'junior');
  const ythSticks = sticks.filter((p) => p.ageGroup === 'youth');

  const statsSrSticks = computeStatsForSubset(srSticks);
  const statsIntSticks = computeStatsForSubset(intSticks);
  const statsJrSticks = computeStatsForSubset(jrSticks);
  const statsYthSticks = computeStatsForSubset(ythSticks);

  const statsHockeySkates = computeStatsForSubset(hockeySkates);
  const statsGoalieSkates = computeStatsForSubset(goalieSkates);
  const statsIceSkates = computeStatsForSubset(iceSkates);
  const statsGoalieSticks = computeStatsForSubset(goalieSticks);

  const fmtStat = (s, fallback = 'checked 2x daily') => (
    s.minUsd != null
      ? `from ${formatMoney(s.minUsd, 'USD')} (median ~${formatMoney(s.medianUsd, 'USD', { wholeIfClean: true })}, ${s.count} in-stock models)`
      : fallback
  );

  return [
    {
      slug: 'hockey-stick-flex-curve-kick-point-guide',
      path: '/guides/hockey-stick-flex-curve-kick-point-guide/',
      title: 'Hockey Stick Flex, Curve & Kick-Point Guide (P92 vs. P28 vs. P88)',
      metaTitle: `Hockey Stick Flex, Curve & Kick-Point Guide (P92, P28, P88) | ${config.siteName}`,
      metaDescription: `Pick the right Senior, Intermediate, or Junior stick flex, understand how cutting changes stiffness, and compare P92/P29, P28, P88, and P90TM curves across ${storeCount} shops.`,
      readingMinutes: 5,
      shortSummary: 'Flex chart, P92/P28/P88 curves & kick points',
      summary: 'How to pick a flex you can actually bend on quick snapshots, how cutting 2 inches stiffens your shaft, and what separates P92, P28, and P88.',
      faqs: [
        ['How much stiffer does cutting a hockey stick make the flex?', 'Cutting 1 inch off a composite shaft raises the effective flex by roughly 3 to 4 points. Cutting 3 inches off a Senior 75 Flex makes it play closer to an 85 Flex.'],
        ['What is the easiest hockey blade curve to start with?', 'P92 / P29 (Warrior W03, True TC2, Sherwood PP26) is the most popular all-around curve in hockey, offering effortless shot elevation and reliable backhands.'],
        ['Should I buy a Low Kick or Mid Kick hockey stick?', 'Pick Low Kick (Vapor, Ribcor, Covert) for lightning-fast catch-and-release snapshots in tight space; pick Mid Kick (Supreme, Tacks, HZRDUS) for heavy one-timers and blue-line slapshots.']
      ],
      bodyHtml: `
        <p class="guide-lead">
          Most beer-league and minor-hockey players skate around with a <a href="/hockey-sticks/">hockey stick</a> that is 10 to 15 points too stiff. Dial in your weight, inches cut off, kick point, and blade curve in our interactive 3D stick lab below.
        </p>
        <div data-guide-lab="hockey-stick-3d"></div>
        ${totalModels > 0 ? `<p class="guide-stat-callout">Live pro-shop check: we currently track <strong>${totalModels} stick &amp; skate models</strong> (${totalCompared} compared across 2+ independent merchants) across <strong>${storeCount} shops</strong>.</p>` : ''}

        <h2>1. Flex &amp; Division Chart (Senior vs. Intermediate vs. Junior)</h2>
        <p>
          Never forget the cutting penalty: <strong>every 1 inch you saw off a composite shaft raises the effective flex by roughly 3 to 4 points</strong>. A 60-inch Senior 75 Flex stick cut down by 3 inches plays closer to an 85 Flex.
        </p>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Division</th>
                <th>Typical Flexes</th>
                <th>Player Height &amp; Weight</th>
                <th>Live Catalog Prices</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong><a href="/hockey-sticks/senior/">Senior</a></strong> (60" - 62")</td>
                <td>70, 75, 77, 85, 87, 95+ Flex</td>
                <td>5'7"+ (170+ cm) · 155 - 220+ lbs</td>
                <td>${escapeHtml(fmtStat(statsSrSticks))}</td>
              </tr>
              <tr>
                <td><strong><a href="/hockey-sticks/intermediate/">Intermediate</a></strong> (57" - 58")</td>
                <td>55, 60, 65, 70 Flex</td>
                <td>5'1" - 5'7" (155 - 170 cm) · 115 - 160 lbs</td>
                <td>${escapeHtml(fmtStat(statsIntSticks))}</td>
              </tr>
              <tr>
                <td><strong><a href="/hockey-sticks/junior/">Junior</a></strong> (50" - 54")</td>
                <td>35, 40, 45, 50 Flex</td>
                <td>4'4" - 5'1" (132 - 155 cm) · 70 - 115 lbs</td>
                <td>${escapeHtml(fmtStat(statsJrSticks))}</td>
              </tr>
              <tr>
                <td><strong><a href="/hockey-sticks/youth/">Youth</a></strong> (42" - 46")</td>
                <td>15, 20, 25, 30 Flex</td>
                <td>Under 4'4" · 40 - 75 lbs</td>
                <td>${escapeHtml(fmtStat(statsYthSticks))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>
        <p>
          <strong>Pro-shop tip for shorter adults:</strong> Instead of buying a Senior 75 Flex and chopping 4 inches off (turning it into a stiff 90 Flex crowbar), try an <a href="/hockey-sticks/intermediate/">Intermediate 65 Flex</a> right out of the rack. The shaft corners are slightly slimmer and the kick zone stays right where the engineers put it.
        </p>

        <h2>2. Blade Curve Rosetta Stone: P92 vs. P28 vs. P88 vs. P90TM</h2>
        <p>
          Every brand uses its own stamp for the exact same four pro patterns:
        </p>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Pattern Family</th>
                <th>Brand Codes</th>
                <th>Pocket &amp; Face</th>
                <th>Who It Fits Best</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong><a href="/hockey-sticks/p92-p29-curve/">P92 / P29</a></strong></td>
                <td>Bauer P92 · CCM P29 · Warrior W03 · True TC2 · Sherwood PP26</td>
                <td>Mid-toe curve, open face</td>
                <td>Best all-around curve in hockey. Effortless shelf elevation, solid backhands, forgiving toe control.</td>
              </tr>
              <tr>
                <td><strong><a href="/hockey-sticks/p28-curve/">P28</a></strong></td>
                <td>Bauer P28 · CCM P28 · Warrior W28 · True TC4 · Sherwood PP28</td>
                <td>Aggressive toe hook, very open face</td>
                <td>Pull-and-shoot snipers who release off the front third of the blade. Sails high if you shoot off the heel.</td>
              </tr>
              <tr>
                <td><strong><a href="/hockey-sticks/p88-curve/">P88</a></strong></td>
                <td>Bauer P88 · CCM P88 · Warrior W88 · True MC · Sherwood PP88</td>
                <td>Mid curve, closed neutral face</td>
                <td>Puck handlers and defensemen who want laser-flat passes, reliable backhands, and low point shots for tips.</td>
              </tr>
              <tr>
                <td><strong>P90TM</strong></td>
                <td>Bauer P90TM · CCM P90TM · Warrior M03 · Sherwood PP90MX</td>
                <td>Max-height hybrid P92 + P28</td>
                <td>Centers and net-front players who want extra blade height for faceoffs and deflections with a milder toe hook than P28.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>

        <h2>3. Low Kick vs. Mid Kick vs. Hybrid Kick</h2>
        <ul>
          <li><strong><a href="/hockey-sticks/low-kick/">Low Kick</a> (Bauer Vapor, CCM Ribcor Trigger, Warrior Covert, Sherwood Rekker):</strong> Soft tapered hosel right above the blade. Quickest possible pop on catch-and-release snapshots in slot traffic.</li>
          <li><strong><a href="/hockey-sticks/mid-kick/">Mid Kick</a> (Bauer Supreme &amp; Nexus, CCM Tacks, True HZRDUS, Warrior Novium):</strong> Stiffer lower third so the blade never twists open on heavy one-timers and blue-line slapshots.</li>
          <li><strong><a href="/hockey-sticks/hybrid-kick/">Hybrid Kick</a> (CCM Jetspeed, Bauer Proto-R, Warrior Alpha, True Catalyst, Sherwood Code):</strong> Hinge shifts depending on where your bottom hand sits: fast release with hands close, heavy load when you drop your bottom hand.</li>
        </ul>
        <p>
          Shopping for the crease instead? <a href="/goalie-sticks/">Goalie sticks</a> (${escapeHtml(fmtStat(statsGoalieSticks))}) are sized by <strong>paddle height in inches</strong> (typically 25" or 26" for Senior) so your blocker sits level above your pad stack in the butterfly rather than by standing height on skates.
        </p>
        ${renderTopComparedLinks(srSticks, 'Popular Senior Sticks to Compare Right Now')}
      `
    },
    {
      slug: 'hockey-skate-sizing-fit-1-2-3-guide',
      path: '/guides/hockey-skate-sizing-fit-1-2-3-guide/',
      title: 'Hockey Skate Sizing & Bauer Fit 1, 2, 3 vs. CCM Width Guide',
      metaTitle: `Hockey Skate Sizing Chart & Bauer Fit 1, 2, 3 vs CCM Fit | ${config.siteName}`,
      metaDescription: `Get your exact hockey skate size (1.5 sizes down from US shoe), match Bauer Fit 1, Fit 2, and Fit 3 against CCM Tapered, Regular, and Wide, and bake boots safely.`,
      readingMinutes: 5,
      shortSummary: 'Shoe-to-skate size rule & Fit 1 / 2 / 3',
      summary: 'Why buying skates in your sneaker size ruins your stride, how Bauer Fit 1/2/3 maps to CCM Tapered/Regular/Wide, and when Boot Only makes sense.',
      faqs: [
        ['How many sizes down are hockey skates from regular shoes?', 'Start 1.5 sizes down from US Men sneaker size (or 2.5 sizes down from US Women sneakers). Your toes should lightly brush the toe cap standing straight and pull clear in a hockey knee bend.'],
        ['How do Bauer Fit 1, Fit 2, and Fit 3 match CCM skate widths?', 'Bauer Fit 1 matches CCM Tapered (low volume/narrow), Fit 2 matches CCM Regular D (medium volume), and Fit 3 matches CCM Wide EE (high volume/wide forefoot).'],
        ['Should I buy Boot Only hockey skates?', 'Only pick Boot Only listings if you already own compatible runners/steel matching the exact millimeter holder size stamped under the heel (for example 272 mm for Size 8.0-8.5).']
      ],
      bodyHtml: `
        <p class="guide-lead">
          Buying <a href="/hockey-skates/">hockey skates</a> in your everyday running-shoe size is the #1 mistake we see at the rink. Convert your sneaker size and match Bauer Fit 1/2/3 vs. CCM widths below.
        </p>
        <div data-guide-lab="hockey-skate-fit"></div>

        <h2>1. Length Rule: Drop 1.0 to 1.5 Sizes Below US Men's Shoe</h2>
        <ul>
          <li><strong>Men's US Shoe to Skate Size:</strong> Subtract <strong>1.5 sizes</strong> as your starting baseline. If you wear a US Men's 10.0 sneaker, start in a <strong>Size 8.5</strong> hockey skate.</li>
          <li><strong>Women's US Shoe to Skate Size:</strong> Subtract <strong>2.5 to 3.0 sizes</strong>. A US Women's 9.0 sneaker typically lands in a <strong>Size 6.0 or 6.5</strong> Intermediate skate.</li>
          <li><strong>The Brush Test:</strong> Lace the boot snug while seated, stand up straight, and your big toe should lightly feather the front toe cap. Now bend your knees into a hockey stance: your heel slides back into the pocket and your toes pull clear of the cap by 2 to 3 mm. That is a locked-in pro fit.</li>
        </ul>

        <h2>2. Volume &amp; Width: Bauer Fit 1 / 2 / 3 vs. CCM 3D Fits</h2>
        <p>
          Years ago, Vapor meant narrow and Supreme meant medium-wide. Today, both Bauer and CCM decouple boot model from foot volume so any foot shape can skate in a Vapor, Supreme, Jetspeed, or Tacks boot:
        </p>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Foot Volume &amp; Width</th>
                <th>Bauer Fit System</th>
                <th>CCM 3D Fit / Classic Width</th>
                <th>Instep Pencil Test</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Low Volume / Narrow</strong></td>
                <td><strong><a href="/hockey-skates/fit-1/">Fit 1</a></strong></td>
                <td><strong>Tapered</strong> (Narrow C/D)</td>
                <td>Shallow arch and slim forefoot; eyelets pull very close together in standard D boots.</td>
              </tr>
              <tr>
                <td><strong>Medium Volume / Standard</strong></td>
                <td><strong><a href="/hockey-skates/fit-2/">Fit 2</a></strong></td>
                <td><strong>Regular</strong> (<a href="/hockey-skates/regular-fit/">Regular D</a>)</td>
                <td>A pencil laid across the 3rd and 4th eyelets clears the tongue cleanly by 2 to 4 mm.</td>
              </tr>
              <tr>
                <td><strong>High Volume / Wide</strong></td>
                <td><strong><a href="/hockey-skates/fit-3/">Fit 3</a></strong></td>
                <td><strong>Wide</strong> (<a href="/hockey-skates/wide-fit/">Wide EE / 2E</a>)</td>
                <td>Broad forefoot or high arch that pushes the tongue above the eyelets (causing lace bite in D/Fit 2).</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>

        <h2>3. Heat-Molding (Baking) Rules That Save Your Eyelets</h2>
        <ol>
          <li><strong>Pull laces out, never up:</strong> Warm glue and softened carbon around the top eyelets can rip right out if you yank upward like cold skates. Pull straight outward at a 45-degree angle to ~80% tension.</li>
          <li><strong>Sit still for 12 to 15 minutes:</strong> Do not stand up and flex forward over your toes while the boot is hot, or you will crease the ankle wrap permanently.</li>
          <li><strong>Wait 24 hours before skating:</strong> Give the thermoformable resin a full night to cure rock-solid before hitting the ice.</li>
        </ol>

        <h2>4. Complete Skates vs. "(Boot Only)" Listings</h2>
        <p>
          Top-end pro skates (${escapeHtml(fmtStat(statsHockeySkates))}) and <a href="/goalie-skates/">goalie skates</a> (${escapeHtml(fmtStat(statsGoalieSkates))}) are often sold both complete with steel and as <strong>(Boot Only)</strong>. On ${escapeHtml(config.siteName)}, we always separate <code>(Boot Only)</code> into its own comparison page so a boot-less price never tricks you against a complete skate that includes $140 DLC or Titanium runners. Only pick Boot Only if you already own matching holders/runners in the exact millimeter size stamped under the heel (for example, 272 mm for Senior Size 8.0 and 8.5).
        </p>
        ${renderTopComparedLinks(hockeySkates, 'Top Hockey Skates Compared Across 2+ Shops')}
      `
    },
    {
      slug: 'hockey-skates-vs-figure-recreational-ice-skates',
      path: '/guides/hockey-skates-vs-figure-recreational-ice-skates/',
      title: 'Hockey Skates vs. Figure Skates vs. Recreational Ice Skates',
      metaTitle: `Hockey Skates vs Figure Skates vs Recreational Ice Skates | ${config.siteName}`,
      metaDescription: `Compare rockered hockey blades, toe-pick figure skates (Jackson, Riedell, Edea, Risport), and warm insulated pond skates across ${storeCount} shops.`,
      readingMinutes: 4,
      shortSummary: 'Blade rockers, toe picks & outdoor warmth',
      summary: 'Which skate blade makes learning easiest, why stiff pro hockey boots freeze toes on outdoor ponds, and how figure stiffness ratings work.',
      faqs: [
        ['Are hockey skates or figure skates easier for beginners?', 'Figure blades have a flatter profile and extended tail that feel steadier standing still, while hockey blades have no front toe pick to trip over when pushing forward.'],
        ['Why do my feet freeze in pro hockey skates on outdoor ponds?', 'Pro carbon boots use thin hydrophobic liners that conduct sub-zero cold straight from the steel. Insulated recreational boots keep feet warm outdoors for hours.'],
        ['What is the front toe pick on figure skates used for?', 'Toe picks are strictly for figure jump takeoffs and spins, never for striding forward.']
      ],
      bodyHtml: `
        <p class="guide-lead">
          All three boots glide on ice, yet switching between <a href="/hockey-skates/">hockey skates</a>, <a href="/ice-skates/">figure skates</a>, and insulated recreational skates feels completely different under your arches. Compare blade rockers and outdoor warmth in our 3D tool below.
        </p>
        <div data-guide-lab="hockey-blade-3d"></div>

        <h2>Side-by-Side: How the Three Styles Actually Skate</h2>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th>Hockey Skates</th>
                <th>Figure Skates</th>
                <th>Recreational / Pond Skates</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Blade Profile</strong></td>
                <td>Curved 9 to 10 ft rocker, rounded front &amp; heel, zero toe pick</td>
                <td>Flatter 7 to 8 ft radius, front toe pick, extended tail behind heel</td>
                <td>Hockey-style or comfort blade, factory pre-sharpened, zero toe pick</td>
              </tr>
              <tr>
                <td><strong>Boot Shell &amp; Warmth</strong></td>
                <td>Stiff thermoformable composite for impact protection; thin liner (chilly below -10 C)</td>
                <td>Supportive leather or microfiber rated by jump stiffness; snug ankle notch</td>
                <td>Soft insulated shell with fleece/Thinsulate lining built for sub-zero outdoor rinks</td>
              </tr>
              <tr>
                <td><strong>Best For</strong></td>
                <td>Sharp crossovers, hockey stops, explosive backward transitions, stick-and-puck</td>
                <td>Learn-to-skate lessons, edges, spins, footwork, and jumps</td>
                <td>Outdoor pond skating, family public sessions, canal trails</td>
              </tr>
              <tr>
                <td><strong>Live Catalog Prices</strong></td>
                <td>${escapeHtml(fmtStat(statsHockeySkates))}</td>
                <td colspan="2">${escapeHtml(fmtStat(statsIceSkates))} (Figure &amp; Recreational combined)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>

        <h2>1. Why Figure Skates Feel Stable Standing Still (Watch the Toe Pick!)</h2>
        <p>
          Figure blades extend roughly an inch past the back of your heel, giving first-time skaters more fore-and-aft balance than a short, rockered hockey runner. Just remember the front toe pick is built for jump takeoffs and pivot stops, never for pushing forward. Push off the inside edge of the mid-blade rather than kicking off your toes.
        </p>
        <p>
          <strong>Don't over-boot on figure skates:</strong> Brands like Jackson Ultima, Riedell, Edea, and Risport rate boots by support stiffness (from recreational Softec and Mystique/Artiste models up to double- and triple-jump Chorus, Ice Fly, and RF3 Pro boots). Buying a stiff triple-jump boot for weekly public skating prevents you from bending your knees and causes instant arch cramps.
        </p>

        <h2>2. Outdoor Rinks &amp; Ponds: Comfort Liner Beats Pro Carbon</h2>
        <p>
          A $900 one-piece carbon hockey skate conducts cold straight from the ice into a paper-thin hydrophobic liner. If 90% of your winter ice time is coaching kids outdoors, backyard rink shinny, or skating frozen trails, insulated recreational models like the Bauer Colorado, Bauer Whistler, Bauer Expedition, or Winnwell Alaska keep your feet warm for two hours at a fraction of the price.
        </p>
        ${renderTopComparedLinks(iceSkates, 'Popular Recreational & Figure Skates in Stock')}
      `
    }
  ];
}
