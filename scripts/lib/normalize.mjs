import { convertCurrency, roundUsd } from './rates.mjs';
import { buildStoreVariantUrl } from './affiliates.mjs';
import { cleanInlineTitle, compileSkipMatcher } from './download.mjs';

export const CATEGORY_FLOORS_USD = {
  'hockey-sticks': 38,
  'goalie-sticks': 45,
  'hockey-skates': 55,
  'goalie-skates': 85,
  'ice-skates': 42
};

export const MAX_VARIANT_PRICE_USD = 2200;

// Multi-brand retailer vendor strings (when raw.vendor matches one of these, inspect title first for real brand)
const RETAILER_VENDORS = new Set([
  'the hockey shop', 'thehockeyshop', 'the hockey shop source for sports',
  'just hockey', 'just hockey toronto', 'justhockeytoronto',
  'source for sports', 'sourceforsports', 'source for hockey', 'sourceforhockey',
  'sports excellence', 'sportsexcellence',
  'hockey lion', 'hockeylion', 'hockey lion inc',
  'scoffs hockey', "scoff's hockey", "scoff's hockey shop", 'scoffshockey',
  'larrys sports', "larry's sports", 'myhockeystore', 'my hockey store',
  'hockeystickman', 'hockey stick man', 'hockeystickman canada', 'hockeystickman usa',
  'game time sports', 'gametimesports',
  'sportszone', 'sportszone canada', 'sportszonecanada',
  'ice box hockey', 'iceboxhockey',
  'cyclone taylor', 'cyclone taylor sports', 'cyclonetaylor',
  'united sport', 'united sport & cycle', 'unitedsport',
  'the goalie crease', 'goalie crease', 'thegoaliecrease',
  'the hockey skates', 'thehockeyskates',
  'liquida sport', 'liquidasport',
  'figure skating boutique', 'skating boutique', 'skatingboutique', "jerry's", 'jerrys', 'tournament', 'tournament sports',
  'r&m hockey', 'r&m hockey supply', 'rm hockey supply', 'rmhockeysupply',
  'b&r sports', 'br sports', 'brsport',
  'hockey1', 'hockey 1',
  'hockeywolf', 'hockey wolf',
  'pro stock north america', 'prostocknorthamerica',
  'discount hockey', 'discounthockey',
  'lettermen sports', 'lettermensports',
  'skates.com', 'skates com',
  'jerrys hockey', "jerry's hockey", "jerry's hockey warehouse", 'jerryshockey',
  'willies', 'willies ice hockey', 'willies coventry', 'sixty thirty sports ltd', 'sixty thirty sports',
  'hockeystation', 'hockey station', '100% hockey',
  'puck stop', 'puckstop',
  'rink rats', 'rink rats uk', 'rinkrats',
  'the skate escape', 'skate escape', 'skateescape',
  'wheels on heels', 'wheelsonheels',
  'ice locker', 'ice locker uk', 'icelocker',
  'hockeygear', 'hockeygear europe', 'hockeygeareu',
  'hockeyone', 'hockey one', 'ddm', 'schanner', 'shop-halona',
  'skate bootique', 'skatebootique',
  'skaters network', 'skatersnetwork',
  'myskate', 'myskate proshop',
  'centre ice', 'centre ice nz', 'centreice',
  'hockey locker', 'hockey locker nz'
]);

// Canonical Hockey & Figure Skating Brands (most specific aliases first)
const BRAND_DEFINITIONS = [
  { name: 'Jackson Ultima', slug: 'jackson-ultima', figureCore: true, aliases: ['jackson ultima', 'jackson figure', 'jackson softec', 'jackson skates', 'jackson skate', 'jackson', 'softec'] },
  { name: 'Pro Blackout', slug: 'pro-blackout', figureCore: false, aliases: ['pro blackout', 'hockeystickman blackout', 'extra lite blackout'] },
  { name: 'No Name Hockey', slug: 'no-name-hockey', figureCore: false, aliases: ['no name hockey', 'noname hockey', 'no name'] },
  { name: 'Swift Hockey', slug: 'swift-hockey', figureCore: false, aliases: ['swift hockey', 'swift sticks'], vendorOnlyAliases: ['swift'] },
  { name: 'All Black', slug: 'all-black', figureCore: false, aliases: ['all black hockey sticks', 'all black hockey', 'abhs'] },
  { name: 'Lake Placid', slug: 'lake-placid', figureCore: true, aliases: ['lake placid'] },
  { name: 'American Athletic', slug: 'american-athletic', figureCore: true, aliases: ['american athletic', 'american ice'] },
  { name: "Brian's", slug: 'brians', figureCore: false, aliases: ["brian's custom sports", "brian's", 'brians'] },
  { name: 'SP-Teri', slug: 'sp-teri', figureCore: true, aliases: ['sp-teri', 'sp teri'] },
  { name: 'Bauer', slug: 'bauer', figureCore: false, aliases: ['bauer hockey', 'bauer uk', 'bauer'] },
  { name: 'CCM', slug: 'ccm', figureCore: false, aliases: ['ccm hockey ab', 'ccm hockey', 'ccm'] },
  { name: 'Warrior', slug: 'warrior', figureCore: false, aliases: ['warrior hockey', 'warrior goalie', 'warrior'] },
  { name: 'True', slug: 'true', figureCore: false, aliases: ['true hockey', 'true temper', 'true sports', 'true goalie', 'true'] },
  { name: 'Sherwood', slug: 'sherwood', figureCore: false, aliases: ['sherwood hockey', 'sher-wood', 'sher--wood', 'sherwood'] },
  { name: 'Winnwell', slug: 'winnwell', figureCore: false, aliases: ['winnwell hockey', 'winnwell'] },
  { name: 'Hoapa', slug: 'hoapa', figureCore: false, aliases: ['hoapa hockey', 'hoapa'] },
  { name: 'Riedell', slug: 'riedell', figureCore: true, aliases: ['riedell skates', 'riedell ice', 'riedell'] },
  { name: 'Edea', slug: 'edea', figureCore: true, aliases: ['edea skates', 'edea'] },
  { name: 'Risport', slug: 'risport', figureCore: true, aliases: ['risport skates', 'risport'] },
  { name: 'Graf', slug: 'graf', figureCore: false, aliases: ['graf hockey', 'graf skates', 'graf figure', 'graf'] },
  { name: 'Vaughn', slug: 'vaughn', figureCore: false, aliases: ['vaughn hockey', 'vaughn custom sports', 'vaughn'] },
  { name: 'Lefevre', slug: 'lefevre', figureCore: false, aliases: ['lefevre goalie', 'lefevre'] },
  { name: 'STX', slug: 'stx', figureCore: false, aliases: ['stx hockey', 'stx'] },
  { name: 'TPS', slug: 'tps', figureCore: false, aliases: ['tps hockey', 'tps louisville', 'louisville tps', 'louisville slugger', 'tps'] },
  { name: 'Easton', slug: 'easton', figureCore: false, aliases: ['easton hockey', 'easton'] },
  { name: 'Fischer', slug: 'fischer', figureCore: false, aliases: ['fischer hockey', 'fischer'] },
  { name: 'Christian', slug: 'christian', figureCore: false, aliases: ['christian hockey', 'christian sticks', 'christian'] },
  { name: 'Raven', slug: 'raven', figureCore: false, aliases: ['raven hockey', 'raven'] },
  { name: 'Base', slug: 'base', figureCore: false, aliases: ['base hockey'] },
  { name: 'TronX', slug: 'tronx', figureCore: false, aliases: ['tronx hockey', 'tronx', 'hockeytron'] },
  { name: 'Harlick', slug: 'harlick', figureCore: true, aliases: ['harlick'] },
  { name: 'Aura', slug: 'aura', figureCore: true, aliases: ['aura skates', 'aura'] },
  { name: 'GAM', slug: 'gam', figureCore: true, aliases: ['gam skates', 'gam figure', 'gam'] },
  { name: 'K2', slug: 'k2', figureCore: true, aliases: ['k2 skates', 'k2 ice', 'k2'] },
  { name: 'Roces', slug: 'roces', figureCore: true, aliases: ['roces ice', 'roces skates', 'roces'] },
  { name: 'Fila', slug: 'fila', figureCore: true, aliases: ['fila skates', 'fila ice', 'fila'] },
  { name: 'Tempish', slug: 'tempish', figureCore: true, aliases: ['tempish'] },
  { name: 'Botas', slug: 'botas', figureCore: true, aliases: ['botas'] },
  { name: 'Reebok', slug: 'reebok', figureCore: false, aliases: ['reebok hockey', 'reebok'] },
  { name: 'Koho', slug: 'koho', figureCore: false, aliases: ['koho hockey', 'koho'] },
  { name: 'Flite', slug: 'flite', figureCore: false, aliases: ['flite hockey', 'flite'] }
];

const BRAND_BY_NAME = new Map(BRAND_DEFINITIONS.map((b) => [b.name.toLowerCase(), b]));

const VALID_FLEX_NUMS = new Set([
  10, 15, 20, 24, 25, 30, 35, 40, 42, 45, 47, 50, 52, 55, 57,
  60, 62, 63, 65, 67, 70, 72, 75, 77, 80, 82, 85, 87,
  90, 95, 100, 102, 105, 107, 110, 112, 115, 120
]);

const PROTECTED_MODEL_PHRASES = [
  ['pro blackout', 'problackout'],
  ['blackout', 'blackout'],
  ['all black', 'allblack'],
  ['black ice', 'blackice'],
  ['red line', 'redline'],
  ['blue line', 'blueline'],
  ['gold star', 'goldstar'],
  ['silver star', 'silverstar'],
  ['bronze star', 'bronzestar'],
  ['whiteout', 'whiteout'],
  ['non-grip', 'nongrip'],
  ['non grip', 'nongrip'],
  ['no grip', 'nongrip']
];

const COLOR_WORDS_TO_STRIP = [
  'black', 'white', 'red', 'blue', 'navy', 'green', 'yellow', 'orange', 'gold', 'silver', 'grey', 'gray', 'pink', 'purple', 'ivory', 'lilac', 'mint', 'platinum',
  'noir', 'noire', 'blanc', 'blanche', 'rouge', 'bleu', 'bleue', 'vert', 'jaune', 'gris', 'argente', 'dore',
  'schwarz', 'weiss', 'rot', 'blau', 'grun', 'gelb', 'grau', 'silber',
  'zwart', 'wit', 'rood', 'blauw', 'groen', 'grijs',
  'hvid', 'sort'
];

const GENERIC_MODEL_STOPWORDS = new Set([
  // English hockey & skate generics
  'hockey', 'ice', 'player', 'players', 'goalie', 'goaltender', 'goal',
  'stick', 'sticks', 'twig', 'twigs', 'skate', 'skates', 'boot', 'boots',
  'composite', 'carbon', 'grip', 'griptac', 'textured', 'tacky',
  'figure', 'artistic', 'recreational', 'leisure', 'pond',
  'senior', 'sr', 'snr', 'intermediate', 'inermediate', 'intermediaire', 'int', 'intr',
  'junior', 'jr', 'jnr', 'youth', 'yth', 'yt', 'yht', 'adult', 'adults', 'kid', 'kids', 'child', 'children',
  'new', 'mens', 'men', 'misses', 'boys', 'boy', 'girls', 'girl', 'unisex', 'pair', 'model', 'series', 'edition', 'hockeystick',
  // French, German, Dutch, Swedish, Danish, Finnish
  'baton', 'batons', 'crosse', 'crosses', 'patin', 'patins', 'glace', 'sur', 'gardien', 'joueur', 'loisir', 'recreatif', 'recreatifs', 'artistique', 'artistiques', 'adulte', 'enfant', 'enfants',
  'eishockey', 'eishockeyschlager', 'torwartschlager', 'goalieschlager', 'schlager', 'eishockeyschlittschuh', 'eishockeyschlittschuhe', 'torwartschlittschuh', 'torwartschlittschuhe', 'goalieschlittschuhe', 'eiskunstlaufschlittschuh', 'eiskunstlaufschlittschuhe', 'eiskunstlauf', 'freizeitschlittschuh', 'freizeitschlittschuhe', 'schlittschuh', 'schlittschuhe', 'eislaufschuhe', 'eislaufschuh', 'torwart', 'spieler', 'erwachsene', 'jugend', 'kinder', 'herren', 'grosse',
  'ijshockey', 'ijshockeystick', 'ijshockeysticks', 'keepersstick', 'ijshockeyschaatsen', 'ijshockeyschaats', 'keepersschaatsen', 'kunstschaatsen', 'kunstschaats', 'recreatieschaatsen', 'ijsschaatsen', 'schaatsen', 'schaats',
  'ishockey', 'ishockeyklubba', 'hockeyklubba', 'malvaktsklubba', 'klubba', 'klubbor', 'ishockeyskridskor', 'hockeyskridskor', 'malvaktsskridskor', 'konstakningsskridskor', 'fritidsskridskor', 'skridskor', 'ishockeystav', 'malmandsstav', 'stav', 'ishockeyskojter', 'skojter',
  'kunstskojter', 'stovle', 'stovler', 'herre', 'dame', 'med', 'klinge',
  'jaakiekko', 'jaakiekkomaila', 'maalivahdin', 'maila', 'mailat', 'jaakiekkoluistimet', 'taitoluistimet', 'retkiluistimet', 'luistimet',
  // Prepositions & articles
  'the', 'and', 'for', 'with', 'in', 'of', 'by', 'to', 'on', 'at', 'from',
  'de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'et', 'pour', 'avec', 'en', 'au', 'aux',
  'der', 'die', 'das', 'und', 'fur', 'mit', 'aus', 'von',
  'het', 'een', 'van', 'voor', 'met'
]);

const UPPERCASE_ACRONYMS = new Set([
  'CCM', 'STX', 'TPS', 'FT', 'FTW', 'XF', 'AS', 'AS-V', 'QR', 'QRE', 'LX', 'DX',
  'HZRDUS', 'ADV', 'GSX', 'SVH', 'TF', 'DLC', 'TI', 'LE', 'SE', 'TMP',
  'PX', 'XT', 'XR', 'HF', 'NHL', 'II', 'III', 'IV', 'GAM', 'K2', 'SP'
]);

const LOWERCASE_CONNECTORS = new Set(['and', 'or', 'for', 'with', 'of', 'in', 'on', 'to', 'by']);

