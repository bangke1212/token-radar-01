// Token Radar: turn one frozen DefiLlama snapshot into a ranked board of
// pre-token protocols, ordered by the airdrop value a launch might be worth.
//
// The pipeline runs in four passes over the same snapshot:
//   1. decode the document and check its shape,
//   2. work out which protocols have no token and may be ranked at all,
//   3. score every rankable protocol by expected value,
//   4. pack the board, the live-token side table and the model into one bundle
//      the static dashboard renders without any network.
//
// EXPECTED VALUE, NOT TVL. Each row's rank comes from:
//
//   expected value = implied FDV x chance of launch x community share
//
// The implied FDV is the protocol's TVL times the median market-cap-to-TVL
// multiple of launched peers in the same category. A category with too few
// launched peers falls back to the median across every launched peer, and
// the row is flagged so the reader can see the substitution. The chance of
// launch is a rule score built only from figures the snapshot itself carries:
// how big the protocol is, how its TVL moved in seven days, how long it has
// gone without a token, how many chains it spans, and how often its category
// launches at all. The community share is a stated guess, not a measurement:
// 7.5% of a launched token's supply is assumed to reach the community.
// Nothing here special-cases a protocol by name; the same arithmetic scores
// every row, and the dashboard repeats the arithmetic from the stored fields
// and checks it against the board, so the page and the data visibly agree.

