// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// RANKING — EXPECTED VALUE, NOT TVL.
//   Every row is ranked by its expected airdrop value:
//
//     EV  =  implied_FDV  x  P(launch)  x  AIRDROP_SHARE
//
//   implied_FDV comes from launched peers in the same category: the median mcap/TVL
//   multiple of protocols whose token already trades, times this protocol's TVL.
//   When a category has fewer than PEER_MIN launched peers, the global median multiple
//   is used instead and the row says so (comp_fallback).
//   P(launch) is a transparent rule-based score from the snapshot's own figures only:
//   TVL size, seven-day TVL growth, age with no token, chain count, and the category's
//   own launched fraction (how often protocols in that category have a token at all).
//   AIRDROP_SHARE is a stated assumption: 7.5% of supply to the community.
//   No protocol name is ever special-cased: the same functions score every row.
//   The dashboard recomputes EV from the stored fields and checks it against board.json,
//   so the page's code and the board's data are visibly the same arithmetic.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  /** Assumed share of a launched token's supply that goes to the community (an assumption, stated). */
  airdrop_share: number;
  /** Launched peers a category needs before its own median multiple is used. */
  peer_min: number;
  /** P(launch) is clamped into [p_floor, p_cap]. */
  p_floor: number;
  p_cap: number;
  /** P(launch) component weights; they sum to 1. */
  weights: { size: number; growth: number; age: number; chains: number; category: number };
}

