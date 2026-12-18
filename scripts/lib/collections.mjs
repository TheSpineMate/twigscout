/**
 * Long-tail search collections for TwigScout (Hockey Sticks, Goalie Sticks, Hockey Skates, Goalie Skates, Ice & Figure Skates).
 * - Strictly evaluated on IN-STOCK variants (`p.inStock` and exact in-stock variant tuples).
 * - Indexation threshold: `totalCount >= collectionMinTotal (6) && comparedCount >= collectionMinCompared (3) && merchantGroups.size >= 2`.
 * - Brand x Category anti-cannibalization: if >= 80% of a brand's catalog sits in one single category, `isIndexable = false`.
 */

const AGE_NOTES = {
  senior: 'Full-length shafts and adult boot lasts built for players aged 14 and up.',
  intermediate: 'Slimmer shaft geometry and mid-range flexes (55 to 65 Flex) or sizes 4.0 to 6.5 for growing players and lighter adults.',
  junior: 'Scaled-down shaft circumference (40 to 50 Flex) and skate sizes 1.0 to 3.5 so younger players can load their stick and flex their ankles properly.',
  youth: 'Ultra-light 20 to 30 Flex twigs and Youth Y6 to Y13.5 skates built for first strides and minor hockey.'
};

const FLEX_NOTES = {
  '85 Flex': 'The benchmark adult pro-shop flex for forwards and defensemen between 175 and 205 lbs who lean into heavy snapshots and one-timers.',
  '77 Flex': 'Bauer standard mid-light Senior flex offering effortless loading on quick wrist shots without feeling whippy on slapshots.',
  '75 Flex': 'Modern favourite for adult players who want pro-style whip on quick toe-drag releases in tight slot traffic.',
  '70 Flex': 'Lightest common Senior flex, ideal for players under 165 lbs or anyone cutting 2 to 3 inches off their shaft.',
  '65 Flex': 'Go-to Intermediate flex delivering snappy puck feel for players around 120 to 155 lbs.',
  '55 Flex': 'Soft Intermediate flex so developing players can bend the shaft without muscling their release.',
  '50 Flex': 'Top Junior flex bridging the gap between youth hockey and intermediate stick length.',
  '40 Flex': 'Responsive Junior flex engineered so 8 to 11 year-olds feel real composite recoil.'
};

const CURVE_NOTES = {
  'P92 / P29': 'The #1 all-around mid-toe open curve in hockey (Bauer P92, CCM P29, Warrior W03, True TC2, Sherwood PP26). Easy to elevate upstairs and reliable on passes.',
  'P28': 'Aggressive open toe-hook pocket (Bauer/CCM P28, Warrior W28, True TC4, Sherwood PP28) built for quick pull-and-shoot wrist shots off the toe.',
  'P88': 'Classic closed mid-curve (Bauer/CCM P88, Warrior W88, True MC, Sherwood PP88) trusted for flat backhands, crisp saucer passes, and keeping shots low.',
  'P90TM': 'Taller max-height hybrid blade combining a P92 mid-pocket with a subtle P28 toe hook for faceoffs and net-front tips.'
};

const FIT_NOTES = {
  'Fit 1': 'Bauer low-volume, narrow forefoot and shallow instep profile (comparable to classic Vapor D / Tapered fit).',
  'Fit 2': 'Bauer medium-volume, standard width and medium instep profile fitting the majority of hockey feet.',
  'Fit 3': 'Bauer high-volume, wide forefoot and deep instep profile for broad feet that fail the pencil test in standard boots.',
  'Wide (EE)': 'True EE / 2E wide-last boots across CCM, True, Winnwell, Bauer, and Jackson Ultima for wider forefeet without sizing up too long.',
  'Regular (D)': 'Standard D / Regular width boots offering a balanced heel lock and snug midfoot wrap.',
  'Tapered': 'Low-volume anatomical wrap with a snug forefoot and tight heel pocket for maximum edge response.'
};

function offerMatchesCombo(offer, d1, d2, d3) {
  if (!offer?.inStock || !Array.isArray(offer.variants)) return false;
  return offer.variants.some((v) => (
    (!d1 || v[0] === d1) &&
    (!d2 || v[1] === d2) &&
    (!d3 || v[2] === d3)
  ));
}