/** One protocol as the sealed snapshot records it: ten fields, no more. */
export interface ProtocolRecord {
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

/** The snapshot document as a whole. */
export interface SnapshotDocument {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: ProtocolRecord[];
  watchlist: string[];
}

/** The tuning the dashboard prints and the scoring follows. */
export interface Tuning {
  /** Assumed slice of a launched token's supply that reaches the community. */
  airdrop_share: number;
  /** Launched peers a category needs before its own median multiple counts. */
  peer_min: number;
  /** The launch chance is held inside [p_floor, p_cap]. */
  p_floor: number;
  p_cap: number;
  /** Launch-chance weights; they add up to 1. */
  weights: { size: number; growth: number; age: number; chains: number; category: number };
}

export const TUNING: Tuning = {
  airdrop_share: 0.075,
  peer_min: 3,
  p_floor: 0.05,
  p_cap: 0.95,
  weights: { size: 0.3, growth: 0.2, age: 0.2, chains: 0.1, category: 0.2 },
};

/** The label the dashboard shows next to the model, and the rules quote. */
export const MODEL_LABEL = 'radar-ev-1';

/** How many live-token protocols the dashboard's live view lists, by market cap. */
export const LIVE_VIEW_ROWS = 24;

/** One launched peer shown as a comparable: who it is and its multiple. */
export interface PeerRef {
  slug: string;
  name: string;
  /** Market cap over TVL, kept to four decimals for display. */
  multiple: number;
}

/** One step of a farm plan: the move, what it costs, how long it takes. */
export interface FarmAction {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardEntry {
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
  /** The ranking number: the expected airdrop value in whole dollars. */
  implied_value_usd: number;
  /** The whole expected-value working, so the dashboard can show and recheck it. */
  ev: {
    /** Implied fully-diluted value from the comparable multiple, whole dollars. */
    implied_fdv_usd: number;
    /** The median market-cap/TVL multiple applied (category median, or the global median on fallback). */
    comp_multiple: number;
    /** True when the category held fewer than peer_min launched peers and the global median stood in. */
    comp_fallback: boolean;
    /** The three comparables nearest the multiple applied. */
    comps: PeerRef[];
    /** Chance of launch, 0..1, kept to four decimals; the dashboard recomputes the value from this stored number. */
    p_launch: number;
    p_size: number;
    p_growth: number;
    p_age: number;
    p_chains: number;
    p_category: number;
    /** The assumed community share, the same number as TUNING.airdrop_share. */
    airdrop_share: number;
    /** Seven-day TVL move as scored (null in the snapshot scores neutral). */
    growth_pct: number | null;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A board row slimmed down for data.js; the page builds the farm plan itself. */
export interface CompactEntry {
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
  /** The ranking number: the expected airdrop value in whole dollars. */
  implied_value_usd: number;
  implied_fdv_usd: number;
  comp_multiple: number;
  comp_fallback: boolean;
  comps: PeerRef[];
  p_launch: number;
  p_size: number;
  p_growth: number;
  p_age: number;
  p_chains: number;
  p_category: number;
  /** Capital one farm position asks for, whole dollars (from the protocol's TVL tier). */
  capital_usd: number;
  /** Expected value per dollar of farm capital, kept to two decimals. */
  ev_per_dollar: number;
}

/** A protocol whose token already trades: the board shows the market's own value, never a model's. */
export interface LiveEntry {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Why a below-floor pre-token protocol stays off the board, counted by first matching reason. */
export interface SkipCounts {
  versioned: number;
  cex: number;
  category: number;
  name: number;
  total: number;
}

/** Everything the dashboard renders: the board, the live set, and the model behind them. */
export interface RadarBundle {
  as_of: string;
  source: string;
  floor_usd: number;
  model: Tuning;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  /** Median market-cap/TVL multiple across all launched peers with market cap above zero and TVL above zero. */
  global_median_multiple: number;
  /** Launched peers (market cap above zero, TVL above zero) the multiples come from. */
  comp_peer_count: number;
  /** Below-floor pre-token protocols left out, by reason. */
  excluded: SkipCounts;
  rows: CompactEntry[];
  live: LiveEntry[];
}

/** Raised when a snapshot is not a document this model can score. */
export class SnapshotProblem extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotProblem';
  }
}

const DAY_IN_MS = 86_400_000;

/** A finite number, or `fallback` when the value is anything else. */
function numOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The middle of a non-empty list of numbers (the caller promises it is not empty). */
function middleValue(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  const half = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 1 ? ordered[half]! : (ordered[half - 1]! + ordered[half]!) / 2;
}

const to4dp = (n: number): number => Math.round(n * 1e4) / 1e4;
const to6dp = (n: number): number => Math.round(n * 1e6) / 1e6;

/** Whole days from `listedAt` to `asOf`, never below zero; null when either date is missing or unparsable. */
export function daysSinceListed(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const start = Date.parse(`${asOf}T00:00:00Z`);
  const end = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.floor((start - end) / DAY_IN_MS));
}

/** A name ending in a release marker is a versioned pool of some other protocol. */
const VERSION_TAG = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are wrapped, staked, bridged or exchange products, never a launch of their own. */
const BLOCKED_GROUPS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A name holding a whole word wrapped, staked or staking is a product of a token that already trades. */
const WRAPPED_TERM = /\b(wrapped|staked|staking)\b/i;

/** A name opening with an exchange's name is that exchange's product, not a protocol launch. */
const EXCHANGE_LEAD = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a protocol records no token anywhere in its record. */
export function hasNoToken(p: ProtocolRecord): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The first reason a pre-token protocol cannot be ranked, or null when it can. */
export function skipReason(p: ProtocolRecord): 'versioned' | 'cex' | 'category' | 'name' | null {
  if (VERSION_TAG.test(p.name)) return 'versioned';
  if (p.category === 'CEX') return 'cex';
  if (p.category !== null && BLOCKED_GROUPS.has(p.category)) return 'category';
  if (WRAPPED_TERM.test(p.name) || EXCHANGE_LEAD.test(p.name)) return 'name';
  return null;
}

/** Whether the board may rank a protocol: pre-token, not an exchange, not a versioned pool,
 *  not a wrapped, staked or bridged product of a token that already trades. */
export function canRank(p: ProtocolRecord): boolean {
  return hasNoToken(p) && skipReason(p) === null;
}

/** A protocol by slug, for the watchlist lookup. */
function indexBySlug(protocols: ProtocolRecord[]): Map<string, ProtocolRecord> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Launched peers: protocols whose token trades with a positive market cap and TVL. */
interface Peer {
  slug: string;
  name: string;
  category: string | null;
  multiple: number;
}

function tradingPeers(protocols: ProtocolRecord[]): Peer[] {
  return protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, multiple: p.mcap_usd! / p.tvl_usd }));
}

/** The three peers whose multiples sit nearest `target`, so the row can show its working. */
function nearestPeers(peers: Peer[], target: number): PeerRef[] {
  return [...peers]
    .sort((a, b) => Math.abs(a.multiple - target) - Math.abs(b.multiple - target) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, 3)
    .map((p) => ({ slug: p.slug, name: p.name, multiple: to4dp(p.multiple) }));
}

/** The five launch-chance signals, each 0..1, drawn only from the snapshot's own figures. */
export function signalParts(
  p: ProtocolRecord,
  age: number | null,
  rateFor: (category: string | null) => number,
): { p_size: number; p_growth: number; p_age: number; p_chains: number; p_category: number } {
  const p_size = p.tvl_usd >= 1_000_000_000 ? 1.0 : p.tvl_usd >= 500_000_000 ? 0.85 : p.tvl_usd >= 100_000_000 ? 0.7 : p.tvl_usd >= 50_000_000 ? 0.55 : 0.4;
  const clampedGrowth = p.change_7d === null ? null : Math.min(120, Math.max(-60, p.change_7d));
  const p_growth = clampedGrowth === null ? 0.5 : Math.min(1, Math.max(0.25, 0.5 + clampedGrowth / 240));
  const p_age = age === null ? 0.75 : age < 180 ? 1.0 : age < 365 ? 0.9 : age < 730 ? 0.75 : age < 1095 ? 0.6 : 0.5;
  const p_chains = p.chains.length >= 4 ? 1.0 : p.chains.length >= 2 ? 0.85 : 0.7;
  const p_category = rateFor(p.category);
  return { p_size, p_growth, p_age, p_chains, p_category };
}

