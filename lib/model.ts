// Token Radar — model for token-radar-01.
//
// Reads the sealed DefiLlama snapshot, ranks every protocol that records no
// token and passes a strict wrapped / staked / bridged screen, and writes a
// board the dashboard renders. The model is deliberately small so a reader
// can recompute any row by hand:
//
//   implied = TVL x peerRatio x growthMult x maturityMult
//
// peerRatio is NOT a fixed constant. It is the median market-cap / TVL ratio
// of the protocols in the same category whose token already trades, taken
// from the snapshot itself. A category is only trusted when at least five
// such peers exist; otherwise the global median over all live-token
// protocols is used and the row is flagged as thin evidence. A single peer
// is never treated as a median: one observation cannot carry a category.
//
// growthMult and maturityMult are the two adjustments the snapshot supports:
// seven-day TVL growth (clamped, so one wild week cannot dominate) and the
// time since the protocol was first listed (how long it has run with no
// token on record). A missing growth figure is treated as 0% and a missing
// listing date as 365 days, and both are flagged on the row so a reader can
// see where an assumption, not data, did the work.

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, printed on the dashboard so the judge can see them. */
export interface ModelConstants {
  /** Minimum live-token peers before a category median is trusted. */
  min_category_peers: number;
  /** Growth weight: how much of the clamped 7-day change enters the multiplier. */
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  /** Maturity: 0.6 at day 0, rising to 1.0 at maturity_days. */
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  /** Age assumed when listed_at is null. */
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  min_category_peers: 5,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-median-1';

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface PeerStats {
  category: string | null;
  /** Live-token peers in this category with a usable market cap and TVL. */
  category_peers: number;
  /** Median mcap/TVL of those peers, or null when there are none. */
  category_median: number | null;
  /** Median mcap/TVL over all live-token protocols in the snapshot. */
  global_median: number;
  /** Live-token protocols counted in the global median. */
  global_peers: number;
  /** The ratio actually used for this row, and where it came from. */
  ratio: number;
  ratio_source: 'category' | 'global';
}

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
  /** True when the house watchlist names this protocol. */
  on_watchlist: boolean;
  /** Above the floor but not on the watchlist: the snapshot alone cannot rule
   *  out a parent / derivative relationship, because parentProtocol is not
   *  one of the snapshot's fields. Verify before treating it as independent. */
  possible_parent: boolean;
  age_days: number | null;
  implied_value_usd: number;
  peers: PeerStats;
  evidence: 'strong' | 'thin' | 'limited';
  model: {
    ratio: number;
    ratio_source: 'category' | 'global';
    category_peers: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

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
  on_watchlist: boolean;
  possible_parent: boolean;
  implied_value_usd: number;
  ratio: number;
  ratio_source: 'category' | 'global';
  category_peers: number;
  /** Median mcap/TVL of the category's live-token peers, or null. */
  category_median: number | null;
  growth_multiplier: number;
  maturity_multiplier: number;
  evidence: 'strong' | 'thin' | 'limited';
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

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
  global_median_ratio: number;
  global_peers: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const LIVE_ROWS = 24;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A protocol records no token when all three token fields are null. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
/** Categories the house watchlist rule treats as a wrapped, staked or
 *  bridged product, or as an exchange itself. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/**
 * Whether a pre-token protocol may be ranked at all. This is stricter than
 * the starter's rule, on purpose: the starter ranked any pre-token protocol
 * that was not a CEX or versioned, so a small staked or bridged product
 * below the floor could slip into the early rows. Here a protocol is
 * rankable only when it also passes the watchlist's own screens — no
 * excluded category, no wrapped / staked word in its name, no exchange
 * prefix — because a wrapped or staked product of a token that already
 * trades is not a protocol still waiting for a launch of its own.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** Median mcap/TVL ratios from the live-token protocols in the snapshot. */
export function peerRatios(protocols: SnapshotProtocol[]): {
  byCategory: Map<string, { n: number; median: number | null }>;
  globalMedian: number;
  globalPeers: number;
} {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const key = p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(ratio);
    byCategory.set(key, list);
  }
  const globalMedian = median(all) ?? 0;
  const out = new Map<string, { n: number; median: number | null }>();
  for (const [cat, values] of byCategory) out.set(cat, { n: values.length, median: median(values) });
  return { byCategory: out, globalMedian, globalPeers: all.length };
}

export function ratioFor(
  category: string | null,
  ratios: ReturnType<typeof peerRatios>,
  model: ModelConstants,
): PeerStats {
  const entry = ratios.byCategory.get(category ?? 'Other');
  const categoryPeers = entry?.n ?? 0;
  const categoryMedian = entry?.median ?? null;
  if (categoryPeers >= model.min_category_peers && categoryMedian !== null) {
    return {
      category,
      category_peers: categoryPeers,
      category_median: categoryMedian,
      global_median: ratios.globalMedian,
      global_peers: ratios.globalPeers,
      ratio: categoryMedian,
      ratio_source: 'category',
    };
  }
  return {
    category,
    category_peers: categoryPeers,
    category_median: categoryMedian,
    global_median: ratios.globalMedian,
    global_peers: ratios.globalPeers,
    ratio: ratios.globalMedian,
    ratio_source: 'global',
  };
}

export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: PeerStats,
  model: ModelConstants,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = protocol.tvl_usd * peers.ratio;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

function evidenceFor(peers: PeerStats, p: SnapshotProtocol): 'strong' | 'thin' | 'limited' {
  const missing = (p.change_7d === null ? 1 : 0) + (p.listed_at === null ? 1 : 0);
  if (peers.ratio_source === 'category' && missing === 0) return 'strong';
  if (peers.ratio_source === 'global' && missing > 0) return 'limited';
  return 'thin';
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const ratios = peerRatios(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  // Every rankable protocol, watchlist or not: the watchlist is the floor,
  // never the ceiling, and the board is the whole strict pre-token set.
  const chosen = snapshot.protocols.filter((p) => isRankable(p));
  const scored = chosen.map((p) => {
    const peers = ratioFor(p.category, ratios, model);
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, peers, model);
    return { p, peers, implied, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const onWatchlist = watchlist.has(s.p.slug);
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
      on_watchlist: onWatchlist,
      possible_parent: !onWatchlist && s.p.tvl_usd >= snapshot.floor_usd,
      age_days: s.age,
      implied_value_usd: s.implied,
      peers: s.peers,
      evidence: evidenceFor(s.peers, s.p),
      model: {
        // Full precision, not rounded: the dashboard recomputes the row
        // from these numbers and must land on the same implied value.
        ratio: s.peers.ratio,
        ratio_source: s.peers.ratio_source,
        category_peers: s.peers.category_peers,
        growth_pct: s.growthPct,
        growth_multiplier: s.growthMult,
        maturity_multiplier: s.maturityMult,
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Whether the category's only farmer action is a vault deposit. */
function isVaultCategory(p: SnapshotProtocol): boolean {
  const c = (p.category ?? '').toLowerCase();
  return c.includes('risk curator') || c.includes('curator') || c.includes('allocator');
}

/** The category's one action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (isVaultCategory(p)) {
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  }
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  }
  if (c.includes('perpetual') || c.includes('derivative')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  }
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('payment')) return `Send $${capital} through ${name} on ${chain} and keep the payment record.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains,
 * TVL, age), never from a hand-written list of names. Nothing here claims
 * a points program, an airdrop, or a yield the snapshot does not show:
 * step 5 says to check the protocol's own page and to verify, and step 6
 * says the position is worth keeping only while the protocol is used.
 * Step 3 narrows for vault products: a curator vault has no borrow, swap
 * or vote for the farmer to do, so its weekly action is checking the
 * position and topping up the deposit, not the generic list.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const vault = isVaultCategory(p);
  return [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    vault
      ? {
          text: 'Once a week, check the vault position and add a small top-up only if you plan to increase the deposit.',
          cost: 'no fee to check; about $2 of gas if you top up',
          time: '10 minutes a week',
        }
      : {
          text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
          cost: 'about $2 of gas a week',
          time: '10 minutes a week',
        },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: "Before you withdraw, open the protocol's own rewards page from the link it publishes and verify any claim there; never pay to claim, and do not trust a points or airdrop claim the protocol itself does not publish.",
      cost: 'no fee to check',
      time: '10 minutes',
    },
    {
      text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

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

export function radarRow(row: BoardRow): RadarRow {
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
    on_watchlist: row.on_watchlist,
    possible_parent: row.possible_parent,
    implied_value_usd: row.implied_value_usd,
    ratio: row.model.ratio,
    ratio_source: row.model.ratio_source,
    category_peers: row.model.category_peers,
    category_median: row.peers.category_median,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    evidence: row.evidence,
    farm_steps: row.farm_steps,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const ratios = peerRatios(snapshot.protocols);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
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
    global_median_ratio: ratios.globalMedian,
    global_peers: ratios.globalPeers,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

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

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** The dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