const BOOT_ONLY_REGEX = /\b(no\s+steels?|without\s+steels?|without\s+runners?|no\s+runners?|without\s+blades?|no\s+blades?|boots?\s+only|sans\s+lames?|ohne\s+eisen|ohne\s+kufen|exkl\.?\s*kufen|zonder\s+ijzers?)\b/gi;

export function foldAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/ł/gi, 'l')
    .replace(/ß/g, 'ss')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ø/gi, 'o');
}

export function slugify(str) {
  return foldAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/\.+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Detects if a skate is explicitly sold as Boot Only / Without Steel / Without Runner (or Figure Boot without blade).
 */
export function detectBootOnly(raw) {
  const cleanTitle = cleanInlineTitle(raw.title);
  const titleNorm = foldAccents(cleanTitle).toLowerCase();
  const handleNorm = foldAccents(String(raw.handle || '')).toLowerCase().replace(/-/g, ' ');
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase().trim();
  const combined = `${titleNorm} | ${handleNorm} | ${typeNorm}`;

  BOOT_ONLY_REGEX.lastIndex = 0;
  if (BOOT_ONLY_REGEX.test(combined)) return true;

  if (/^(?:skating\s+boots?|figure\s+boots?|boots?)$/.test(typeNorm) && !/\b(sets?|with\s+blades?|med\s+[a-z]+\s+klinge)\b/.test(titleNorm)) {
    return true;
  }

  // High-end figure skating boots (Edea, Risport, Harlick, SP-Teri, Jackson, Riedell, Aura) titled "Boot/Boots" or Danish "Støvle/Støvler" without blade
  if (
    /\b(edea|risport|harlick|sp-teri|jackson|riedell|aura)\b/.test(combined) &&
    /\b(boots?|stovler?)\b/.test(titleNorm) &&
    !/\b(skates?|sets?|with\s+blades?|med\s+[a-z]+\s+klinge)\b/.test(titleNorm)
  ) {
    return true;
  }
  return false;
}

/**
 * Strict Surgical Exclusion Check on title, handle, product_type, and key off-ice/used tags.
 * Strips Boot-Only phrases ("without runner", "no steel") before evaluating standalone runner/steel exclusions.
 */
export function checkHockeyExclusion(raw) {
  const cleanTitle = cleanInlineTitle(raw.title);
  const titleNorm = foldAccents(cleanTitle).toLowerCase();
  const rawHandleLower = String(raw.handle || '').trim().toLowerCase();
  const handleNorm = foldAccents(rawHandleLower).replace(/-/g, ' ');
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase().replace(/^product-type_/, '');
  const tagsNorm = foldAccents((raw.tags || []).join(' | ')).toLowerCase();
  const vendorNorm = foldAccents(raw.vendor || '').toLowerCase().replace(/^brand_/, '').trim();

  // 0. Draft / Test / Copy handles
  if (/(?:^|-)copy(?:-of-|-|$)|(?:^|-)draft(?:-|$)|(?:^|-)test(?:-product|-|$)/i.test(rawHandleLower)) {
    return { excluded: true, reason: 'draft_test_or_copy_handle' };
  }

  // Strip boot-only modifiers from a working copy so "without runner" / "no steel" never trips runner/steel rules
  const combinedRaw = `${titleNorm} | ${handleNorm} | ${typeNorm}`;
  const combined = combinedRaw
    .replace(BOOT_ONLY_REGEX, ' bootonly ')
    // Protect mounted figure/recreational skate blade descriptions ("with Mark IV blade", "with hockey blade", "med Mirage Klinge")
    .replace(/\b(?:with|w\/|med)\s+(?:ultima\s+)?(?:mark\s+(?:i|ii|iv|[124])|mirage|aspire(?:\s+xp)?|rotation|hockey|stainless\s+steel|figure)\s+(?:blades?|klinge)\b/g, ' mountedblade ');

  // 0b. Dedicated blade/steel manufacturers (Step Steel, MK, John Wilson, Byonic, JRZ) when title mentions blade(s) or steel
  if (
    (/\b(step\s*steel|john\s*wilson|byonic|jrz)\b/.test(vendorNorm) || /^mk(?:\s+blades?)?$/.test(vendorNorm) || /^(?:step\s+steel|mk|john\s+wilson|byonic|jrz)\b/.test(titleNorm)) &&
    /\b(blades?|steels?)\b/.test(titleNorm)
  ) {
    return { excluded: true, reason: 'runner_steel_holder_or_blade_part' };
  }

  // 1. Mini-sticks (including standalone `MINI` like "BARBIE X CCM MINI Jetspeed"), souvenirs, autographed items, racks & novelties
  if (
    /\b(mini|mini\s*sticks?|ministicks?|mini\s*batons?|mini\s*crosses?|mini\s*goalie|mystery\s*minis?|knee\s*hockey|souvenirs?|signed\s+by|hand\s+signed|autographed|autographs?|stick\s+racks?|skate\s+racks?|display\s+racks?|wall\s+mounts?|bottle\s+openers?|bbq|grill|coasters?|mugs?|tumblers?|keychains?|key\s*rings?|noglering|lanyards?|ornaments?|magnets?|bobbleheads?|funko|upper\s+deck|pokemon|trading\s+cards?|hockey\s+cards?|charms?|crocs|jibbitz|plush|clocks?|kuhltasche|coolers?|kochschurze|bandana|tasse)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'mini_stick_or_souvenir' };
  }

  // 2. Standalone Runners, Replacement Steel, Holders, Figure Blades, Skate Liners, Replacement Stick Blades & Hardware
  if (
    /\b(liners?|skate\s+liners?|boot\s+liners?|chaussons?)\b/.test(combined) ||
    /\b(figure\s+skating\s+blades?|figure\s+skate\s+blades?|skate\s+blades?|goalie\s+(?:3mm\s+)?steels?|player\s+steels?|stainless\s+steels?|replacement\s+(?:\w+\s+){0,4}(?:steels?|blades?|runners?)|step\s+(?:\w+\s+){0,4}(?:steels?|blades?)|byonic|mk\s+gold\s*star|apex\s+supreme\s+blades?|revolution\s+blades?|ultima\s+apex|tb1[025][05]|ub\d{2,3}c?)\b/.test(combined) ||
    /\b(runners?|replacement\s+steels?|skate\s+steels?|steels?\s+only|choose\s+steel|step\s+steels?|step\s+blacksteel|step\s+v[\s-]*steel|blacksteel|pulse\s+ti|carbonlite\s+runners?|carbonlite\s+steels?|ls\s+pulse|ls\s+edge|ls[2345]\s+steel|fly[\s-]*ti|fly[\s-]*x\s+steel|tuuk|speedblade|xs1|bladelock|holders?|kufen|klinger|schaatsijzers|lames?\s+de\s+remplacement|lames?\s+seules?|blades?\s+only|replacement\s+blades?|figure\s+blades?|freestyle\s+blades?|dance\s+blades?|coronation\s+ace|gold\s+seal|gold\s+star\s+blade|pattern\s+99|matrix\s+legacy|matrix\s+supreme|matrix\s+elite|john\s+wilson|mk\s+professional|mk\s+phantom|mk\s+galaxy|mk\s+dynasty|mk\s+flight|ultima\s+mark\s+iv|ultima\s+mirage|ultima\s+legacy|ultima\s+matrix|paramount\s+blades?|eclipse\s+blades?|wires?|buckles?|straps?|lace\s+straps?|e[\s-]*shells?|tongues?|tendon\s+guards?|hardware|rivets?|emergency\s+kits?|repair\s+kits?|axles?|toe\s+stops?|hjul)\b/.test(combined) ||
    /\b(?:composite|wood|wooden|abs|replacement|ersatz)\s+(?:hockey\s+|goalie\s+)?blades?\b/.test(combined) ||
    /\bhockey\s+blades?\b/.test(combined) ||
    /\b(hockeyschlagerteile|ersatzkelle)\b/.test(combined) ||
    /^(?:runners?|steels?|skate\s+blades?|figure\s+blades?|blades?|holders?|liners?|replacement\s+parts?|skate\s+parts?|ice\s+skate\s+parts\s*(?:&|and)\s*accessories)$/.test(typeNorm.trim())
  ) {
    return { excluded: true, reason: 'runner_steel_holder_or_blade_part' };
  }

  // 3. Protections, helmets, gloves, goalie pads, kits, bags, apparel, radar/training, sharpeners/machines & accessories
  if (
    /\b(helmets?|casques?|eishockeyhelm|skatehelm|fahrrad|helm|visors?|visieres?|cages?|masks?|masques?|cat[\s-]*eye|danglers?|gloves?|gants?|handschuhe?|handschuh|handschoenen|handskar|handsker|mitaines?|mitts?|blockers?|boucliers?|catchers?|trappers?|leg\s+pads?|goal\s+pads?|goalie\s+pads?|jambieres?|beinschoner|beinschutz|schienbeinschutz|chest\s+(?:(?:and|&|\/)\s+arm(?:\s+protectors?)?|protectors?)|plastrons?|knee\s+pads?|knee\s+guards?|shin\s+guards?|shin\s+pads?|elbow\s+pads?|coudieres?|ellenbogenschoner|shoulder\s+pads?|epaulieres?|schulterschutz|schulterpolster|pants?|culottes?|hosen?|hose|bukser|pant\s+shells?|girdles?|suspenders?|bretelles?|jocks?|jills?|pelvic|coquilles?|tiefschutz|neck\s+guards?|protege[\s-]*cou|halsschutz|bibs?|clavicle|wrist\s+guards?|slash\s+guards?|mouth\s*guards?|gumshields?|protege[\s-]*dents?|ear\s+guards?|ankle|knochelpolster|gel\s+pads?|lace\s+bite|bunga|shotblockers?|schussblocker|starter\s+kits?|youth\s+kits?|goalie\s+kits?|xtend\s+(?:youth\s+)?kits?)\b/.test(combined) ||
    /\b(base\s*layers?|compression|undergarments?|bags?|sacs?|taschen?|tasche|taske|skojtetaske|rygsaek|turnbeutel|zuca|backpacks?|duffels?|duffles?|wheelbags?|skate\s+bags?|stick\s+bags?|oversized\s+skate|hoodies?|hoody|sweatshirts?|jackets?|traeningsjakke|jakke|coats?|parkas?|windbreakers?|vests?|shirts?|tees?|t[\s-]*shirts?|tshirts?|tank\s+tops?|polos?|shorts|joggers?|sweatpants?|tracksuits?|hats?|caps?|baseballkappe|snapbacks?|toques?|tuques?|beanies?|headbands?|jerseys?|chandails?|trikots?|sweaters?|socks?|stromper|strompebukser|sandals?|slides?|shoes?|sneakers?|booties?|boot\s*covers?|bootcover|slippers?|dresses?|kjole|skirts?|skort|bodys|tights|leggings|leg\s+warmers?)\b/.test(combined) ||
    /\b(laces?|lacets?|schnursenkel|schnurhaken|schnurhilfe|wax|cire|tapes?|rubans?|tapetiger|schere|guards?|proguard|skojtebeskytter|skojtebeskyttere|blade\s+protectors?|blade\s+covers?|blade\s+buddies|wraparound|soakers?|blade\s+jackets?|kufenschoner|towels?|skate\s+mats?|skojtematte|locker\s+mats?|insoles?|einsole|einlegesohle|saler|footbeds?|semelles?|orthotics?|superfeet|aetrex|currex|extensions?|rallonges?|verlangerung|end\s+plugs?|wood\s+plugs?|composite\s+plugs?|butt[\s-]*ends?|buttendz|tacki[\s-]*mac|lizard\s*skins?|gloveskins?|vukgripz|grip\s+wraps?|heat\s+shrink)\b/.test(combined) ||
    /\b(radar\s+guns?|multi[\s-]*sport\s+radars?|extreme\s+radar|shooting\s+kits?|training\s+centers?|training\s+pods?|training\s+.*defenders?|shooting\s+pads?|shooting\s+tarps?|dryland|dry\s+(?:senior\s+|intermediate\s+|junior\s+|youth\s+)?sticks?|balance\s+boards?|spinners?|skate\s+mates?|skills\s*(?:&|and)\s*fitness|synthetic\s+ice|tiles?|passers?|rebounders?|stick\s*handling|shooter\s+tutors?|pucks?|rondelles?|green\s+biscuit|balls?|nets?|backstops?|coaching\s+boards?|coachboard|klippboard|klemmbrett|taktikboard|whistles?|water\s+bottles?|bottles?|vandflaske|trinkflasche|flaschenhalter|nalgene|biosteel|gatorade|pouches|koffein|deodorizers?|dryers?|sprays?|sanitizers?|cleaners?|anti[\s-]*fog|antibeschlag|sharpen|sharpeners?|sharpening|scharfer|schleifstein|affutage|aiguisage|schleifmaschine|prosharp|sparx|skatepal|workstation|as[\s-]*[12]001|blademaster|wissota|re[\s-]*edger|reedger|stones?|honing|gift\s+cards?|e[\s-]*gifts?|cartes?\s+cadeaux?|gutschein|geschenkgutscheine|vouchers?|profiling|heat\s+molding|heat\s+mold|skate\s+baking|shipping\s+protection|navidium)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'protection_apparel_machine_or_accessory' };
  }

  // 4. Off-ice sports (Inline/Roller/Rulleskøjter, Street/Ball/Dek, Field Hockey, Floorball, Lacrosse, Speed/Quad)
  if (
    /\b(inline|roller|rollerblade|rulleskojter|kunstrulleskojter|marsblade|hi[\s-]*lo|hilo|abec|chassis|mission\s+inhaler|mission\s+wm\d*|alkali|konixx|labeda|tour\s+code|tour\s+volt|tour\s+kv|powerslide|quad\s+skates?|artistic\s+quads?|quad\s+boots?|quad\s+wheels?|roller\s+skates?|roller\s+derby|moxi|impala|sure[\s-]*grip|chaya|antik|bont|street\s+hockey|street\s+goalie|street\s+kits?|ball\s+hockey|dek\s+hockey|deck\s+hockey|road\s+hockey|floor\s+hockey|knapper|abs\s+sticks?|field\s+hockey|veldhockey|feldhockey|hockey\s+sur\s+gazon|low\s+bow|pro\s+bow|late\s+bow|ultra\s+low\s+bow|mid\s+bow|grays|osaka|kookaburra|tk\s+hockey|gryphon|malik|mercian|indian\s+maharadja|brabo|princess\s+hockey|y1\s+hockey|floorball|unihockey|innebandy|salibandy|salming\s+mtrx\w*|mtrxz?\d+|fat\s+pipe|oxdog|unihoc|lacrosse|ringette|broomball|sledge\s+hockey|sled\s+hockey|curling|skateboards?|longboards?|scooters?|speed\s+skates?|short\s+track|long\s+track|klapschaats|noren|tennis|padel|pickleball|badminton|squash|baseball|softball|golf|skis?|skiing|snowboards?|soccer|football|rugby|cricket)\b/.test(combined) ||
    /\b(inline\s+hockey|roller\s+hockey|figure\s+rollers?|field\s+hockey|floorball|ball\s+hockey|street\s+hockey|lacrosse)\b/.test(tagsNorm)
  ) {
    return { excluded: true, reason: 'off_ice_sport' };
  }

  // 5. Used, Refurbished, Repaired, Demo, Pro Stock, Custom Configurators / Quick Turn / MyBauer & Team Multi-Packs
  if (
    /\b(refurbished|repaired|shaft\s+repair|blade\s+repair|integral\s+hockey|stick\s+fix|used|pre[\s-]*owned|second[\s-]*hand|2nd\s+hand|consignment|demo\s+samples?|sales\s+samples?|sample\s+stock|demo\s+sticks?|demo\s+skates?|as[\s-]*is|blemish|blemished|factory\s+second|b[\s-]*grade|pro[\s-]*stock|pro\s+returns?|game[\s-]*used|team\s+stock|dressed\s+as|wrapped\s+as|mystery\s+packs?|mystery\s+sticks?|mystery\s+box|blind\s+bags?|grab\s+bags?|random\s+sticks?|customizers?|full\s+custom|pro\s+custom|custom\s+pro|mybauer|my\s+bauer|bauer\s+custom\b|total\s+custom|elite\s+custom|custom\s+player|custom\s+goalie|custom\s+hockey|custom\s+skates?|custom\s+sticks?|skates?[\s-]+custom|sticks?[\s-]+custom|whiteout\s+custom|custom\s+red|custom\s+blue|custom\s+black|quick[\s-]*turn|team\s+max|custom\s+moulds?|custom\s+molds?|custom\s+orders?|min\.?\s*\d+\b|[2-9]\s*-\s*pack|[2-9]\s+pack|pack\s+of\s+[2-9]|bundles?|combo\s+sets?|starter\s+kits?|starter\s+sets?)\b/.test(combined) ||
    /\bcustom\s+(?:player\s+|hockey\s+)?(?:sticks?|skates?)\b/.test(typeNorm) ||
    /\b(used|refurbished|repaired|pro\s+stock\s+sticks?|game\s+used)\b/.test(tagsNorm)
  ) {
    return { excluded: true, reason: 'used_repaired_prostock_custom_or_bundle' };
  }

  return { excluded: false, reason: null };
}