/** The peer book a scoring pass reads from: every launched peer, grouped by category. */
export interface PeerBook {
  all: Peer[];
  byGroup: Map<string, Peer[]>;
  globalMedian: number;
}

/** Group launched peers by category (peers with no category stay in `all` only). */
function buildPeerBook(peers: Peer[]): PeerBook {
  const byGroup = new Map<string, Peer[]>();
  for (const peer of peers) {
    if (peer.category === null) continue;
    const list = byGroup.get(peer.category) ?? [];
    list.push(peer);
    byGroup.set(peer.category, list);
  }
  return { all: peers, byGroup, globalMedian: peers.length > 0 ? middleValue(peers.map((x) => x.multiple)) : 0 };
}

/** How often a category launches, shrunk toward the global rate so a tiny category
 *  cannot claim a 0% or 100% rate from a single example (prior weight 5). */
function buildRateTable(snapshot: SnapshotDocument): (category: string | null) => number {
  const launchedTotal = snapshot.protocols.filter((p) => !hasNoToken(p)).length;
  const globalRate = snapshot.protocols.length > 0 ? launchedTotal / snapshot.protocols.length : 0;
  const byGroup = new Map<string, { total: number; launched: number }>();
  for (const p of snapshot.protocols) {
    if (p.category === null) continue;
    const entry = byGroup.get(p.category) ?? { total: 0, launched: 0 };
    entry.total++;
    if (!hasNoToken(p)) entry.launched++;
    byGroup.set(p.category, entry);
  }
  return (category: string | null): number => {
    if (category === null) return to4dp(globalRate);
    const entry = byGroup.get(category);
    if (entry === undefined) return to4dp(globalRate);
    return to4dp((entry.launched + 5 * globalRate) / (entry.total + 5));
  };
}

/** The expected value and everything behind it, for one protocol. */
export function scoreOne(
  p: ProtocolRecord,
  asOf: string,
  book: PeerBook,
  rateFor: (category: string | null) => number,
  tuning: Tuning = TUNING,
): {
  value: number;
  fdv: number;
  multiple: number;
  fallback: boolean;
  refs: PeerRef[];
  chance: number;
  parts: { p_size: number; p_growth: number; p_age: number; p_chains: number; p_category: number };
  age: number | null;
} {
  const age = daysSinceListed(asOf, p.listed_at);
  const groupPeers = p.category !== null ? (book.byGroup.get(p.category) ?? []) : [];
  const fallback = groupPeers.length < tuning.peer_min;
  const source = fallback ? book.all : groupPeers;
  const multiple = fallback ? book.globalMedian : middleValue(groupPeers.map((x) => x.multiple));
  const refs = nearestPeers(source, multiple);
  const fdv = Math.max(1, Math.round(p.tvl_usd * multiple));
  const parts = signalParts(p, age, rateFor);
  const w = tuning.weights;
  const raw = w.size * parts.p_size + w.growth * parts.p_growth + w.age * parts.p_age + w.chains * parts.p_chains + w.category * parts.p_category;
  // The stored chance is the rounded one, and the value is computed from it, so the
  // dashboard's recompute from the stored fields lands on the same whole dollar.
  const chance = to4dp(Math.min(tuning.p_cap, Math.max(tuning.p_floor, raw)));
  const value = Math.max(1, Math.round(fdv * chance * tuning.airdrop_share));
  return { value, fdv, multiple: to6dp(multiple), fallback, refs, chance, parts, age };
}

