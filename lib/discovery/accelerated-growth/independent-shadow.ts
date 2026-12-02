import type { DynamicUniverseStock, MarketCapBucket } from "../dynamic-universe";
import { passesAgTradabilityGate } from "./discovery";

/**
 * A fixed-cost, independently selected FUNDAMENTAL EVALUATION sample.
 *
 * The universe screener contains no growth, margins, or earnings data.
 * Therefore sector diversification is a coverage design, NOT a claim
 * to rank firms by fundamentals before the vendor evaluation happens.
 *
 * Run on the same dated universe as incumbent Discovery; the production
 * selector and its evaluation limit are never modified.
 */
export const AG_INDEPENDENT_SHADOW_BUDGET = 22;
export const AG_INDEPENDENT_SHADOW_BUCKET_BUDGETS: Record<MarketCapBucket, number> = {
  small: 8, mid: 8, large: 4, mega: 2,
};

const bucketOrder: MarketCapBucket[] = ["small", "mid", "large", "mega"];

// A stable mixing hash prevents an alphabetical or market-cap ordering bias.
// It is NOT a predictive signal; names can vary as the universe changes.
function hashTicker(symbol: string): number {
  let hash = 2166136261;
  for (const char of symbol) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export type AgIndependentShadowManifest = {
  method: "AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1";
  requestedBudget: number;
  sampleCount: number;
  eligibleUniverseCount: number;
  incumbentCount: number;
  availableOmittedCount: number;
  complete: boolean;
  selected: Array<{
    symbol: string;
    bucket: MarketCapBucket;
    sector: string;
    industry: string | null;
    selectionMethod: "SECTOR_ROUND_ROBIN_STABLE_HASH";
  }>;
  countsByBucket: Record<MarketCapBucket, number>;
  countsBySector: Record<string, number>;
};

export function buildAgIndependentShadowManifest(
  universe: readonly DynamicUniverseStock[],
  incumbentSymbols: readonly string[],
): AgIndependentShadowManifest {
  const excluded = new Set(incumbentSymbols.map(s => s.trim().toUpperCase()));
  const eligible = new Map<string, DynamicUniverseStock>();
  for (const stock of universe) {
    const symbol = stock.ticker.trim().toUpperCase();
    if (!passesAgTradabilityGate(stock) || !/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)) continue;
    if (!eligible.has(symbol)) eligible.set(symbol, stock);
  }
  const omitted = [...eligible.values()].filter(s => !excluded.has(s.ticker.toUpperCase()));
  const chosen: AgIndependentShadowManifest["selected"] = [];
  const countsByBucket: Record<MarketCapBucket, number> = { small: 0, mid: 0, large: 0, mega: 0 };
  const countsBySector: Record<string, number> = {};

  for (const bucket of bucketOrder) {
    const sectorGroups = new Map<string, DynamicUniverseStock[]>();
    for (const stock of omitted.filter(s => s.marketCapBucket === bucket)) {
      const sector = stock.sector?.trim() || "Unknown";
      if (!sectorGroups.has(sector)) sectorGroups.set(sector, []);
      sectorGroups.get(sector)!.push(stock);
    }
    for (const stocks of sectorGroups.values()) {
      stocks.sort((a, b) => hashTicker(a.ticker) - hashTicker(b.ticker) ||
        a.ticker.localeCompare(b.ticker));
    }
    // Equal sector representation on the first circuit, then repeat;
    // choose sectors with fewer total shadow picks first on each circuit.
    const remaining = AG_INDEPENDENT_SHADOW_BUCKET_BUDGETS[bucket];
    for (let slot = 0; slot < remaining; slot += 1) {
      const available = [...sectorGroups.entries()].filter(([, stocks]) => stocks.length > 0);
      if (available.length === 0) break;
      available.sort(([sectorA], [sectorB]) =>
        (countsBySector[sectorA] ?? 0) - (countsBySector[sectorB] ?? 0) ||
        hashTicker(sectorA) - hashTicker(sectorB) || sectorA.localeCompare(sectorB));
      const [sector, stocks] = available[0];
      const stock = stocks.shift()!;
      chosen.push({
        symbol: stock.ticker.toUpperCase(), bucket, sector,
        industry: stock.industry, selectionMethod: "SECTOR_ROUND_ROBIN_STABLE_HASH",
      });
      countsByBucket[bucket] += 1;
      countsBySector[sector] = (countsBySector[sector] ?? 0) + 1;
    }
  }

  return {
    method: "AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1",
    requestedBudget: AG_INDEPENDENT_SHADOW_BUDGET,
    sampleCount: chosen.length,
    eligibleUniverseCount: eligible.size,
    incumbentCount: [...excluded].filter(s => eligible.has(s)).length,
    availableOmittedCount: omitted.length,
    complete: chosen.length === AG_INDEPENDENT_SHADOW_BUDGET,
    selected: chosen,
    countsByBucket, countsBySector,
  };
}