/**
 * Detects canonical brand from raw Shopify listing + store metadata.
 * On multi-brand retailers, explicit brand names in the product title ALWAYS override distributor vendor names!
 */
export function detectBrand(raw, store) {
  const titleNorm = foldAccents(raw.title || '').toLowerCase();
  const vendorNorm = foldAccents(raw.vendor || '').toLowerCase().replace(/^brand_/, '').trim();
  const vendorIsRetailer = !vendorNorm || RETAILER_VENDORS.has(vendorNorm);

  const matchInText = (text, allowVendorOnly = false) => {
    if (!text) return null;
    for (const b of BRAND_DEFINITIONS) {
      const aliases = allowVendorOnly && b.vendorOnlyAliases
        ? [...b.aliases, ...b.vendorOnlyAliases]
        : b.aliases;
      for (const alias of aliases) {
        const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?=[^a-z0-9]|$)`, 'i');
        if (re.test(text)) return b;
      }
    }
    return null;
  };

  const titleBrand = matchInText(titleNorm, false);

  if (store?.type === 'brand' && store.brand) {
    const storeBrandDef = BRAND_BY_NAME.get(store.brand.toLowerCase()) || {
      name: store.brand,
      slug: slugify(store.brand),
      figureCore: false,
      aliases: [store.brand.toLowerCase()]
    };
    const vendorGuest = vendorNorm && vendorNorm !== storeBrandDef.name.toLowerCase() ? matchInText(vendorNorm, false) : null;
    if (vendorGuest && vendorGuest.slug !== storeBrandDef.slug) return vendorGuest;
    if (titleBrand && titleBrand.slug !== storeBrandDef.slug && /\b(bauer|ccm|warrior|true|sherwood|winnwell|jackson|riedell|edea|risport)\b/i.test(titleNorm)) {
      return titleBrand;
    }
    return storeBrandDef;
  }

  // On multi-brand retailers, explicit brand in product title wins over distributor vendor (e.g. "CCM Hockey AB" on Jackson Elle, "Jerry's" on Edea)
  if (titleBrand) return titleBrand;

  const vendorBrand = matchInText(vendorNorm, true);
  if (vendorBrand) return vendorBrand;

  if (vendorNorm && !vendorIsRetailer && vendorNorm.length >= 2 && vendorNorm.length <= 32) {
    const cleanName = String(raw.vendor).replace(/^brand_/i, '').trim();
    return { name: cleanName, slug: slugify(cleanName), figureCore: false, aliases: [vendorNorm] };
  }

  return { name: 'Other', slug: 'other', figureCore: false, aliases: [] };
}

/**
 * Classifies a valid listing into one of the 5 TwigScout categories, or returns null if outside scope.
 */
export function detectCategory(raw, brand) {
  const titleNorm = foldAccents(cleanInlineTitle(raw.title)).toLowerCase();
  const handleNorm = foldAccents(String(raw.handle || '')).toLowerCase().replace(/-/g, ' ');
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase();
  const tagsNorm = foldAccents((raw.tags || []).join(' | ')).toLowerCase();
  const combined = `${titleNorm} | ${handleNorm} | ${typeNorm}`;

  const stickNounRe = /\b(sticks?|twigs?|batons?|crosses?|eishockeyschlager|torwartschlager|goalieschlager|schlager|ishockeyklubbor|ishockeyklubba|hockeyklubbor|hockeyklubba|malvaktsklubba|klubba|klubbor|ishockeystav|malmandsstav|jaakiekkomaila|maila|mailat|ijshockeysticks?|hockeysticks?|keeperssticks?)\b/;
  const skateNounRe = /\b(skates?|patins?|eishockeyschlittschuhe?|torwartschlittschuhe?|goalieschlittschuhe?|eiskunstlaufschlittschuhe?|freizeitschlittschuhe?|schlittschuhe?|eislaufschuhe?|ishockeyskridskor|hockeyskridskor|malvaktsskridskor|konstakningsskridskor|fritidsskridskor|skridskor|ishockeyskojter|kunstskojter|skojter|jaakiekkoluistimet|taitoluistimet|retkiluistimet|luistimet|ijshockeyschaatsen|ijshockeyschaats|keepersschaatsen|kunstschaatsen|kunstschaats|recreatieschaatsen|ijsschaatsen|schaatsen|softskate)\b/;

  let isStick = stickNounRe.test(combined);
  let isSkate = skateNounRe.test(combined) || (Boolean(brand?.figureCore) && /\b(boots?|bottines?|stovler?)\b/.test(combined));

  if (!isStick && !isSkate) {
    const varText = foldAccents(
      (raw.variants || []).map((v) => [v?.title, v?.option1, v?.option2, v?.option3].filter(Boolean).join(' ')).join(' | ')
    ).toLowerCase();
    if (stickNounRe.test(tagsNorm) || (/\b\d{2,3}\s*flex\b/.test(varText) && /\b(p92|p29|p28|p88|p90tm|w03|w28|w88|tc2|tc4|pp26|pp28|pp88)\b/.test(varText))) {
      isStick = true;
    } else if (skateNounRe.test(tagsNorm) || /\bfit\s*[123]\b/.test(varText)) {
      isSkate = true;
    }
  }

  if (!isStick && !isSkate) return null;

  if (isStick && isSkate) {
    if (stickNounRe.test(titleNorm) && !skateNounRe.test(titleNorm)) isSkate = false;
    else if (skateNounRe.test(titleNorm) && !stickNounRe.test(titleNorm)) isStick = false;
    else if (stickNounRe.test(typeNorm)) isSkate = false;
    else isStick = false;
  }

  const goalieRe = /\b(goalie|goaltender|goal\s+sticks?|goal\s+skates?|gardien|torwart|torwartschlager|goalieschlager|torwartschlittschuhe?|goalieschlittschuhe?|malvakt|malvaktsklubba|malvaktsskridskor|malmandsstav|maalivahdin|keepers|keepersstick|keepersschaatsen|konekt|hf2|hf3|eflex|e-flex|axis\s+(?:pro|xf|\d)|ritual\s+[vmc]\d*|gsx\s+goal)\b/;

  if (isStick) {
    const varText = foldAccents((raw.variants || []).map((v) => v?.title || '').join(' ')).toLowerCase();
    const hasGoaliePaddleVar = /\b(full\s*right)\b/.test(varText) && /\b(2[1-7](?:\.5)?)\s*(?:"|in|po)\b/.test(varText);
    if (goalieRe.test(combined) || hasGoaliePaddleVar) {
      return 'goalie-sticks';
    }
    return 'hockey-sticks';
  }

  if (goalieRe.test(combined) || (/\btf[79]\b/.test(titleNorm) && /\bgoal/.test(`${combined} | ${tagsNorm}`))) {
    return 'goalie-skates';
  }

  const figureOrRecRe = /\b(figure|artistic|artistiques?|freestyle|ice\s+dance|synchronized|eiskunstlauf|eiskunstlaufschlittschuhe?|kunstschaats(?:en)?|kunstskojter|konstakning|taitoluistimet|recreational|leisure|lifestyle|comfort\s+skates?|pond\s+skates?|loisir|recreatifs?|freizeitschlittschuhe?|eislaufschuhe?|recreatieschaatsen|fritidsskridskor|retkiluistimet|softec|softskate|colorado|whistler|expedition|trembleur|chamonix|glacier|starlight|alaska|yukon)\b/;
  if (brand?.figureCore || figureOrRecRe.test(combined)) {
    return 'ice-skates';
  }

  return 'hockey-skates';
}

/**
 * Parses shooting hand ('Left' | 'Right') for player hockey sticks.
 */
export function parsePlayerHand(text, isDedicatedHandOption = false) {
  if (!text) return '';
  const norm = foldAccents(text).toLowerCase().trim();
  if (/\b(left|lhs|lh|lht|gauche|gch|links|linkshand|vanster|venstre|vasen)\b/.test(norm)) return 'Left';
  if (/\b(right|rhs|rh|rht|droite|drt|rechts|rechtshand|hoger|hojre|oikea)\b/.test(norm)) return 'Right';
  if (isDedicatedHandOption) {
    if (/^(l|g)$/i.test(norm)) return 'Left';
    if (/^(r|d)$/i.test(norm)) return 'Right';
  }
  const slashTokens = norm.split(/[\s/|,-]+/).filter(Boolean);
  if (slashTokens.includes('l') && !slashTokens.includes('r') && !/\b(s|m|xl|xxl)\b/.test(norm)) return 'Left';
  if (slashTokens.includes('r') && !slashTokens.includes('l') && !/\b(proto|pro)\b/.test(norm)) return 'Right';
  return '';
}

/**
 * Parses flex ('85 Flex', '77 Flex', etc.) for player hockey sticks.
 */
export function parseStickFlex(text, isDedicatedFlexOption = false) {
  if (!text) return '';
  const norm = foldAccents(text).toLowerCase().trim();

  const explicit = norm.match(/\b(\d{2,3})\s*(?:flex|flx)\b/) || norm.match(/\b(?:flex|flx)\s*[:.-]?\s*(\d{2,3})\b/) || norm.match(/\b(\d{2,3})f\b/);
  if (explicit) {
    const n = Number(explicit[1]);
    if (VALID_FLEX_NUMS.has(n)) return `${n} Flex`;
  }

  if (isDedicatedFlexOption) {
    const numMatch = norm.match(/\b(\d{2,3})\b/);
    if (numMatch && VALID_FLEX_NUMS.has(Number(numMatch[1]))) {
      return `${Number(numMatch[1])} Flex`;
    }
  }

  const stripped = norm
    .replace(/\b\d{2}(?:\.\d)?\s*(?:"|''|in(?:ch(?:es)?)?|po|cm)\b/g, ' ')
    .replace(/\b(?:pp|ps|tc|mc|pm|p|w|t|m|h)\d{2,3}[a-z]*\b/g, ' ');

  const tokens = stripped.split(/[\s/|(),:-]+/).filter(Boolean);
  for (const tok of tokens) {
    if (/^\d{2,3}$/.test(tok)) {
      const n = Number(tok);
      if (VALID_FLEX_NUMS.has(n)) return `${n} Flex`;
    }
  }
  return '';
}

/**
 * Parses blade curve ('P92 / P29', 'P28', 'P88', 'P90TM', or uppercase raw code) for player sticks.
 */
export function parseStickCurve(text) {
  if (!text) return '';
  const norm = foldAccents(text).toUpperCase();

  if (/\b(P90TM|P90T|W90TM|M03|T90TM|T90T|PP90MX|PP90TM|PP90T)\b/.test(norm)) return 'P90TM';
  if (/\b(P92M|P29M|W03M|TC2M)\b/.test(norm)) return 'P92M';
  if (/\b(P28M|W28M|T28M|M28)\b/.test(norm)) return 'P28M';
  if (/\b(P28G)\b/.test(norm)) return 'P28G';
  if (/\b(P88M|W88M|M88)\b/.test(norm)) return 'P88M';

  if (/\b(P92|P29|W03|TC2|T92|PP92|PP26|PS119|BG92|H92|SAKIC|CROSBY|MATTHEWS)\b/.test(norm)) return 'P92 / P29';
  if (/\b(P28|W28|TC4|T28|PP28|PS155|BG28|H28|MCDAVID|EICHEL|GIROUX)\b/.test(norm)) return 'P28';
  if (/\b(P88|W88|MC\b|T88|TC3|PP88|PS141|BG88|H88|KANE|OVECHKIN)\b/.test(norm)) return 'P88';

  if (/\b(PM9|W01|PP09|MC2|STAMKOS|MODANO)\b/.test(norm)) return 'PM9';
  if (/\b(P91A?|W05|PP05|TC5|STAAL)\b/.test(norm)) return 'P91A';
  if (/\b(P02|W02|LIDSTROM)\b/.test(norm)) return 'P02';
  if (/\b(P14)\b/.test(norm)) return 'P14';
  if (/\b(W71|P71)\b/.test(norm)) return 'W71';
  if (/\b(W16)\b/.test(norm)) return 'W16';

  const genericCode = norm.match(/\b(PP\d{2}[A-Z]*|PS\d{3}|TC\d(?:\.\d)?[A-Z]*|P\d{2}[A-Z]{0,2}|W\d{2}[A-Z]{0,2})\b/);
  if (genericCode) return genericCode[1];
  return '';
}

/**
 * Parses goalie stick hand ('Regular' | 'Full Right').
 */
export function parseGoalieHand(text, isDedicatedHandOption = false) {
  if (!text) return '';
  const norm = foldAccents(text).toLowerCase().trim();
  if (/\b(full\s*right|f\/r|right\s+catch|fausse\s+main|rechtsfanger)\b/.test(norm) || /\bfr\b/.test(norm)) {
    return 'Full Right';
  }
  if (/\b(regular|reg|left\s+catch|regulier|normal)\b/.test(norm)) {
    return 'Regular';
  }
  if (isDedicatedHandOption) {
    if (/\b(left|lhs|gauche|links)\b/.test(norm) || norm === 'l') return 'Regular';
    if (/\b(right|rhs|droite|rechts)\b/.test(norm) || norm === 'r') return 'Full Right';
  }
  return '';
}

/**
 * Parses goalie stick paddle height ('18"' .. '28"').
 */
export function parseGoaliePaddle(text, isDedicatedPaddleOption = false) {
  if (!text) return '';
  const norm = foldAccents(text).toLowerCase().trim();

  const explicit = norm.match(/\b(1[89]|2[0-8](?:\.5)?)\s*(?:"|''|in(?:ch(?:es)?)?|po|pouces?|zoll)\b/)
    || norm.match(/\bpaddle\s*[:.-]?\s*(1[89]|2[0-8](?:\.5)?)\b/);
  if (explicit) return `${explicit[1]}"`;

  if (isDedicatedPaddleOption) {
    const m = norm.match(/\b(1[89]|2[0-8](?:\.5)?)\b/);
    if (m) return `${m[1]}"`;
  }

  const tokens = norm.split(/[\s/|(),:-]+/).filter(Boolean);
  for (const tok of tokens) {
    const m = tok.match(/^(?:p|s)?(1[89]|2[0-8](?:\.5)?)$/);
    if (m) return `${m[1]}"`;
  }
  return '';
}

/**
 * Parses skate volume/width fit ('Fit 1' | 'Fit 2' | 'Fit 3' | 'Regular (D)' | 'Wide (EE)' | 'Tapered').
 */
export function parseSkateFit(text, isDedicatedFitOption = false) {
  if (!text) return '';
  const norm = foldAccents(text).toLowerCase().trim();
  if (!norm || norm === 'default title') return '';

  if (/\bfit\s*1\b/.test(norm)) return 'Fit 1';
  if (/\bfit\s*2\b/.test(norm)) return 'Fit 2';
  if (/\bfit\s*3\b/.test(norm)) return 'Fit 3';
  if (/\b(tapered|narrow)\b/.test(norm)) return 'Tapered';
  if (/\b(wide|2e|ee|eee|3e|extra\s+wide)\b/.test(norm) || /\bwi\s*[:.-]?\s*(?:w|ee|2e)\b/.test(norm)) return 'Wide (EE)';
  if (/\b\d{1,2}(?:\.[05])?\s*(?:ee|2e|w)\b/.test(norm)) return 'Wide (EE)';
  if (/\b\d{1,2}(?:\.[05])?\s*(?:d|r)\b/.test(norm) || /\bwi\s*[:.-]?\s*(?:r|d|c|b|m)\b/.test(norm)) return 'Regular (D)';

  if (isDedicatedFitOption) {
    const cleanOpt = norm.replace(/^wi\s*[:.-]?\s*/, '');
    if (/^(w|ee|2e|eee|3e)$/i.test(cleanOpt)) return 'Wide (EE)';
    if (/^(d|r|m|b|c|regular|reg|standard|medium|med)$/i.test(cleanOpt)) return 'Regular (D)';
  }
  if (/\b(regular\s+width|regular\s+fit|comfort\s+width|width\s*:\s*d|width\s*:\s*r)\b/.test(norm)) return 'Regular (D)';

  const slashParts = norm.split(/\s*[/|]\s*/).map((s) => s.trim());
  for (const part of slashParts) {
    if (/^(ee|2e|wide)$/i.test(part)) return 'Wide (EE)';
    if (/^(d|r|b|c|m|regular)$/i.test(part)) return 'Regular (D)';
  }
  return '';
}

/**
 * Parses exact skate size ('7.0', '7.5', '8.0', '8.5', '1.0'..'6.5', 'Y8'..'Y13.5', or Mondo '240').
 * Carefully strips 'Fit 1/2/3', shoe size equivalents, and EU size annotations first!
 */
export function parseSkateSize(text, ageGroup = '', isDedicatedSizeOption = false, isEuroCmOption = false) {
  if (!text) return '';
  let norm = foldAccents(text).toLowerCase().trim();
  if (!norm || norm === 'default title') return '';

  // Youth explicit prefix/suffix: Y8, Y10, Y12.5, 12Y, 13.5Y, YTH 11, Youth 12, Box Y11
  const boxMatch = norm.match(/\bbox\s*(y)?\s*(1[0-5]|[1-9])(\.[05])?\b/);
  if (boxMatch) {
    if (boxMatch[1] || (ageGroup === 'youth' && Number(boxMatch[2]) >= 6 && Number(boxMatch[2]) <= 13)) {
      return `Y${boxMatch[2]}${boxMatch[3] === '.5' ? '.5' : ''}`;
    }
    return `${Number(boxMatch[2])}${boxMatch[3] === '.5' ? '.5' : '.0'}`;
  }

  const youthExplicit = norm.match(/\b(?:y|yth|youth|toddler)(?:\s+size)?[\s:-]*([6-9]|1[0-3])(\.5|\.0)?\b/)
    || norm.match(/\b([6-9]|1[0-3])(\.5|\.0)?[\s-]*(?:y|yth)\b/);
  if (youthExplicit) {
    const half = youthExplicit[2] === '.5' ? '.5' : '';
    return `Y${youthExplicit[1]}${half}`;
  }

  // Edea / Risport Euro CM option (e.g. "24.0", "24", "20.5" in "Euro Boot Size" -> Mondo "240", "205")
  if (isEuroCmOption) {
    const cmMatch = norm.match(/\b(1[89]|2\d|3[01])(?:\.(0|5))?\b/);
    if (cmMatch) {
      const base = Number(cmMatch[1]) * 10 + (cmMatch[2] === '5' ? 5 : 0);
      return String(base);
    }
  }

  // Strip Fit 1/2/3, Shoe size equivalents, UK/EU secondary conversions, and inner CM notes
  norm = norm
    .replace(/\bfit\s*[123]\b/g, ' ')
    .replace(/\(.*?(?:shoe|delivery|special\s+order|us\s+\d|uk\s+\d|eur?\s*\d).*?\)/g, ' ')
    .replace(/\b(?:shoe|us\s*shoe|womens?\s*shoe)\s*(?:size)?\s*[:.-]?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\b/g, ' ')
    .replace(/\b(?:uk|eu|eur|e)\s*[:.-]?\s*[234]\d(?:\.\d+|\/\d+)?\b/g, ' ')
    .replace(/\binner\s*\d+(?:\.\d+)?\s*cm\b/g, ' ');

  // Match North American skate sizes 1.0 - 15.0 (including Sz:5, US4.0, Size-9.0, 8.5D, 8.5EE)
  const sizeRe = /(?:^|[\s/|(),:-])(?:(?:girls?|boys?|womens?|mens?)\s+)?(?:size\s*[:.-]?\s*|sz\s*[:.-]?\s*|us\s*|sr\s*|int\s*|jr\s*)?(1[0-5]|[1-9])(\.[05])?(?:\s*(?:d|ee|2e|eee|r|w|regular|wide|girls?|boys?|womens?|mens?|jr|sr|int))?(?=$|[\s/|(),:-])/g;
  let m;
  while ((m = sizeRe.exec(norm)) !== null) {
    const whole = Number(m[1]);
    const half = m[2] === '.5' ? '.5' : '.0';
    if (ageGroup === 'youth' && whole >= 6 && whole <= 13) {
      return `Y${whole}${m[2] === '.5' ? '.5' : ''}`;
    }
    return `${whole}${half}`;
  }

  // Edea / Risport Mondo sizing (185 .. 310 in 5mm steps, including Sz:240)
  if (isDedicatedSizeOption || /\b(?:sz\s*[:.-]?\s*)?(19[05]|2\d[05]|30[05]|310)\b/.test(norm)) {
    const mondo = norm.match(/\b(?:sz\s*[:.-]?\s*)?(19[05]|2\d[05]|30[05]|310)\b/);
    if (mondo) return mondo[1];
  }

  return '';
}

/**
 * Checks if the product TITLE contains a SINGLE unambiguous age division.
 * Returns 'senior' | 'intermediate' | 'junior' | 'youth', or null if omitted or multi-age (e.g. "SR/INT/JR", "WOMEN'S/GIRLS").
 */
export function detectTitleSingleAge(raw, category) {
  const titleNorm = foldAccents(cleanInlineTitle(raw.title)).toLowerCase();

  // Multi-age slash combinations in title -> MUST split variant-by-variant!
  if (
    /\b(sr|senior|int|intermediate|inermediate|jr|junior|yth|youth)\s*[/&-]\s*(sr|senior|int|intermediate|inermediate|jr|junior|yth|youth)\b/.test(titleNorm) ||
    /\b(women'?s?|men'?s?|ladies|adults?|misses)\s*[/&-]\s*(girls?|boys?|youth|jr|junior|kids?|misses)\b/.test(titleNorm)
  ) {
    return null;
  }

  const hits = new Set();
  if (/\b(youth|yth|yt|yht|toddler|bambini|tyke|mite)\b/.test(titleNorm)) hits.add('youth');
  if (/\b(kids?|child|children|kinder|enfants?)\b/.test(titleNorm)) hits.add(category === 'ice-skates' ? 'junior' : 'youth');
  if (/\b(junior|jr|jnr|jugend|boys?|girls?)\b/.test(titleNorm)) hits.add('junior');
  if (/\b(intermediate|inermediate|intermediaire|int|intr)\b/.test(titleNorm)) hits.add('intermediate');
  if (/\b(senior|sr|snr|adult|adults|adulte|erwachsene)\b/.test(titleNorm)) {
    hits.add('senior');
  }
  // On hockey gear, Men's/Women's in title means adult Senior; on figure/ice skates, "Women's" (= White) listings often carry Junior 1.0-3.5 sizes too!
  if (category !== 'ice-skates' && /\b(men'?s?|herren|herre|women'?s?|ladies|damen|dame|femmes?)\b/.test(titleNorm)) {
    hits.add('senior');
  }

  if (hits.size === 1) return [...hits][0];
  return null;
}

/**
 * Determines the exact ageGroup ('youth' | 'junior' | 'intermediate' | 'senior') for an individual variant
 * when the product title has no single explicit age (e.g. Willies, HockeyGearEU, HockeyStation, JacksonSkate).
 */
export function detectVariantAgeGroup(v, raw, category, dim1, dim2) {
  const fullVarNorm = foldAccents([v?.title, v?.option1, v?.option2, v?.option3].filter(Boolean).join(' / ')).toLowerCase();

  // 1. Explicit age marker in variant options/title
  if (
    /\b(youth|yth|yt|toddler)\b/.test(fullVarNorm) ||
    /\b(?:[6-9]|1[0-3])(?:\.[05])?\s*y\b/.test(fullVarNorm) ||
    /\by\s*(?:[6-9]|1[0-3])(?:\.[05])?\b/.test(fullVarNorm)
  ) {
    return 'youth';
  }
  if (/\b(junior|jr|jnr|boys?|girls?)\b/.test(fullVarNorm)) {
    return 'junior';
  }
  if (/\b(intermediate|inermediate|intermediaire|int|intr)\b/.test(fullVarNorm)) {
    return 'intermediate';
  }
  if (/\b(senior|sr|snr|adult|adults)\b/.test(fullVarNorm)) {
    return 'senior';
  }
  if (category !== 'ice-skates' && /\b(men'?s?|women'?s?|ladies)\b/.test(fullVarNorm)) {
    return 'senior';
  }

  // 2. Numeric skate size / stick flex / goalie paddle rules
  if (category === 'hockey-skates' || category === 'goalie-skates') {
    if (dim1 && dim1.startsWith('Y')) return 'youth';
    const sz = parseFloat(dim1);
    if (Number.isFinite(sz)) {
      if (sz >= 1.0 && sz <= 3.5) return 'junior';
      if (sz >= 4.0 && sz <= 6.5) return 'intermediate';
      if (sz >= 7.0 && sz <= 15.0) return 'senior';
    }
  } else if (category === 'ice-skates') {
    if (dim1 && dim1.startsWith('Y')) return 'youth';
    const sz = parseFloat(dim1);
    if (Number.isFinite(sz)) {
      if (sz >= 180) return sz <= 225 ? 'junior' : 'senior';
      if (sz >= 1.0 && sz <= 3.5) return 'junior';
      if (sz >= 4.0) return 'senior';
    }
  } else if (category === 'hockey-sticks') {
    const flx = parseInt(dim2, 10);
    if (Number.isFinite(flx)) {
      if (flx <= 32) return 'youth';
      if (flx >= 35 && flx <= 52) return 'junior';
      if (flx >= 55 && flx <= 67) return 'intermediate';
      if (flx >= 70) return 'senior';
    }
  } else if (category === 'goalie-sticks') {
    const pad = parseFloat(dim2);
    if (Number.isFinite(pad)) {
      if (pad <= 20.5) return 'youth';
      if (pad <= 22.5) return 'junior';
      if (pad <= 24) return 'intermediate';
      return 'senior';
    }
  }

  // 3. Fallback to unambiguous single age in handle or tags
  const handleNorm = foldAccents(String(raw.handle || '')).toLowerCase().replace(/-/g, ' ');
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase();
  const tagsNorm = foldAccents((raw.tags || []).join(' | ')).toLowerCase();
  const metaText = `${handleNorm} | ${typeNorm} | ${tagsNorm}`;
  const metaHits = new Set();
  if (/\b(youth|yth)\b/.test(metaText)) metaHits.add('youth');
  if (/\b(junior|jr)\b/.test(metaText)) metaHits.add('junior');
  if (/\b(intermediate|inermediate|intermediaire|\bint\b)\b/.test(metaText)) metaHits.add('intermediate');
  if (/\b(senior|sr|adult)\b/.test(metaText)) metaHits.add('senior');
  if (metaHits.size === 1) return [...metaHits][0];

  return 'senior';
}

/**
 * Infers stick kick point ('low' | 'mid' | 'hybrid' | null) for player hockey sticks.
 */
export function detectKickPoint(category, modelTokens, bodyText = '') {
  if (category !== 'hockey-sticks') return null;
  const set = new Set(modelTokens);
  const body = foldAccents(bodyText).toLowerCase();

  if (['vapor', 'hyperlite', 'flylite', 'twitch', 'ag5nt', 'ribcor', 'trigger', 'covert', 'qr6', 'qr5', 'qre', 'rekker', 'morph'].some((t) => set.has(t))) {
    return 'low';
  }
  if (['supreme', 'mach', 'ultrasonic', 'shadow', 'm50', 'm40', 'm30', 'm5', 'm4', 'm3', 'tacks', 'asv', 'as6', 'xf', 'nexus', 'sync', 'tracer', 'e5', 'e4', 'hzrdus', 'novium'].some((t) => set.has(t))) {
    return 'mid';
  }
  if (['jetspeed', 'ft8', 'ft7', 'ft6', 'ft5', 'ghost', 'proto-r', 'proto', 'proto2', 'alpha', 'lx2', 'lx', 'catalyst', 'code', 'tmp', 'encrypt'].some((t) => set.has(t))) {
    return 'hybrid';
  }
  if (/\blow[\s-]*kick\b/.test(body)) return 'low';
  if (/\bhybrid[\s-]*kick\b/.test(body)) return 'hybrid';
  if (/\bmid[\s-]*kick\b/.test(body)) return 'mid';
  return null;
}

/**
 * Extracts canonical sorted model tokens (for mergeKey) and natural ordered tokens (for clean SEO slugs).
 */
export function extractModelSignature(rawTitle, brand, category) {
  const foldedRaw = foldAccents(rawTitle || '');
  const isSkateCat = category === 'hockey-skates' || category === 'goalie-skates' || category === 'ice-skates';

  // Protect Limited Edition "LE" on skates BEFORE lowercasing so French stopword "le" never strips "FlyLite LE"!
  let preText = foldedRaw.replace(/\blimited\s+edition\b/gi, ' leedition ');
  if (isSkateCat) {
    preText = preText.replace(/\bLE\b/g, ' leedition ');
    if (!/\b(patins?|batons?)\b/i.test(preText)) {
      preText = preText.replace(/\ble\b/gi, ' leedition ');
    }
  }

  let text = preText.toLowerCase();

  // Strip boot-only modifiers first
  text = text.replace(BOOT_ONLY_REGEX, ' ');

  // Protect compound model phrases
  for (const [phrase, token] of PROTECTED_MODEL_PHRASES) {
    if (text.includes(phrase)) {
      text = text.replaceAll(phrase, ` ${token} `);
    }
  }

  // Preserve "+" on pro tiers (e.g. Warrior Ritual V3 Pro+ -> pro-plus, E+ -> e-plus) while stripping "+1/4" blade extensions first
  text = text
    .replace(/[+\s]*\b1\/[248]\b/g, ' ')
    .replace(/([a-z0-9])\+(?=[^a-z0-9]|$)/gi, '$1-plus');

  // Strip mounted figure/recreational blade descriptions & Jackson internal catalog tags
  text = text
    .replace(/\b(?:with|w\/|med)\s+(?:ultima\s+)?(?:mark\s+(?:i|ii|iv|[124])|mirage|aspire(?:\s+xp)?|rotation|hockey)\s*(?:blades?|klinge)?\b/gi, ' ')
    .replace(/\bmark\s+(?:i|ii|iv)\b/gi, ' ')
    .replace(/\b(?:light|medium|firm)\s+support\b/gi, ' ')
    .replace(/\b3250\/51\b/g, ' ')
    .replace(/\bjc(200|500|552)\b/gi, 'classic $1')
    .replace(/\b(?:1490|1491|1290|1790|1791|1793)\b/g, ' ')
    .replace(/\b(?:ja|js|dj|fs)\d{3,4}[a-z]*\b/gi, ' ')
    .replace(/\b(?:ja|js|dj|usfs)\b/gi, ' ');

  // Normalize key hockey model codes consistently across stores
  text = text
    .replace(/\bhyp2rlite\b/g, 'hyperlite 2')
    .replace(/\bhyperlite2\b|\bhyperlite[\s-]+2\b/g, 'hyperlite 2')
    .replace(/\bproto[\s-]+r\b/g, 'proto-r')
    .replace(/\bas[\s-]+v\b/g, 'asv')
    .replace(/\bas[\s-]+6\b/g, 'as6')
    .replace(/\bft[\s-]+([56789])\b/g, 'ft$1')
    .replace(/\bft[\s-]+(6\d0|7\d0|8\d0)\b/g, 'ft$1')
    .replace(/\bxf[\s-]+(70|80|90)\b/g, 'xf$1')
    .replace(/\beflex\b|\be[\s-]+flex\b/g, 'eflex')
    .replace(/\blx[\s-]+2\b/g, 'lx2')
    .replace(/\bqr[\s-]+([56])\b/g, 'qr$1')
    .replace(/\btf[\s-]+([79])\b/g, 'tf$1')
    // Strip seasonal catalog codes (S23, S24, S25, S26) and trailing release years (2024..2027)
    .replace(/\bs2[2-7]\b/g, ' ')
    .replace(/\b202[4-8]\b/g, ' ');

  // Keep "womens" distinction ONLY on hockey gear where dedicated women's models exist (on figure/ice skates, women's/men's/girls/boys share the model)
  if (category === 'ice-skates') {
    text = text.replace(/\b(women'?s?|ladies|damen|dame|femmes?|girls?|boys?|men'?s?|herren|herre)\b/g, ' ');
  } else {
    text = text.replace(/\b(women'?s?|ladies|damen|dame|femmes?)\b/g, 'womens');
  }

  // Remove brand aliases (EXCEPT keep 'softec' as a model token for Jackson Ultima Softec skates!)
  const allBrandAliases = [...(brand.aliases || []), ...(brand.vendorOnlyAliases || [])];
  for (const alias of allBrandAliases) {
    if (alias === 'pro blackout' && text.includes('problackout')) continue;
    if (alias === 'softec') continue;
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?=[^a-z0-9]|$)`, 'gi');
    text = text.replace(re, ' ');
  }

  // Strip inline variant specs (German hockeyone.de, single-spec listings, flex ranges, curve codes, hands, paddle lengths, sizes)
  if (category === 'hockey-sticks') {
    text = text
      .replace(/\b(?:flex|flx)\s*\d{2,3}(?:\s*[,/-]\s*\d{2,3})*\b/gi, ' ')
      .replace(/\b\d{2,3}(?:\s*-\s*\d{2,3})?\s*(?:flex|flx)\b/gi, ' ')
      .replace(/\b(?:pp?\d{2}[a-z]*|w\d{2}[a-z]*|tc\d[a-z]*|pm9|p91a?)\b/gi, ' ')
      .replace(/\b(?:left|right|lhs|rhs|gauche|droite|links|rechts)(?:\s+hand)?\b/gi, ' ')
      .replace(/\b[56]\d(?:\.\d)?\s*(?:"|''|in(?:ch)?|po)\b/gi, ' ');
  } else if (category === 'goalie-sticks') {
    text = text
      .replace(/\b(?:full\s+right|regular\s+hand|left|right|links|rechts|gauche|droite)\b/gi, ' ')
      .replace(/\b(?:pp?\d{2}[a-z]*|w\d{2}[a-z]*|tc\d[a-z]*)\b/gi, ' ')
      .replace(/\bgrosse\s*\d{2}(?:\.5)?\b/gi, ' ')
      .replace(/\b(?:1[89]|2[0-8]|3[0-6])(?:\.5)?\s*(?:"|''|in(?:ch)?|po|zoll)\b/gi, ' ');
  } else {
    text = text
      .replace(/\bfit\s*[123]\b/gi, ' ')
      .replace(/\bgrosse\s*\d{1,2}(?:[.,]\d)?(?:\s*-\s*\d{1,2}(?:[.,]\d)?)?\b/gi, ' ')
      .replace(/\bsize\s+(?:y?\d{1,2}(?:\.[05])?)\b/gi, ' ')
      .replace(/\b(?:width\s+)?(?:ee|2e)\b/gi, ' ');
  }

  // Strip generic color descriptors (EN, FR, DE, NL, DA)
  for (const col of COLOR_WORDS_TO_STRIP) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(col)}(?=[^a-z0-9]|$)`, 'gi');
    text = text.replace(re, ' ');
  }

  const rawTokens = text
    .replace(/[^a-z0-9.-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter(Boolean)
    .map((t) => (t === 'leedition' ? 'le' : t));

  const filtered = [];
  for (const tok of rawTokens) {
    if (tok !== 'le' && GENERIC_MODEL_STOPWORDS.has(tok)) continue;
    if (tok === 'problackout' && brand.slug === 'pro-blackout') continue;
    if (tok === 'allblack' && brand.slug === 'all-black') continue;
    if (tok.length === 1 && !/[0-9xvm]/i.test(tok)) continue;
    filtered.push(tok);
  }

  const seenNatural = new Set();
  const naturalUnique = [];
  for (const tok of filtered) {
    if (!seenNatural.has(tok)) {
      seenNatural.add(tok);
      naturalUnique.push(tok);
    }
  }
  let naturalOrdered = canonicalizeHockeyTokens(brand.slug, naturalUnique, category);
  let uniqueSorted = [...naturalOrdered].sort();

  if (uniqueSorted.length === 0) {
    const fallbackTok = brand.slug === 'pro-blackout' ? 'original' : 'core';
    uniqueSorted = [fallbackTok];
    naturalOrdered = [fallbackTok];
  }
  uniqueSorted._natural = naturalOrdered;
  return uniqueSorted;
}

function canonicalizeHockeyTokens(brandSlug, tokens, category) {
  let list = [...tokens];
  const set = new Set(list);

  if (brandSlug === 'bauer') {
    if (set.has('proto-r')) list = list.filter((t) => t !== 'nexus');
    else if (set.has('ag5nt') || set.has('twitch')) list = list.filter((t) => t !== 'vapor');
    else if ((set.has('hyperlite') || set.has('flylite')) && !set.has('vapor')) {
      list = ['vapor', ...list];
    } else if ((set.has('shadow') || set.has('mach') || set.has('ultrasonic')) && !set.has('supreme')) {
      list = ['supreme', ...list];
    }
  }

  if (brandSlug === 'ccm') {
    if (set.has('trigger')) {
      list = list.filter((t) => t !== 'ribcor');
    }
    // CCM FT\d*, FT Ghost, FTW -> ensure 'jetspeed' is present!
    const hasFtCode = list.some((t) => /^ft(?:\d+|w)?$/.test(t));
    if (hasFtCode && !set.has('jetspeed')) {
      list = ['jetspeed', ...list];
    }
    // CCM XF\d*, XF Ghost, AS-V, AS\d* -> ensure 'tacks' is present!
    const hasXfOrAsCode = list.some((t) => /^xf\d*$/.test(t) || /^asv$|^as\d+$/.test(t));
    if (hasXfOrAsCode && !set.has('tacks')) {
      list = ['tacks', ...list];
    }
  }

  if (brandSlug === 'jackson-ultima' && category === 'ice-skates') {
    // Strip optional "fusion" outsole descriptor & "set" when other model words exist (e.g. "Jackson Elle Fusion" == "Jackson Elle")
    const stripped = list.filter((t) => t !== 'fusion' && t !== 'set');
    if (stripped.length > 0) list = stripped;
  }

  if ((brandSlug === 'edea' || brandSlug === 'risport') && category === 'ice-skates') {
    const stripped = list.filter((t) => t !== 'set');
    if (stripped.length > 0) list = stripped;
  }

  return Array.from(new Set(list));
}

const AGE_DISPLAY = {
  senior: 'Senior',
  intermediate: 'Intermediate',
  junior: 'Junior',
  youth: 'Youth'
};

const CAT_SINGULAR_NOUN = {
  'hockey-sticks': 'Hockey Stick',
  'goalie-sticks': 'Goalie Stick',
  'hockey-skates': 'Hockey Skates',
  'goalie-skates': 'Goalie Skates',
  'ice-skates': 'Ice Skates'
};

/**
 * Normalizes ALL-CAPS titles and stray ALL-CAPS words ("FLYLITE", "SKATE", "PRO") to clean readable Title Case
 * while keeping true hockey acronyms & alphanumeric model codes in uppercase ("CCM", "FT", "XF", "HZRDUS", "LE", "F40").
 */
export function normalizeDisplayCasing(title) {
  const words = String(title || '').trim().split(/\s+/).filter(Boolean);
  return words.map((word, idx) => {
    const m = word.match(/^([([{"']*)([A-Za-z0-9'+./-]+)([)\]}",.:;]*)$/);
    if (!m) return word;
    const [, lead, core, trail] = m;
    const upperCore = core.toUpperCase();

    if (UPPERCASE_ACRONYMS.has(upperCore)) {
      return `${lead}${upperCore}${trail}`;
    }
    // Alphanumeric model codes with digits (e.g. F40, FT7, FT8, LX2, QR6, 9X4, 3X, M50, P92)
    if (/\d/.test(core) && /[A-Za-z]/.test(core) && core.length <= 6) {
      if (/^\d+(?:st|nd|rd|th)$/i.test(core)) return `${lead}${core.toLowerCase()}${trail}`;
      return `${lead}${upperCore}${trail}`;
    }

    const lettersOnly = core.replace(/[^A-Za-z]/g, '');
    const isAllCaps = lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase();
    const isAllLower = lettersOnly.length >= 2 && lettersOnly === lettersOnly.toLowerCase();

    if (isAllCaps || isAllLower) {
      const lower = core.toLowerCase();
      if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) {
        return `${lead}${lower}${trail}`;
      }
      if (lower === 'jetspeed') return `${lead}JetSpeed${trail}`;
      if (lower === 'eflex') return `${lead}EFlex${trail}`;
      if (lower === 'ribcor') return `${lead}Ribcor${trail}`;
      if (lower === 'powerfoot') return `${lead}Powerfoot${trail}`;
      const titled = lower.replace(/(^|[-'/])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`).replace(/'S\b/g, "'s");
      return `${lead}${titled}${trail}`;
    }

    return word;
  }).join(' ');
}

function buildDisplayModelName(brand, modelTokens, ageGroup, bootOnly, category, rawTitles) {
  const brandPrefix = brand.name;
  const ageLabel = AGE_DISPLAY[ageGroup] || 'Senior';
  const slugTokens = modelTokens._natural || modelTokens;

  // Prefer clean English mixed-case titles without multi-age parentheticals over foreign or ALL-CAPS titles
  const rankedTitles = [...rawTitles].sort((a, b) => {
    const score = (s) => {
      const f = foldAccents(s);
      let penalty = 0;
      if (/\b(batons?|crosses?|patins?|eishockeyschlager|schlager|schlittschuhe?|ijshockey|schaatsen|klubba|skridskor|kunstskojter|stovler?|klinge|herre|hvid|sort)\b/i.test(f)) penalty += 50;
      if (/\((?:women|men|girl|boy|youth|sr|int|jr)/i.test(f) || /\b(?:sr|int|jr)\/(?:int|jr|yth)\b/i.test(f)) penalty += 25;
      const letters = f.replace(/[^A-Za-z]/g, '');
      if (letters.length > 6 && letters === letters.toUpperCase()) penalty += 15;
      return penalty * 1000 + s.length;
    };
    return score(a) - score(b);
  });

  let cleaned = rankedTitles[0] || '';
  const sampleIsForeign = /\b(batons?|crosses?|patins?|eishockeyschlager|schlager|schlittschuhe?|ijshockey|schaatsen|klubba|skridskor|kunstskojter|stovler?|klinge|herre|hvid)\b/i.test(foldAccents(cleaned));

  if (cleaned && !sampleIsForeign) {
    cleaned = cleaned
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/\u2014|\u2013/g, '-')
      .replace(BOOT_ONLY_REGEX, ' ')
      .replace(/^skate\s+ice\s+/i, '')
      // Remove parenthetical multi-age/gender tags, release years, and USFS/JA codes
      .replace(/\(\s*(?:women'?s?|men'?s?|girls?|boy'?s?|youth|adult|usfs|[2][0][2]\d|[\s/&'-])+\)/gi, ' ')
      .replace(/\b(?:ja|js|dj|fs)\d{3,4}[a-z]*\b/gi, ' ')
      .replace(/\b(?:1490|1491|1290|1790|1791|1793)\b/g, ' ')
      .replace(/\b(?:ja|usfs|s2[2-7])\b/gi, ' ')
      .replace(/\b3250\/51\b/g, ' ')
      .replace(/\b(?:with|w\/)\s+(?:ultima\s+)?mark\s+(?:i|ii|iv)\s+blades?\b/gi, ' ')
      .replace(/\b(?:sr|int|jr)\/(?:sr|int|jr)(?:\/(?:jr|yth))?\b/gi, ' ')
      // Strip all existing age words so we insert the exact variant/group `ageLabel` cleanly once!
      .replace(/\b(?:senior|sr\.?|snr|intermediate|inermediate|intermediaire|intermédiaire|int\.?|intr|junior|jr\.?|jnr|youth|yth\.?|yt)\b/gi, ' ')
      .replace(/\s*[-|:]\s*(?:left|right|lhs|rhs|regular|full\s+right|\d{2,3}\s*flex|fit\s*[123]|p92|p29|p28|p88).*$/i, '')
      .replace(/\(\s*\)/g, ' ')
      .replace(/[\s/|:,.-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (category === 'ice-skates') {
      cleaned = cleaned
        .replace(/\b(?:youth\s+boys?|boys?'?s?|girls?'?s?|men'?s?|women'?s?|ladies'?|misses'?)\b/gi, ' ')
        .replace(/(?:^|\s)'s\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    cleaned = normalizeDisplayCasing(cleaned);

    // Fix Jackson -> Jackson Ultima without duplicating "Jackson Ultima Jackson ..."
    if (brand.slug === 'jackson-ultima') {
      if (/^jackson\b(?!\s+ultima)/i.test(cleaned)) {
        cleaned = cleaned.replace(/^jackson\b/i, 'Jackson Ultima');
      } else if (!/^jackson\s+ultima\b/i.test(cleaned)) {
        cleaned = `Jackson Ultima ${cleaned}`.trim();
      }
    } else if (brand.slug !== 'other' && !foldAccents(cleaned).toLowerCase().startsWith(foldAccents(brandPrefix).toLowerCase())) {
      cleaned = `${brandPrefix} ${cleaned}`.trim();
    }

    // Normalize singular "Skate" -> "Hockey Skates" / "Ice Skates" & insert mandatory `ageLabel` before category noun
    cleaned = cleaned.replace(/\bplayer\s+skates?\b/gi, 'Hockey Skates');
    if (category === 'hockey-skates' || category === 'goalie-skates' || category === 'ice-skates') {
      cleaned = cleaned.replace(/\bskate$/i, CAT_SINGULAR_NOUN[category]);
    }

    const catNounRe = /\b(ice\s+hockey\s+sticks?|composite\s+hockey\s+sticks?|hockey\s+sticks?|goalie\s+sticks?|sticks?|ice\s+hockey\s+skates?|hockey\s+skates?|goalie\s+skates?|figure\s+skates?|ice\s+skates?|skates?|boots?)\b/i;
    if (catNounRe.test(cleaned)) {
      cleaned = cleaned.replace(catNounRe, `${ageLabel} $1`);
    } else {
      cleaned = `${cleaned} ${ageLabel} ${CAT_SINGULAR_NOUN[category]}`;
    }
  } else {
    const prettyTokens = normalizeDisplayCasing(
      slugTokens.join(' ').replace(/-plus\b/gi, '+')
    );
    cleaned = `${brand.slug !== 'other' ? brandPrefix + ' ' : ''}${prettyTokens} ${ageLabel} ${CAT_SINGULAR_NOUN[category]}`.trim();
  }

  if (bootOnly && !/\bboot\s+only\b/i.test(cleaned)) {
    cleaned = `${cleaned} (Boot Only)`;
  }

  return cleaned.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function classifyIceSkateSizeDivision(dim1) {
  if (!dim1) return null;
  if (dim1.startsWith('Y')) return 'youth';
  const sz = parseFloat(dim1);
  if (!Number.isFinite(sz)) return null;
  if (sz >= 180) return sz <= 225 ? 'junior' : 'senior';
  if (sz >= 1.0 && sz <= 3.5) return 'junior';
  if (sz >= 4.0) return 'senior';
  return null;
}

/**
 * Intra-listing corrupted-CSV guard per (storeId, handle) offer:
 * If in-stock variants have maxPrice / minPrice > 3.5, computes the median in-stock price
 * and drops outlier variants priced < 0.4 * median or > 2.2 * median.
 */
function filterCorruptedIntraListingVariants(variants) {
  const inStock = variants.filter((v) => v.available && v.priceNative > 0);
  if (inStock.length < 2) return variants;
  const sortedPrices = inStock.map((v) => v.priceNative).sort((a, b) => a - b);
  const minP = sortedPrices[0];
  const maxP = sortedPrices[sortedPrices.length - 1];
  if (minP <= 0 || maxP / minP <= 3.5) return variants;
  const mid = Math.floor(sortedPrices.length / 2);
  const median = sortedPrices.length % 2 === 1
    ? sortedPrices[mid]
    : (sortedPrices[mid - 1] + sortedPrices[mid]) / 2;
  const lo = 0.4 * median;
  const hi = 2.2 * median;
  const cleaned = variants.filter((v) => v.priceNative >= lo && v.priceNative <= hi);
  return cleaned.length > 0 ? cleaned : variants;
}
function isExcludedVariantTitle(variantTitle) {
  if (!variantTitle) return false;
  const v = foldAccents(variantTitle).toLowerCase();
  return /\b(sharpening\s+only|add\s+sharpening|profiling\s+only|wax\s+only|tape\s+only|laces?\s+only|soakers?\s+only|gift\s+wrap)\b/.test(v);
}

/**
 * Formats a variant's (dim1, dim2, dim3) into a crisp human-readable spec badge.
 */
export function formatVariantSpec(dim1, dim2, dim3, category) {
  if (category === 'hockey-sticks' || category === 'goalie-sticks') {
    return [dim1, dim2, dim3].filter(Boolean).join(' · ');
  }
  const sz = dim1 ? (dim1.startsWith('Size ') ? dim1 : `Size ${dim1}`) : '';
  return [sz, dim2].filter(Boolean).join(' · ');
}

/**
 * Scores how "standard/mainstream" an in-stock variant is, used as tie-breaker at equal lowest price (±0.02).
 */
function scoreStandardVariant(v, category, ageGroup) {
  let score = 0;
  if (category === 'hockey-sticks') {
    if (v.dim1 === 'Left' || v.dim1 === 'Right') score += 2;
    const stdFlexes = ageGroup === 'intermediate'
      ? ['65 Flex', '55 Flex', '60 Flex']
      : ageGroup === 'junior'
        ? ['50 Flex', '40 Flex', '45 Flex']
        : ageGroup === 'youth'
          ? ['30 Flex', '20 Flex']
          : ['85 Flex', '77 Flex', '75 Flex', '87 Flex', '70 Flex'];
    if (stdFlexes.includes(v.dim2)) score += 5;
    if (['P92 / P29', 'P28', 'P88', 'P90TM'].includes(v.dim3)) score += 4;
  } else if (category === 'goalie-sticks') {
    if (v.dim1 === 'Regular') score += 4;
    else if (v.dim1 === 'Full Right') score += 2;
    const stdPaddles = ageGroup === 'intermediate' ? ['23"', '24"'] : ageGroup === 'junior' ? ['21"', '22"'] : ['25"', '26"'];
    if (stdPaddles.includes(v.dim2)) score += 5;
  } else {
    const num = parseFloat(v.dim1);
    if (ageGroup === 'senior' && num >= 7.5 && num <= 10.5) score += 5;
    else if (ageGroup === 'intermediate' && num >= 4.5 && num <= 6.0) score += 5;
    else if (ageGroup === 'junior' && num >= 1.5 && num <= 3.5) score += 5;
    else if (ageGroup === 'youth' && /^Y(10|11|12|13)/.test(v.dim1)) score += 5;
    if (['Fit 2', 'Regular (D)', 'Fit 1', 'Fit 3'].includes(v.dim2)) score += 3;
  }
  return score;
}

export function sortFlexes(list) {
  return [...list].sort((a, b) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0));
}

export function sortCurves(list) {
  const order = ['P92 / P29', 'P28', 'P88', 'P90TM', 'P92M', 'P28M', 'PM9', 'P91A', 'P02', 'P14'];
  return [...list].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });
}

export function sortPaddles(list) {
  return [...list].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
}

export function sortSkateSizes(list) {
  const rank = (s) => {
    if (s.startsWith('Y')) return -20 + (parseFloat(s.slice(1)) || 0);
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 999;
  };
  return [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export function sortFits(list) {
  const order = ['Fit 1', 'Fit 2', 'Fit 3', 'Tapered', 'Regular (D)', 'Wide (EE)'];
  return [...list].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });
}

/**
 * Parses (dim1, dim2, dim3) for a single variant based on product category and Shopify option definitions.
 */
function extractVariantDims(v, raw, category, knownAgeGroup = '') {
  const opts = [v.option1, v.option2, v.option3];
  const optDefs = Array.isArray(raw.options) ? raw.options : [];
  const fullVarText = [v.title, v.option1, v.option2, v.option3].filter(Boolean).join(' / ');
  const titleText = raw.title || '';

  if (category === 'hockey-sticks') {
    let hand = '';
    let flex = '';
    let curve = '';

    for (const def of optDefs) {
      const idx = Number(def.position || 1) - 1;
      const val = opts[idx];
      if (!val) continue;
      const n = foldAccents(def.name || '').toLowerCase();
      if (!hand && /\b(hand|side|shot|shoot|cote|main|seite|fattning|orientation)\b/.test(n)) {
        hand = parsePlayerHand(val, true);
      } else if (!flex && /\b(flex|rigidite|harte|stiffness)\b/.test(n)) {
        flex = parseStickFlex(val, true);
        if (!curve) curve = parseStickCurve(val);
      } else if (!curve && /\b(curve|pattern|blade|courbe|biegung|blad)\b/.test(n)) {
        curve = parseStickCurve(val);
      }
    }

    if (!hand) hand = parsePlayerHand(fullVarText, false) || parsePlayerHand(titleText, false);
    if (!flex) flex = parseStickFlex(fullVarText, false) || parseStickFlex(titleText, false);
    if (!curve) curve = parseStickCurve(fullVarText) || parseStickCurve(titleText);
    return [hand, flex, curve];
  }

  if (category === 'goalie-sticks') {
    let hand = '';
    let paddle = '';
    let curve = '';

    for (const def of optDefs) {
      const idx = Number(def.position || 1) - 1;
      const val = opts[idx];
      if (!val) continue;
      const n = foldAccents(def.name || '').toLowerCase();
      if (!hand && /\b(hand|side|catch|cote|main|seite)\b/.test(n)) {
        hand = parseGoalieHand(val, true);
      } else if (!paddle && /\b(paddle|size|length|height|taille|grandeur|grosse)\b/.test(n)) {
        paddle = parseGoaliePaddle(val, true);
      } else if (!curve && /\b(curve|pattern|blade|courbe)\b/.test(n)) {
        curve = parseStickCurve(val);
      }
    }

    if (!hand) hand = parseGoalieHand(fullVarText, false) || parseGoalieHand(titleText, false);
    if (!paddle) paddle = parseGoaliePaddle(fullVarText, false) || parseGoaliePaddle(titleText, false);
    if (!curve) {
      const gCurve = foldAccents(`${fullVarText} ${titleText}`).toUpperCase().match(/\b(P31|P30|W31|W32|W33|PP31|TC31)\b/);
      if (gCurve) curve = gCurve[1];
    }
    return [hand, paddle, curve];
  }

  // Skates ('hockey-skates', 'goalie-skates', 'ice-skates')
  let skateSize = '';
  let fit = '';

  for (const def of optDefs) {
    const idx = Number(def.position || 1) - 1;
    const val = opts[idx];
    if (!val) continue;
    const n = foldAccents(def.name || '').toLowerCase();
    const isEuroCm = /\b(euro\s+boot\s+size|cm)\b/.test(n);
    if (!fit && /\b(fit|width|volume|largeur|weite|breedte)\b/.test(n)) {
      fit = parseSkateFit(val, true);
    } else if (!skateSize && /\b(size|sizing|pointure|taille|grosse|maat|storlek|cm)\b/.test(n)) {
      skateSize = parseSkateSize(val, knownAgeGroup, true, isEuroCm);
      if (!fit) fit = parseSkateFit(val, false);
    }
  }

  if (!fit) fit = parseSkateFit(fullVarText, false) || parseSkateFit(titleText, false);
  if (!skateSize) skateSize = parseSkateSize(fullVarText, knownAgeGroup, false, false) || parseSkateSize(titleText, knownAgeGroup, false, false);
  return [skateSize, fit, ''];
}

/**
 * Normalizes all store payloads into merged TwigScout catalog products:
 * - Strict 5-category classification, $2,200 USD price ceiling & surgical exclusions
 * - Variant-by-variant age splitting whenever product title lacks a single explicit age
 * - Mandatory ageGroup (senior/intermediate/junior/youth) & bootOnly separation in mergeKey, title & slug
 * - 1 offer row per (storeId, handle) within each ageGroup
 * - 100% ?variant=ID deep links on every variant & offer
 * - Anti-sister-store rule: isCompared = (inStockMerchantGroupCount >= 2)
 */
export function normalizeCatalog({ storePayloads, stores, ratesData }) {
  const storeMap = new Map((stores || []).map((s) => [s.id, s]));
  const normalizedListings = [];
  const storeGearCounts = new Map();

  for (const payload of storePayloads || []) {
    const store = storeMap.get(payload.storeId);
    if (!store || store.enabled === false) continue;
    const isSkippedHandle = compileSkipMatcher(store.skipHandles);

    let storeGearTotal = 0;
    let storeInStockTotal = 0;

    for (const rawInput of payload.products || []) {
      if (!rawInput || !rawInput.handle || isSkippedHandle(rawInput.handle)) continue;
      const cleanedTitle = cleanInlineTitle(rawInput.title);
      if (!cleanedTitle) continue;
      const raw = cleanedTitle !== rawInput.title ? { ...rawInput, title: cleanedTitle } : rawInput;

      const excl = checkHockeyExclusion(raw);
      if (excl.excluded) continue;

      const brand = detectBrand(raw, store);
      const category = detectCategory(raw, brand);
      if (!category) continue;

      const categoryFloorUsd = CATEGORY_FLOORS_USD[category] || 38;
      const isSkateCat = category === 'hockey-skates' || category === 'goalie-skates' || category === 'ice-skates';
      const bootOnly = isSkateCat ? detectBootOnly(raw) : false;
      const singleTitleAge = detectTitleSingleAge(raw, category);
      const modelTokens = extractModelSignature(raw.title, brand, category);
      const primaryImage = raw.images?.[0]?.src || null;

      const imageByVariantId = new Map();
      for (const img of raw.images || []) {
        for (const vid of img.variant_ids || []) {
          if (img.src) imageByVariantId.set(vid, img.src);
        }
      }

      const candidateVars = [];
      for (const v of raw.variants || []) {
        if (isExcludedVariantTitle(v.title)) continue;
        const priceNative = Number(v.price);
        if (!Number.isFinite(priceNative) || priceNative <= 0) continue;

        let priceUsd;
        try {
          priceUsd = convertCurrency(priceNative, store.currency, 'USD', ratesData);
        } catch {
          continue;
        }
        if (!Number.isFinite(priceUsd) || priceUsd < categoryFloorUsd || priceUsd > MAX_VARIANT_PRICE_USD) continue;

        const compareNativeRaw = v.compare_at_price != null ? Number(v.compare_at_price) : null;
        const compareNative = Number.isFinite(compareNativeRaw) && compareNativeRaw > priceNative ? compareNativeRaw : null;

        const [dim1, dim2, dim3] = extractVariantDims(v, raw, category, singleTitleAge || '');
        candidateVars.push({ v, priceNative, priceUsd, compareNative, dim1, dim2, dim3 });
      }

      // On ice-skates, if numeric sizes span 2+ divisions (Y8-Y13.5 = youth, 1.0-3.5 = junior, 4.0+ = senior), split strictly by variant size even when title has Youth/Misses/Junior
      let forceIceSizeSplit = false;
      if (category === 'ice-skates' && candidateVars.length >= 2) {
        const iceDivs = new Set(candidateVars.map((cv) => classifyIceSkateSizeDivision(cv.dim1)).filter(Boolean));
        if (iceDivs.size >= 2) forceIceSizeSplit = true;
      }

      const variantsByAge = new Map();
      let hasAnyValidVariant = false;
      let hasAnyInStockVariant = false;

      for (const cv of candidateVars) {
        const { v, priceNative, priceUsd, compareNative, dim2, dim3 } = cv;
        let dim1 = cv.dim1;
        const iceSizeDiv = forceIceSizeSplit ? classifyIceSkateSizeDivision(dim1) : null;
        const vAge = iceSizeDiv || singleTitleAge || detectVariantAgeGroup(v, raw, category, dim1, dim2);

        // Normalize bare Youth skate sizes (e.g. "Youth / 10 / D" -> dim1 = "Y10") once vAge === 'youth' is known
        if (vAge === 'youth' && isSkateCat && dim1 && !dim1.startsWith('Y')) {
          const numSz = parseFloat(dim1);
          if (numSz >= 6 && numSz <= 13.5) {
            dim1 = `Y${dim1.replace(/\.0$/, '')}`;
          }
        }

        const varImage = v.image_src || (v.id != null ? imageByVariantId.get(v.id) : null) || primaryImage;
        const varUrl = buildStoreVariantUrl(store, raw.handle, v.id != null ? v.id : null);

        const normVar = {
          id: v.id != null ? String(v.id) : '',
          available: Boolean(v.available),
          priceNative: Math.round(priceNative * 100) / 100,
          priceUsd: roundUsd(priceUsd),
          compareNative: compareNative ? Math.round(compareNative * 100) / 100 : null,
          dim1,
          dim2,
          dim3,
          specLabel: formatVariantSpec(dim1, dim2, dim3, category),
          url: varUrl,
          image: varImage
        };

        if (!variantsByAge.has(vAge)) variantsByAge.set(vAge, []);
        variantsByAge.get(vAge).push(normVar);
      }

      for (const [ageGroup, rawAgeVariants] of variantsByAge.entries()) {
        const ageVariants = filterCorruptedIntraListingVariants(rawAgeVariants);
        if (ageVariants.length === 0) continue;
        hasAnyValidVariant = true;
        if (ageVariants.some((av) => av.available)) hasAnyInStockVariant = true;
        normalizedListings.push({
          store,
          handle: raw.handle,
          rawTitle: raw.title,
          bodyText: raw.body_text || '',
          brand,
          category,
          ageGroup,
          bootOnly,
          modelTokens,
          primaryImage,
          variants: ageVariants
        });
      }

      if (!hasAnyValidVariant) continue;

      storeGearTotal++;
      if (hasAnyInStockVariant) storeInStockTotal++;
    }

    storeGearCounts.set(store.id, {
      gearProductCount: storeGearTotal,
      inStockGearCount: storeInStockTotal
    });
  }

  // Group identical models strictly by: brand | category | ageGroup | bootOnly | modelTokens
  const groups = new Map();
  for (const item of normalizedListings) {
    const bootTag = item.bootOnly ? 'boot-only' : 'complete';
    const mergeKey = `${item.brand.slug}|${item.category}|${item.ageGroup}|${bootTag}|${item.modelTokens.join('-')}`;
    if (!groups.has(mergeKey)) {
      groups.set(mergeKey, {
        mergeKey,
        brandDef: item.brand,
        category: item.category,
        ageGroup: item.ageGroup,
        bootOnly: item.bootOnly,
        modelTokens: item.modelTokens,
        naturalTokens: item.modelTokens._natural || item.modelTokens,
        listings: [],
        rawTitles: []
      });
    }
    const g = groups.get(mergeKey);
    g.listings.push(item);
    g.rawTitles.push(item.rawTitle);
  }

  const catalogProducts = [];
  const usedSlugs = new Set();

  for (const group of groups.values()) {
    const { category, ageGroup, bootOnly, brandDef, modelTokens } = group;

    // 1 Offer Row per (storeId, handle)
    const byStoreHandle = new Map();
    let mainImage = null;

    const inStockHandsSet = new Set();
    const inStockFlexesSet = new Set();
    const inStockCurvesSet = new Set();
    const inStockPaddlesSet = new Set();
    const inStockSkateSizesSet = new Set();
    const inStockFitsSet = new Set();
    const inStockZonesSet = new Set();

    for (const listing of group.listings) {
      if (!mainImage && listing.primaryImage) mainImage = listing.primaryImage;
      const offerKey = `${listing.store.id}|${listing.handle}`;
      const merchantGroup = listing.store.merchantGroup
        || (listing.store.type === 'brand' && listing.store.brand ? `${slugify(listing.store.brand)}-official` : listing.store.id);
      const zone = listing.store.zone || (listing.store.country === 'CA' ? 'ca' : listing.store.country === 'US' ? 'us' : listing.store.country === 'GB' ? 'uk' : ['AU', 'NZ'].includes(listing.store.country) ? 'au' : 'eu');

      if (!byStoreHandle.has(offerKey)) {
        byStoreHandle.set(offerKey, {
          storeId: listing.store.id,
          handle: listing.handle,
          merchantGroup,
          storeName: listing.store.name,
          storeType: listing.store.type || 'retailer',
          domain: listing.store.domain,
          country: listing.store.country,
          zone,
          currency: listing.store.currency,
          variants: []
        });
      }
      const acc = byStoreHandle.get(offerKey);
      for (const v of listing.variants) {
        acc.variants.push(v);
        if (!mainImage && v.image) mainImage = v.image;
        if (v.available) {
          inStockZonesSet.add(zone);
          if (category === 'hockey-sticks') {
            if (v.dim1) inStockHandsSet.add(v.dim1);
            if (v.dim2) inStockFlexesSet.add(v.dim2);
            if (v.dim3) inStockCurvesSet.add(v.dim3);
          } else if (category === 'goalie-sticks') {
            if (v.dim1) inStockHandsSet.add(v.dim1);
            if (v.dim2) inStockPaddlesSet.add(v.dim2);
            if (v.dim3) inStockCurvesSet.add(v.dim3);
          } else {
            if (v.dim1) inStockSkateSizesSet.add(v.dim1);
            if (v.dim2) inStockFitsSet.add(v.dim2);
          }
        }
      }
    }

    if (byStoreHandle.size === 0) continue;

    const offers = [];
    for (const acc of byStoreHandle.values()) {
      const inStockVars = acc.variants.filter((v) => v.available);
      const activePool = inStockVars.length > 0 ? [...inStockVars] : [...acc.variants];

      activePool.sort((a, b) => {
        if (Math.abs(a.priceUsd - b.priceUsd) > 0.02) return a.priceUsd - b.priceUsd;
        if (Math.abs(a.priceNative - b.priceNative) > 0.02) return a.priceNative - b.priceNative;
        const stdDiff = scoreStandardVariant(b, category, ageGroup) - scoreStandardVariant(a, category, ageGroup);
        if (stdDiff !== 0) return stdDiff;
        return a.priceUsd - b.priceUsd;
      });

      const bestVar = activePool[0];
      const minPriceNative = bestVar.priceNative;
      const maxPriceNative = Math.max(...activePool.map((v) => v.priceNative));
      const minOfferUsd = bestVar.priceUsd;
      const maxOfferUsd = Math.max(...activePool.map((v) => v.priceUsd));

      let bestCompareNative = null;
      let retailSalePct = 0;
      if (bestVar.compareNative && bestVar.compareNative > bestVar.priceNative) {
        bestCompareNative = bestVar.compareNative;
        const pct = Math.round(((bestVar.compareNative - bestVar.priceNative) / bestVar.compareNative) * 100);
        if (pct >= 5 && pct <= 80) retailSalePct = pct;
      }

      const bestPriceSpecs = [];
      const otherSpecs = [];
      if (inStockVars.length > 0) {
        const sortedInStock = [...inStockVars].sort((a, b) => {
          if (Math.abs(a.priceUsd - b.priceUsd) > 0.02) return a.priceUsd - b.priceUsd;
          return scoreStandardVariant(b, category, ageGroup) - scoreStandardVariant(a, category, ageGroup);
        });
        for (const v of sortedInStock) {
          const lbl = v.specLabel || 'In stock';
          if (Math.abs(v.priceNative - minPriceNative) <= 0.02) {
            if (!bestPriceSpecs.includes(lbl)) bestPriceSpecs.push(lbl);
          } else if (!bestPriceSpecs.includes(lbl) && !otherSpecs.includes(lbl)) {
            otherSpecs.push(lbl);
          }
        }
      }

      const compactVariants = [];
      const seenSpecIdx = new Map();
      const sortedForTuples = [...inStockVars].sort((a, b) => {
        if (Math.abs(a.priceUsd - b.priceUsd) > 0.02) return a.priceUsd - b.priceUsd;
        return scoreStandardVariant(b, category, ageGroup) - scoreStandardVariant(a, category, ageGroup);
      });
      for (const v of sortedForTuples) {
        const sk = `${v.dim1}|${v.dim2}|${v.dim3}`;
        if (!seenSpecIdx.has(sk)) {
          seenSpecIdx.set(sk, compactVariants.length);
          compactVariants.push([
            v.dim1 || '',
            v.dim2 || '',
            v.dim3 || '',
            v.priceNative,
            v.priceUsd,
            v.id,
            v.url
          ]);
        }
      }

      const hasOfferSpread = inStockVars.length > 0 && maxPriceNative > minPriceNative + 0.02;
      const offerOneSizeDeal = inStockVars.length > 0 && bestPriceSpecs.length === 1 && bestPriceSpecs[0] !== 'In stock' && (hasOfferSpread || compactVariants.length === 1);

      offers.push({
        storeId: acc.storeId,
        handle: acc.handle,
        merchantGroup: acc.merchantGroup,
        storeName: acc.storeName,
        storeType: acc.storeType,
        domain: acc.domain,
        country: acc.country,
        zone: acc.zone,
        currency: acc.currency,
        inStock: inStockVars.length > 0,
        minPriceNative,
        maxPriceNative,
        minPriceUsd: minOfferUsd,
        maxPriceUsd: maxOfferUsd,
        compareNative: bestCompareNative,
        retailSalePct,
        bestVariantId: bestVar.id,
        url: bestVar.url,
        bestPriceSpecs,
        otherSpecs,
        oneSizeDeal: offerOneSizeDeal,
        variants: compactVariants
      });
    }

    offers.sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      if (Math.abs(a.minPriceUsd - b.minPriceUsd) > 0.02) return a.minPriceUsd - b.minPriceUsd;
      return a.storeName.localeCompare(b.storeName);
    });

    const inStockOffers = offers.filter((o) => o.inStock);
    const inStockStoreCount = new Set(inStockOffers.map((o) => o.storeId)).size;
    const inStockMerchantGroupCount = new Set(inStockOffers.map((o) => o.merchantGroup || o.storeId)).size;
    const totalStoreCount = new Set(offers.map((o) => o.storeId)).size;
    const isCompared = inStockMerchantGroupCount >= 2;

    const pricePool = inStockOffers.length > 0 ? inStockOffers : offers;
    const minPriceUsd = Math.min(...pricePool.map((o) => o.minPriceUsd));
    const maxPriceUsd = Math.max(...pricePool.map((o) => o.maxPriceUsd ?? o.minPriceUsd));
    const bestOffer = pricePool[0];

    let maxSameSpecSavingPct = 0;
    let sameSpecSavingDetail = null;
    const specBuckets = new Map();
    for (const o of inStockOffers) {
      for (const tup of o.variants) {
        const specKey = [tup[0], tup[1], tup[2]].filter(Boolean).join(' · ');
        if (!specKey) continue;
        if (!specBuckets.has(specKey)) specBuckets.set(specKey, []);
        specBuckets.get(specKey).push({
          storeId: o.storeId,
          merchantGroup: o.merchantGroup || o.storeId,
          usd: tup[4]
        });
      }
    }
    for (const [specKey, entries] of specBuckets.entries()) {
      const mGroups = new Set(entries.map((e) => e.merchantGroup)).size;
      if (mGroups >= 2) {
        const low = Math.min(...entries.map((e) => e.usd));
        const high = Math.max(...entries.map((e) => e.usd));
        if (high > low && low > 0) {
          const pct = Math.round(((high - low) / high) * 100);
          if (pct >= 4 && pct <= 80 && pct > maxSameSpecSavingPct) {
            maxSameSpecSavingPct = pct;
            sameSpecSavingDetail = { specLabel: specKey, lowUsd: low, highUsd: high };
          }
        }
      }
    }
    if (maxSameSpecSavingPct === 0 && isCompared && !bestOffer.oneSizeDeal) {
      const low = Math.min(...inStockOffers.map((o) => o.minPriceUsd));
      const high = Math.max(...inStockOffers.map((o) => o.minPriceUsd));
      if (high > low && low > 0) {
        const pct = Math.round(((high - low) / high) * 100);
        if (pct >= 4 && pct <= 80) {
          maxSameSpecSavingPct = pct;
          sameSpecSavingDetail = { specLabel: AGE_DISPLAY[ageGroup], lowUsd: low, highUsd: high };
        }
      }
    }

    const maxRetailSalePct = inStockOffers.reduce((acc, o) => Math.max(acc, o.retailSalePct || 0), 0);

    const bestBodyText = group.listings
      .map((l) => l.bodyText)
      .filter((t) => t && t.length > 40)
      .sort((a, b) => b.length - a.length)[0] || '';
    const kickPoint = detectKickPoint(category, modelTokens, bestBodyText);

    const title = buildDisplayModelName(brandDef, modelTokens, ageGroup, bootOnly, category, group.rawTitles);

    const catSlugSuffix = category === 'hockey-sticks' ? 'stick'
      : category === 'goalie-sticks' ? 'goalie-stick'
        : category === 'goalie-skates' ? 'goalie-skates'
          : category === 'ice-skates' ? 'ice-skates'
            : 'skates';

    const slugTokens = group.naturalTokens || modelTokens;
    let baseSlug = slugify(
      `${brandDef.slug !== 'other' ? brandDef.name : ''}-${slugTokens.join('-')}-${ageGroup}-${bootOnly ? 'boot-only' : ''}-${catSlugSuffix}`
    );
    if (!baseSlug) baseSlug = slugify(`${title}-${ageGroup}`);
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedSlugs.add(slug);

    const inStockHands = category === 'goalie-sticks'
      ? ['Regular', 'Full Right'].filter((h) => inStockHandsSet.has(h))
      : ['Left', 'Right'].filter((h) => inStockHandsSet.has(h));
    const inStockFlexes = sortFlexes(Array.from(inStockFlexesSet));
    const inStockCurves = sortCurves(Array.from(inStockCurvesSet));
    const inStockPaddles = sortPaddles(Array.from(inStockPaddlesSet));
    const inStockSkateSizes = sortSkateSizes(Array.from(inStockSkateSizesSet));
    const inStockFits = sortFits(Array.from(inStockFitsSet));
    const inStockZones = ['us', 'ca', 'uk', 'eu', 'au'].filter((z) => inStockZonesSet.has(z));

    const specOffers = {};
    const recordSpecOffer = (specKey, predFn) => {
      const hits = [];
      for (const o of inStockOffers) {
        const matchingTuples = o.variants.filter(predFn);
        if (matchingTuples.length > 0) {
          const cheapest = matchingTuples[0];
          hits.push({
            storeId: o.storeId,
            storeName: o.storeName,
            merchantGroup: o.merchantGroup || o.storeId,
            currency: o.currency,
            minPriceNative: cheapest[3],
            minPriceUsd: cheapest[4],
            url: cheapest[6]
          });
        }
      }
      if (hits.length > 0) {
        hits.sort((a, b) => a.minPriceUsd - b.minPriceUsd || a.storeName.localeCompare(b.storeName));
        specOffers[specKey] = {
          minPriceUsd: hits[0].minPriceUsd,
          minPriceNative: hits[0].minPriceNative,
          currency: hits[0].currency,
          storeId: hits[0].storeId,
          storeName: hits[0].storeName,
          url: hits[0].url,
          inStockStoreCount: new Set(hits.map((h) => h.storeId)).size,
          inStockMerchantGroupCount: new Set(hits.map((h) => h.merchantGroup)).size
        };
      }
    };

    for (const h of inStockHands) recordSpecOffer(`hand:${h}`, (v) => v[0] === h);
    for (const f of inStockFlexes) recordSpecOffer(`flex:${f}`, (v) => v[1] === f);
    for (const c of inStockCurves) recordSpecOffer(`curve:${c}`, (v) => v[2] === c);
    for (const pd of inStockPaddles) recordSpecOffer(`paddle:${pd}`, (v) => v[1] === pd);
    for (const sz of inStockSkateSizes) recordSpecOffer(`size:${sz}`, (v) => v[0] === sz);
    for (const ft of inStockFits) recordSpecOffer(`fit:${ft}`, (v) => v[1] === ft);

    const totalDistinctInStockSpecs = new Set(
      inStockOffers.flatMap((o) => o.variants.map((v) => `${v[0]}|${v[1]}|${v[2]}`))
    ).size;
    const bestPriceSpecs = inStockOffers.length > 0 ? bestOffer.bestPriceSpecs : [];
    const oneSizeDeal = inStockOffers.length > 0 && bestPriceSpecs.length === 1 && bestPriceSpecs[0] !== 'In stock' && (
      bestOffer.oneSizeDeal || totalDistinctInStockSpecs > 1
    );

    catalogProducts.push({
      slug,
      mergeKey: group.mergeKey,
      title,
      brand: brandDef.name,
      brandSlug: brandDef.slug,
      category,
      ageGroup,
      bootOnly,
      kickPoint,
      image: mainImage,
      inStockHands,
      inStockFlexes,
      inStockCurves,
      inStockPaddles,
      inStockSkateSizes,
      inStockFits,
      inStockZones,
      bestPriceSpecs,
      oneSizeDeal,
      specOffers,
      inStock: inStockStoreCount > 0,
      isCompared,
      inStockStoreCount,
      inStockMerchantGroupCount,
      totalStoreCount,
      minPriceUsd,
      maxPriceUsd,
      bestOffer: {
        storeId: bestOffer.storeId,
        handle: bestOffer.handle,
        storeName: bestOffer.storeName,
        zone: bestOffer.zone,
        country: bestOffer.country,
        currency: bestOffer.currency,
        priceNative: bestOffer.minPriceNative,
        maxPriceNative: bestOffer.maxPriceNative ?? bestOffer.minPriceNative,
        priceUsd: bestOffer.minPriceUsd,
        variantId: bestOffer.bestVariantId,
        url: bestOffer.url
      },
      maxSameSpecSavingPct,
      sameSpecSavingDetail,
      maxRetailSalePct,
      descriptionSnippet: bestBodyText.replace(/\u2014/g, '-').slice(0, 360),
      offers,
      distinctRawTitles: Array.from(new Set(group.rawTitles))
    });
  }

  catalogProducts.sort((a, b) => {
    if (a.isCompared !== b.isCompared) return a.isCompared ? -1 : 1;
    if (b.inStockMerchantGroupCount !== a.inStockMerchantGroupCount) return b.inStockMerchantGroupCount - a.inStockMerchantGroupCount;
    if (b.inStockStoreCount !== a.inStockStoreCount) return b.inStockStoreCount - a.inStockStoreCount;
    if (b.maxSameSpecSavingPct !== a.maxSameSpecSavingPct) return b.maxSameSpecSavingPct - a.maxSameSpecSavingPct;
    return a.title.localeCompare(b.title);
  });

  const overlapReport = buildStoreOverlapReport(stores, catalogProducts, storeGearCounts);
  const mergeAudit = buildMergeAudit(catalogProducts);
  const cleanProducts = catalogProducts.map(({ distinctRawTitles, mergeKey, ...rest }) => rest);

  const totalOffers = cleanProducts.reduce((sum, p) => sum + p.offers.length, 0);
  const comparedProducts = cleanProducts.filter((p) => p.isCompared).length;
  const inStockProducts = cleanProducts.filter((p) => p.inStock).length;
  const activeStores = overlapReport.stores.filter((s) => s.inStockGear > 0).length;

  return {
    catalog: {
      generatedAt: new Date().toISOString(),
      ratesDate: ratesData?.date || null,
      stats: {
        totalProducts: cleanProducts.length,
        comparedProducts,
        inStockProducts,
        totalOffers,
        activeStores,
        totalStores: (stores || []).filter((s) => s.enabled !== false).length
      },
      products: cleanProducts
    },
    overlapReport,
    mergeAudit,
    storeGearCounts
  };
}

function buildStoreOverlapReport(stores, catalogProducts, storeGearCounts) {
  const perStore = new Map();
  for (const s of stores || []) {
    if (s.enabled === false) continue;
    const counts = storeGearCounts.get(s.id) || { gearProductCount: 0, inStockGearCount: 0 };
    perStore.set(s.id, {
      storeId: s.id,
      name: s.name,
      domain: s.domain,
      country: s.country,
      zone: s.zone || '',
      currency: s.currency,
      type: s.type,
      merchantGroup: s.merchantGroup || s.id,
      totalGear: counts.gearProductCount,
      inStockGear: counts.inStockGearCount,
      participatesInComparisons: 0,
      uniqueComparisonsEnabled: 0,
      bestPriceCount: 0
    });
  }

  let totalComparedProducts = 0;
  for (const p of catalogProducts) {
    if (!p.isCompared) continue;
    totalComparedProducts++;
    const inStockOffers = p.offers.filter((o) => o.inStock);
    const lowestUsd = inStockOffers[0].minPriceUsd;

    const seenStoresOnProd = new Set();
    const bestStoresOnProd = new Set();
    for (const offer of inStockOffers) {
      seenStoresOnProd.add(offer.storeId);
      if (Math.abs(offer.minPriceUsd - lowestUsd) < 0.015) {
        bestStoresOnProd.add(offer.storeId);
      }
    }

    for (const storeId of seenStoresOnProd) {
      const entry = perStore.get(storeId);
      if (!entry) continue;
      entry.participatesInComparisons++;
      if (p.inStockMerchantGroupCount === 2) {
        entry.uniqueComparisonsEnabled++;
      }
      if (bestStoresOnProd.has(storeId)) {
        entry.bestPriceCount++;
      }
    }
  }

  const list = Array.from(perStore.values()).sort((a, b) => (
    b.participatesInComparisons - a.participatesInComparisons || b.bestPriceCount - a.bestPriceCount
  ));

  return {
    generatedAt: new Date().toISOString(),
    totalComparedProducts,
    stores: list
  };
}

function buildMergeAudit(catalogProducts) {
  const multiTitleMerges = catalogProducts
    .filter((p) => p.distinctRawTitles && p.distinctRawTitles.length >= 2)
    .slice(0, 200)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      brand: p.brand,
      category: p.category,
      ageGroup: p.ageGroup,
      bootOnly: p.bootOnly,
      inStockStoreCount: p.inStockStoreCount,
      priceRangeUsd: [p.minPriceUsd, p.maxPriceUsd],
      distinctRawTitles: p.distinctRawTitles
    }));

  const byBucket = new Map();
  for (const p of catalogProducts) {
    const key = `${p.brandSlug}|${p.category}|${p.ageGroup}`;
    if (!byBucket.has(key)) byBucket.set(key, []);
    byBucket.get(key).push(p);
  }

  const nearDuplicates = [];
  for (const items of byBucket.values()) {
    if (items.length < 2 || items.length > 150) continue;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      const tokA = new Set(slugify(a.title).split('-').filter((t) => t.length > 1));
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const tokB = new Set(slugify(b.title).split('-').filter((t) => t.length > 1));
        let inter = 0;
        for (const t of tokA) {
          if (tokB.has(t)) inter++;
        }
        const union = tokA.size + tokB.size - inter;
        const jaccard = union > 0 ? inter / union : 0;
        if (jaccard >= 0.7) {
          nearDuplicates.push({
            slugA: a.slug,
            titleA: a.title,
            slugB: b.slug,
            titleB: b.title,
            similarity: Math.round(jaccard * 100) / 100
          });
        }
      }
    }
  }

  nearDuplicates.sort((a, b) => b.similarity - a.similarity);

  return {
    generatedAt: new Date().toISOString(),
    multiTitleMerges,
    nearDuplicates: nearDuplicates.slice(0, 200)
  };
}