function getOfferCheapestCombo(offer, d1, d2, d3) {
  if (!offer?.inStock || !Array.isArray(offer.variants)) return null;
  const hits = offer.variants.filter((v) => (
    (!d1 || v[0] === d1) &&
    (!d2 || v[1] === d2) &&
    (!d3 || v[2] === d3)
  ));
  if (hits.length === 0) return null;
  return hits.reduce((best, cur) => (cur[4] < best[4] ? cur : best), hits[0]);
}

export function buildCollections(catalogProducts, config) {
  const categories = config.categories || [];
  const minTotal = config.collectionMinTotal ?? 6;
  const minCompared = config.collectionMinCompared ?? 3;
  const brandMinTotal = config.brandMinTotal ?? 6;

  const specs = [];

  for (const cat of categories) {
    const cid = cat.id;
    const cname = cat.name;

    // 1. Age-group collections (Senior, Intermediate, Junior, Youth)
    for (const age of ['senior', 'intermediate', 'junior', 'youth']) {
      const capAge = age.charAt(0).toUpperCase() + age.slice(1);
      specs.push({
        category: cid,
        slug: age,
        path: `/${cid}/${age}/`,
        shortLabel: capAge,
        h1Base: `${capAge} ${cname}`,
        contextNote: AGE_NOTES[age],
        predicate: (p) => p.category === cid && p.inStock && p.ageGroup === age
      });
    }

    // 2. Category-specific Variant Attribute Collections (strictly in-stock!)
    if (cid === 'hockey-sticks') {
      for (const [handSlug, handVal] of [['left-hand', 'Left'], ['right-hand', 'Right']]) {
        specs.push({
          category: cid,
          slug: handSlug,
          path: `/${cid}/${handSlug}/`,
          shortLabel: `${handVal} Hand`,
          h1Base: `${handVal}-Hand ${cname}`,
          contextNote: `Live prices on ${handVal.toLowerCase()}-shot composite ice hockey sticks currently in stock across verified pro shops.`,
          targetSpecKey: `hand:${handVal}`,
          comboFilter: [handVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockHands || []).includes(handVal)
        });
      }

      for (const flexVal of ['85 Flex', '77 Flex', '75 Flex', '70 Flex', '65 Flex', '55 Flex', '50 Flex', '40 Flex']) {
        const flexSlug = flexVal.toLowerCase().replace(/\s+/g, '-');
        specs.push({
          category: cid,
          slug: flexSlug,
          path: `/${cid}/${flexSlug}/`,
          shortLabel: flexVal,
          h1Base: `${flexVal} ${cname}`,
          contextNote: FLEX_NOTES[flexVal],
          targetSpecKey: `flex:${flexVal}`,
          comboFilter: ['', flexVal, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockFlexes || []).includes(flexVal)
        });
      }

      const curveDefs = [
        { slug: 'p92-p29-curve', val: 'P92 / P29', short: 'P92 / P29', h1: 'P92 / P29 / W03 Curve Hockey Sticks' },
        { slug: 'p28-curve', val: 'P28', short: 'P28 Curve', h1: 'P28 / W28 Toe-Curve Hockey Sticks' },
        { slug: 'p88-curve', val: 'P88', short: 'P88 Curve', h1: 'P88 / W88 Mid-Curve Hockey Sticks' },
        { slug: 'p90tm-curve', val: 'P90TM', short: 'P90TM Curve', h1: 'P90TM Hybrid-Curve Hockey Sticks' }
      ];
      for (const cv of curveDefs) {
        specs.push({
          category: cid,
          slug: cv.slug,
          path: `/${cid}/${cv.slug}/`,
          shortLabel: cv.short,
          h1Base: cv.h1,
          contextNote: CURVE_NOTES[cv.val],
          targetSpecKey: `curve:${cv.val}`,
          comboFilter: ['', '', cv.val],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockCurves || []).includes(cv.val)
        });
      }

      for (const [kpSlug, kpVal, kpLabel, kpNote] of [
        ['low-kick', 'low', 'Low Kick', 'Tapered lower-shaft flex zone (Vapor, Ribcor Trigger, Covert, Rekker) built for lightning-quick wrist shots in tight space.'],
        ['mid-kick', 'mid', 'Mid Kick', 'Stiffer lower shaft with an energetic mid-shaft bow (Supreme, Tacks, Nexus, HZRDUS) for maximum puck speed on heavy shots.'],
        ['hybrid-kick', 'hybrid', 'Hybrid Kick', 'Dual-zone hinge (Jetspeed, Proto-R, Alpha, Catalyst, Code) adapting smoothly between quick snaps and full slapshots.']
      ]) {
        specs.push({
          category: cid,
          slug: kpSlug,
          path: `/${cid}/${kpSlug}/`,
          shortLabel: kpLabel,
          h1Base: `${kpLabel} ${cname}`,
          contextNote: kpNote,
          predicate: (p) => p.category === cid && p.inStock && p.kickPoint === kpVal
        });
      }

      // High-intent 2-attribute stick combinations (Hand x Flex)
      for (const handVal of ['Left', 'Right']) {
        for (const flexVal of ['85 Flex', '75 Flex']) {
          const cSlug = `${handVal.toLowerCase()}-${flexVal.toLowerCase().replace(/\s+/g, '-')}`;
          specs.push({
            category: cid,
            slug: cSlug,
            path: `/${cid}/${cSlug}/`,
            shortLabel: `${handVal} ${flexVal}`,
            h1Base: `${handVal}-Hand ${flexVal} ${cname}`,
            contextNote: `Verified in-stock ${handVal.toLowerCase()}-hand ${flexVal} hockey sticks with direct variant deep links across pro shops.`,
            comboFilter: [handVal, flexVal, ''],
            predicate: (p) => p.category === cid && p.inStock && (p.offers || []).some((o) => offerMatchesCombo(o, handVal, flexVal, ''))
          });
        }
      }
    }

    if (cid === 'goalie-sticks') {
      for (const [hSlug, hVal, hNote] of [
        ['regular-hand', 'Regular', 'Regular goalie sticks held in the right blocker hand (left catch glove).'],
        ['full-right', 'Full Right', 'Full Right goalie sticks held in the left blocker hand (right catch glove), tracked live so southpaw goalies skip out-of-stock listings.']
      ]) {
        specs.push({
          category: cid,
          slug: hSlug,
          path: `/${cid}/${hSlug}/`,
          shortLabel: hVal,
          h1Base: `${hVal} ${cname}`,
          contextNote: hNote,
          targetSpecKey: `hand:${hVal}`,
          comboFilter: [hVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockHands || []).includes(hVal)
        });
      }

      for (const padNum of ['24', '25', '26', '27']) {
        const padVal = `${padNum}"`;
        specs.push({
          category: cid,
          slug: `${padNum}-inch-paddle`,
          path: `/${cid}/${padNum}-inch-paddle/`,
          shortLabel: `${padVal} Paddle`,
          h1Base: `${padVal} Paddle ${cname}`,
          contextNote: `In-stock ${padVal} paddle goalie sticks sized for proper blocker height in your butterfly stance.`,
          targetSpecKey: `paddle:${padVal}`,
          comboFilter: ['', padVal, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockPaddles || []).includes(padVal)
        });
      }
    }

    if (cid === 'hockey-skates' || cid === 'goalie-skates' || cid === 'ice-skates') {
      const fitDefs = cid === 'ice-skates'
        ? [
            { slug: 'wide-fit', val: 'Wide (EE)', short: 'Wide (EE)' },
            { slug: 'regular-fit', val: 'Regular (D)', short: 'Regular (D)' }
          ]
        : [
            { slug: 'fit-1', val: 'Fit 1', short: 'Fit 1' },
            { slug: 'fit-2', val: 'Fit 2', short: 'Fit 2' },
            { slug: 'fit-3', val: 'Fit 3', short: 'Fit 3' },
            { slug: 'wide-fit', val: 'Wide (EE)', short: 'Wide (EE)' },
            { slug: 'regular-fit', val: 'Regular (D)', short: 'Regular (D)' },
            { slug: 'tapered-fit', val: 'Tapered', short: 'Tapered Fit' }
          ];

      for (const fd of fitDefs) {
        specs.push({
          category: cid,
          slug: fd.slug,
          path: `/${cid}/${fd.slug}/`,
          shortLabel: fd.short,
          h1Base: `${fd.short} ${cname}`,
          contextNote: FIT_NOTES[fd.val],
          targetSpecKey: `fit:${fd.val}`,
          comboFilter: ['', fd.val, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockFits || []).includes(fd.val)
        });
      }
    }

    // 3. Price Tier Collections in USD (`under-100`, `under-150`, `under-200`, `under-300`)
    const priceTiers = [
      { slug: 'under-100', max: 100, label: 'Under $100', note: `Entry-level and clearance ${cname.toLowerCase()} in stock right now for under $100 USD.` },
      { slug: 'under-150', max: 150, label: 'Under $150', note: `Solid recreational, minor-hockey, and marked-down ${cname.toLowerCase()} priced under $150 USD.` },
      { slug: 'under-200', max: 200, label: 'Under $200', note: `Performance mid-tier and previous-season pro ${cname.toLowerCase()} available under $200 USD.` },
      { slug: 'under-300', max: 300, label: 'Under $300', note: `High-performance composite ${cname.toLowerCase()} and pro-shop markdowns under $300 USD.` }
    ];

    for (const tier of priceTiers) {
      specs.push({
        category: cid,
        slug: tier.slug,
        path: `/${cid}/${tier.slug}/`,
        shortLabel: tier.label,
        h1Base: `${cname} ${tier.label}`,
        contextNote: tier.note,
        predicate: (p) => p.category === cid && p.inStock && p.minPriceUsd <= tier.max
      });
    }
  }

  // 4. Dynamic Brand x Category Collections (`/<category>/<brandSlug>/`)
  const brandAllTotals = new Map();
  const brandInStockTotals = new Map();
  const brandCatPairs = new Map();

  for (const p of catalogProducts) {
    if (!p.brandSlug || p.brandSlug === 'other') continue;
    brandAllTotals.set(p.brandSlug, (brandAllTotals.get(p.brandSlug) || 0) + 1);
    if (p.inStock) {
      brandInStockTotals.set(p.brandSlug, (brandInStockTotals.get(p.brandSlug) || 0) + 1);
    }
    const key = `${p.category}|${p.brandSlug}`;
    if (!brandCatPairs.has(key)) {
      brandCatPairs.set(key, { category: p.category, brand: p.brand, brandSlug: p.brandSlug, allCount: 0, inStockCount: 0 });
    }
    const entry = brandCatPairs.get(key);
    entry.allCount++;
    if (p.inStock) entry.inStockCount++;
  }

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const usedPaths = new Set(specs.map((s) => s.path));

  for (const pair of brandCatPairs.values()) {
    if (pair.inStockCount < 2) continue;
    const colPath = `/${pair.category}/${pair.brandSlug}/`;
    if (usedPaths.has(colPath)) continue;
    usedPaths.add(colPath);
    const cname = catNameById.get(pair.category) || 'Gear';
    const cleanCname = /\bhockey$/i.test(pair.brand) && /^hockey\s+/i.test(cname)
      ? cname.replace(/^hockey\s+/i, '')
      : cname;
    specs.push({
      category: pair.category,
      slug: pair.brandSlug,
      path: colPath,
      shortLabel: pair.brand,
      h1Base: `${pair.brand} ${cleanCname}`,
      contextNote: `Compare live prices and in-stock specs on ${pair.brand} ${cleanCname.toLowerCase()} across verified hockey & skate shops.`,
      isBrandCat: true,
      brandSlug: pair.brandSlug,
      pairAllCount: pair.allCount,
      predicate: (p) => p.category === pair.category && p.brandSlug === pair.brandSlug && p.inStock
    });
  }

  // Evaluate every collection against live catalogProducts
  const evaluated = [];

  for (const spec of specs) {
    let matching = catalogProducts.filter((p) => spec.predicate(p));
    if (matching.length === 0) continue;

    const storeIds = new Set();
    const merchantGroups = new Set();
    let comparedCount = 0;
    let minPriceUsd = Infinity;

    if (spec.comboFilter) {
      const [d1, d2, d3] = spec.comboFilter;
      const enriched = [];
      for (const p of matching) {
        const pGroups = new Set();
        let pMinUsd = Infinity;
        for (const o of p.offers || []) {
          const hit = getOfferCheapestCombo(o, d1, d2, d3);
          if (!hit) continue;
          storeIds.add(o.storeId);
          const mg = o.merchantGroup || o.storeId;
          merchantGroups.add(mg);
          pGroups.add(mg);
          if (hit[4] < pMinUsd) pMinUsd = hit[4];
        }
        if (Number.isFinite(pMinUsd)) {
          if (pGroups.size >= 2) comparedCount++;
          if (pMinUsd < minPriceUsd) minPriceUsd = pMinUsd;
          enriched.push({ p, comp: pGroups.size >= 2 ? 1 : 0, groups: pGroups.size, usd: pMinUsd });
        }
      }
      if (enriched.length === 0) continue;
      enriched.sort((a, b) => b.comp - a.comp || b.groups - a.groups || a.usd - b.usd || a.p.title.localeCompare(b.p.title));
      matching = enriched.map((e) => e.p);
    } else {
      for (const p of matching) {
        if (p.isCompared) comparedCount++;
        if (p.minPriceUsd < minPriceUsd) minPriceUsd = p.minPriceUsd;
        for (const o of p.offers || []) {
          if (o.inStock) {
            storeIds.add(o.storeId);
            merchantGroups.add(o.merchantGroup || o.storeId);
          }
        }
      }
    }

    if (!Number.isFinite(minPriceUsd)) continue;

    const totalCount = matching.length;
    let isIndexable = totalCount >= minTotal && comparedCount >= minCompared && merchantGroups.size >= 2;

    // Anti-cannibalization: if >= 80% of a brand's catalog is in this single category, keep `/brands/<brand>/` as the sole indexed hub
    if (isIndexable && spec.isBrandCat) {
      const bAll = brandAllTotals.get(spec.brandSlug) || 0;
      const bInSt = brandInStockTotals.get(spec.brandSlug) || 0;
      const ratioAll = bAll > 0 ? (spec.pairAllCount || totalCount) / bAll : 0;
      const ratioInSt = bInSt > 0 ? totalCount / bInSt : 0;
      if ((bAll >= brandMinTotal || bInSt >= brandMinTotal) && (ratioAll >= 0.8 || ratioInSt >= 0.8)) {
        isIndexable = false;
      }
    }

    evaluated.push({
      category: spec.category,
      slug: spec.slug,
      path: spec.path,
      shortLabel: spec.shortLabel,
      h1Base: spec.h1Base,
      contextNote: spec.contextNote,
      targetSpecKey: spec.targetSpecKey || null,
      comboFilter: spec.comboFilter || null,
      products: matching,
      totalCount,
      comparedCount,
      storeCount: storeIds.size,
      merchantGroupCount: merchantGroups.size,
      minPriceUsd,
      isIndexable
    });
  }

  const jaccard = (a, b) => {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : inter / union;
  };
  const catInStockSets = new Map();
  for (const cat of categories) {
    catInStockSets.set(cat.id, new Set(catalogProducts.filter((p) => p.category === cat.id && p.inStock).map((p) => p.slug)));
  }
  const acceptedByCat = new Map();
  for (const col of evaluated) {
    if (!col.isIndexable) continue;
    const colSet = new Set(col.products.map((p) => p.slug));
    const catSet = catInStockSets.get(col.category) || new Set();
    const sibs = acceptedByCat.get(col.category) || [];
    if ((catSet.size >= 12 && jaccard(colSet, catSet) >= 0.9) || sibs.some((s) => jaccard(colSet, s) >= 0.9)) {
      col.isIndexable = false;
    } else {
      sibs.push(colSet);
      acceptedByCat.set(col.category, sibs);
    }
  }

  return evaluated;
}