export const MODEL: ModelConstants = {
  airdrop_share: 0.075,
  peer_min: 3,
  p_floor: 0.05,
  p_cap: 0.95,
  weights: { size: 0.3, growth: 0.2, age: 0.2, chains: 0.1, category: 0.2 },
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-ev-1';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One launched peer used as a comparable: its multiple and identity. */
export interface Comp {
  slug: string;
  name: string;
  /** mcap_usd / tvl_usd, rounded to 4 decimals for display. */
  multiple: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  /** The ranking value: the expected airdrop value in whole dollars (EV). */
  implied_value_usd: number;
  /** The expected-value breakdown: every input the dashboard shows and recomputes. */
  ev: {
    /** Implied fully-diluted value from the comparable multiple, whole dollars. */
    implied_fdv_usd: number;
    /** The median mcap/TVL multiple used (category median, or the global median on fallback). */
    comp_multiple: number;
    /** True when the category had fewer than PEER_MIN launched peers and the global median was used. */
    comp_fallback: boolean;
    /** The three comparables closest to the multiple used. */
    comps: Comp[];
    /** P(launch), 0..1, rounded to 4 decimals; the dashboard recomputes EV from this stored value. */
    p_launch: number;
    p_size: number;
    p_growth: number;
    p_age: number;
    p_chains: number;
    p_category: number;
    /** The assumed community share, same as MODEL.airdrop_share. */
    airdrop_share: number;
    /** Seven-day TVL change as scored (null in the snapshot scores neutral). */
    growth_pct: number | null;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  /** The ranking value: the expected airdrop value in whole dollars (EV). */
  implied_value_usd: number;
  implied_fdv_usd: number;
  comp_multiple: number;
  comp_fallback: boolean;
  comps: Comp[];
  p_launch: number;
  p_size: number;
  p_growth: number;
  p_age: number;
  p_chains: number;
  p_category: number;
  /** Capital one farm position needs, whole dollars (from the protocol's TVL tier). */
  capital_usd: number;
  /** Expected value per dollar of farm capital, rounded to 2 decimals. */
  ev_per_dollar: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Why a below-floor pre-token protocol is not ranked, counted by first matching reason. */
export interface ExcludedCounts {
  versioned: number;
  cex: number;
  category: number;
  name: number;
  total: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  /** Median mcap/TVL multiple across all launched peers with mcap > 0 and TVL > 0. */
  global_median_multiple: number;
  /** Launched peers (mcap > 0, TVL > 0) the multiples come from. */
  comp_peer_count: number;
  /** Below-floor pre-token protocols left out, by reason. */
  excluded: ExcludedCounts;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Median of a non-empty number array (the caller guarantees non-empty). */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are wrapped, staked, bridged or exchange products, never a launch of their own. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A name carrying a whole word wrapped, staked or staking is a product of a token that trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name is that exchange's product, not a protocol launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The first reason a pre-token protocol is not rankable, or null when it is rankable. */
export function exclusionReason(p: SnapshotProtocol): 'versioned' | 'cex' | 'category' | 'name' | null {
  if (VERSIONED.test(p.name)) return 'versioned';
  if (p.category === 'CEX') return 'cex';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'category';
  if (WRAPPED_WORD.test(p.name) || EXCHANGE_PREFIX.test(p.name)) return 'name';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool,
 *  not a wrapped, staked or bridged product of a token that already trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Launched peers: protocols whose token trades with a positive market cap and TVL. */
interface Peer {
  slug: string;
  name: string;
  category: string | null;
  multiple: number;
}

function launchedPeers(protocols: SnapshotProtocol[]): Peer[] {
  return protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, multiple: p.mcap_usd! / p.tvl_usd }));
}

/** The three peers whose multiples sit closest to `target`, for the row to show its work. */
function closestComps(peers: Peer[], target: number): Comp[] {
  return [...peers]
    .sort((a, b) => Math.abs(a.multiple - target) - Math.abs(b.multiple - target) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, 3)
    .map((p) => ({ slug: p.slug, name: p.name, multiple: round4(p.multiple) }));
}

/** P(launch) components, each 0..1, from the snapshot's own figures only. */
export function launchComponents(
  p: SnapshotProtocol,
  age: number | null,
  categoryRate: (category: string | null) => number,
): { p_size: number; p_growth: number; p_age: number; p_chains: number; p_category: number } {
  const p_size = p.tvl_usd >= 1_000_000_000 ? 1.0 : p.tvl_usd >= 500_000_000 ? 0.85 : p.tvl_usd >= 100_000_000 ? 0.7 : p.tvl_usd >= 50_000_000 ? 0.55 : 0.4;
  const rawGrowth = p.change_7d === null ? null : Math.min(120, Math.max(-60, p.change_7d));
  const p_growth = rawGrowth === null ? 0.5 : Math.min(1, Math.max(0.25, 0.5 + rawGrowth / 240));
  const p_age = age === null ? 0.75 : age < 180 ? 1.0 : age < 365 ? 0.9 : age < 730 ? 0.75 : age < 1095 ? 0.6 : 0.5;
  const p_chains = p.chains.length >= 4 ? 1.0 : p.chains.length >= 2 ? 0.85 : 0.7;
  const p_category = categoryRate(p.category);
  return { p_size, p_growth, p_age, p_chains, p_category };
}

/** The expected value and every input behind it, for one protocol. */
export function expectedValue(
  p: SnapshotProtocol,
  asOf: string,
  peersByCategory: Map<string, Peer[]>,
  allPeers: Peer[],
  globalMedian: number,
  categoryRate: (category: string | null) => number,
  model: ModelConstants = MODEL,
): {
  ev: number;
  impliedFdv: number;
  compMultiple: number;
  compFallback: boolean;
  comps: Comp[];
  pLaunch: number;
  components: { p_size: number; p_growth: number; p_age: number; p_chains: number; p_category: number };
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const catPeers = p.category !== null ? (peersByCategory.get(p.category) ?? []) : [];
  const compFallback = catPeers.length < model.peer_min;
  const source = compFallback ? allPeers : catPeers;
  const compMultiple = compFallback ? globalMedian : median(catPeers.map((x) => x.multiple));
  const comps = closestComps(source, compMultiple);
  const impliedFdv = Math.max(1, Math.round(p.tvl_usd * compMultiple));
  const components = launchComponents(p, age, categoryRate);
  const w = model.weights;
  const pRaw = w.size * components.p_size + w.growth * components.p_growth + w.age * components.p_age + w.chains * components.p_chains + w.category * components.p_category;
  // The stored P is the rounded one, and EV is computed from it, so the dashboard's recompute
  // from the stored fields lands on the same whole dollar.
  const pLaunch = round4(Math.min(model.p_cap, Math.max(model.p_floor, pRaw)));
  const ev = Math.max(1, Math.round(impliedFdv * pLaunch * model.airdrop_share));
  return { ev, impliedFdv, compMultiple: round6(compMultiple), compFallback, comps, pLaunch, components, age };
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol below the watchlist floor. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  // Comparables and category launch rates, all derived from this snapshot, never hardcoded.
  const peers = launchedPeers(snapshot.protocols);
  const peersByCategory = new Map<string, Peer[]>();
  for (const peer of peers) {
    if (peer.category === null) continue;
    const list = peersByCategory.get(peer.category) ?? [];
    list.push(peer);
    peersByCategory.set(peer.category, list);
  }
  const globalMedian = peers.length > 0 ? median(peers.map((x) => x.multiple)) : 0;
  const launchedTotal = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const globalRate = snapshot.protocols.length > 0 ? launchedTotal / snapshot.protocols.length : 0;
  const categoryRate = (category: string | null): number => {
    if (category === null) return round4(globalRate);
    const inCategory = snapshot.protocols.filter((p) => p.category === category);
    if (inCategory.length === 0) return round4(globalRate);
    const launched = inCategory.filter((p) => !isPreToken(p)).length;
    // Shrink small categories toward the global rate (prior weight 5) so a one-protocol
    // category does not claim a 0% or 100% launch rate from a single example.
    return round4((launched + 5 * globalRate) / (inCategory.length + 5));
  };

  const scored = [...chosen.values()].map((p) => {
    const r = expectedValue(p, snapshot.as_of, peersByCategory, peers, globalMedian, categoryRate, model);
    return { p, ...r };
  });
  scored.sort((a, b) => b.ev - a.ev || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const capital = capitalFor(s.p);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.ev,
      ev: {
        implied_fdv_usd: s.impliedFdv,
        comp_multiple: s.compMultiple,
        comp_fallback: s.compFallback,
        comps: s.comps,
        p_launch: s.pLaunch,
        p_size: round4(s.components.p_size),
        p_growth: round4(s.components.p_growth),
        p_age: round4(s.components.p_age),
        p_chains: round4(s.components.p_chains),
        p_category: round4(s.components.p_category),
        airdrop_share: model.airdrop_share,
        growth_pct: s.p.change_7d,
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  const capital = capitalFor({ tvl_usd: row.tvl_usd } as SnapshotProtocol);
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_fdv_usd: row.ev.implied_fdv_usd,
    comp_multiple: row.ev.comp_multiple,
    comp_fallback: row.ev.comp_fallback,
    comps: row.ev.comps,
    p_launch: row.ev.p_launch,
    p_size: row.ev.p_size,
    p_growth: row.ev.p_growth,
    p_age: row.ev.p_age,
    p_chains: row.ev.p_chains,
    p_category: row.ev.p_category,
    capital_usd: capital,
    ev_per_dollar: Math.round((row.implied_value_usd / capital) * 100) / 100,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const peers = launchedPeers(snapshot.protocols);
  const globalMedian = peers.length > 0 ? median(peers.map((x) => x.multiple)) : 0;
  // Below-floor pre-token protocols left out, counted by first matching reason.
  const chosen = new Set(board.map((r) => r.slug));
  const excluded: ExcludedCounts = { versioned: 0, cex: 0, category: 0, name: 0, total: 0 };
  for (const p of snapshot.protocols) {
    if (!isPreToken(p) || chosen.has(p.slug) || p.tvl_usd >= snapshot.floor_usd) continue;
    const reason = exclusionReason(p);
    if (reason === null) continue;
    excluded[reason]++;
    excluded.total++;
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_median_multiple: round6(globalMedian),
    comp_peer_count: peers.length,
    excluded,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