/** How much capital one farm position asks for, from the protocol's own TVL. */
function stakeFor(p: ProtocolRecord): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainName(p: ProtocolRecord): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one move, in words a farmer can follow. */
function actionText(p: ProtocolRecord, stake: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${stake} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${stake} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${stake} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${stake} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${stake} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${stake} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${stake} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${stake} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${stake} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${stake} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${stake} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six moves, each with a cost and a time. The plan comes from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function planSteps(p: ProtocolRecord, age: number | null): FarmAction[] {
  const chain = chainName(p);
  const stake = stakeFor(p);
  const hold = holdFor(age);
  const move = actionText(p, stake, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: move,
      cost: `$${stake} of capital and about $${stake >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${stake} stays in the position`,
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

/** One move as a single string: the move, then its cost and time, inside the gate's 20..600 characters. */
export function formatStep(step: FarmAction): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The protocols the board ranks, strongest first, numbered 1..n. */
export function rankBoard(snapshot: SnapshotDocument, tuning: Tuning = TUNING): BoardEntry[] {
  const index = indexBySlug(snapshot.protocols);
  const picked = new Map<string, ProtocolRecord>();
  // The watchlist is the floor: every slug it names, even one the snapshot no longer carries
  // (it cannot, but the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) picked.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol below the watchlist floor. Never a
  // replacement for a watchlist row: a picked protocol stays picked.
  const early = snapshot.protocols
    .filter((p) => !picked.has(p.slug) && canRank(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) picked.set(p.slug, p);

  // Comparables and category launch rates, all drawn from this snapshot, never hardcoded.
  const book = buildPeerBook(tradingPeers(snapshot.protocols));
  const rateFor = buildRateTable(snapshot);

  const scored = [...picked.values()].map((p) => {
    const s = scoreOne(p, snapshot.as_of, book, rateFor, tuning);
    return { p, ...s };
  });
  scored.sort((a, b) => b.value - a.value || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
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
      implied_value_usd: s.value,
      ev: {
        implied_fdv_usd: s.fdv,
        comp_multiple: s.multiple,
        comp_fallback: s.fallback,
        comps: s.refs,
        p_launch: s.chance,
        p_size: to4dp(s.parts.p_size),
        p_growth: to4dp(s.parts.p_growth),
        p_age: to4dp(s.parts.p_age),
        p_chains: to4dp(s.parts.p_chains),
        p_category: to4dp(s.parts.p_category),
        airdrop_share: tuning.airdrop_share,
        growth_pct: s.p.change_7d,
        age_days: s.age,
      },
      farm_steps: planSteps(s.p, s.age).map(formatStep),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's live-token view. */
export function liveTable(snapshot: SnapshotDocument): LiveEntry[] {
  return snapshot.protocols
    .filter((p) => !hasNoToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_VIEW_ROWS)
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

/** A board row's slim form for data.js; the page rebuilds the farm plan from the same fields. */
export function compactRow(row: BoardEntry): CompactEntry {
  const stake = stakeFor({ tvl_usd: row.tvl_usd } as ProtocolRecord);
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
    capital_usd: stake,
    ev_per_dollar: Math.round((row.implied_value_usd / stake) * 100) / 100,
  };
}

/** The headline counts: how many watchlist slugs, how many rows, how many live protocols. */
export interface BundleCounts {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** Everything the dashboard renders, from the snapshot. */
export function assembleDashboard(snapshot: SnapshotDocument, tuning: Tuning = TUNING): { board: BoardEntry[]; bundle: RadarBundle } {
  const board = rankBoard(snapshot, tuning);
  const live = liveTable(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const peers = tradingPeers(snapshot.protocols);
  const globalMedian = peers.length > 0 ? middleValue(peers.map((x) => x.multiple)) : 0;
  // Below-floor pre-token protocols left out, counted by first matching reason.
  const picked = new Set(board.map((r) => r.slug));
  const excluded: SkipCounts = { versioned: 0, cex: 0, category: 0, name: 0, total: 0 };
  for (const p of snapshot.protocols) {
    if (!hasNoToken(p) || picked.has(p.slug) || p.tvl_usd >= snapshot.floor_usd) continue;
    const reason = skipReason(p);
    if (reason === null) continue;
    excluded[reason]++;
    excluded.total++;
  }
  const bundle: RadarBundle = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: tuning,
    model_version: MODEL_LABEL,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_median_multiple: to6dp(globalMedian),
    comp_peer_count: peers.length,
    excluded,
    rows: board.map(compactRow),
    live,
  };
  return { board, bundle };
}

/** The snapshot out of a file's text, refused unless it has the shape the model scores. */
export function decodeSnapshot(text: string): SnapshotDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotProblem('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotProblem('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotProblem('snapshot.json carries no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotProblem('snapshot.json carries no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotProblem('snapshot.json carries no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotProblem('snapshot.json carries no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotProblem('snapshot.json carries no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotProblem(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotProblem(`snapshot.json's protocol ${i} is missing a slug, a name or a TVL`);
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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared value, and farm steps. */
export function checkBoard(board: BoardEntry[], snapshot: SnapshotDocument): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board is missing ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} reads ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows carry the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} carries ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} carries a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} carries implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function renderDataScript(bundle: RadarBundle): string {
  return `window.RADAR=${JSON.stringify(bundle)};\n`;
}
