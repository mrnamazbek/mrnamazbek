export type SnapshotRow = readonly [gameId: string, priceCents: number];
export type ScenarioKey = "initial" | "replay" | "duplicates";
export type SnapshotSide = "source" | "target";
export type SnapshotSize = 4 | 10000;

export type DuplicateIssue = {
  readonly side: SnapshotSide;
  readonly gameId: string;
  readonly count: number;
};

export type SnapshotPair = {
  readonly source: readonly SnapshotRow[];
  readonly target: readonly SnapshotRow[];
};

export type ReconciledRow = {
  readonly key: string;
  readonly sourcePrice: number | undefined;
  readonly targetPrice: number | undefined;
};

export type ReconciliationDetailResult =
  | {
      readonly valid: false;
      readonly duplicates: readonly DuplicateIssue[];
    }
  | {
      readonly valid: true;
      readonly sourceCount: number;
      readonly targetCount: number;
      readonly rows: readonly ReconciledRow[];
      readonly differences: readonly ReconciledRow[];
    };

export type ReconciliationCompleteResponse = {
  readonly status: "complete";
  readonly sourceRows: number;
  readonly targetRows: number;
  readonly matching: number;
  readonly changed: number;
  readonly sourceOnly: number;
  readonly targetOnly: number;
  readonly duplicates: readonly DuplicateIssue[];
};

export type ReconciliationBlockedResponse = {
  readonly status: "blocked";
  readonly sourceRows: number;
  readonly targetRows: number;
  readonly duplicates: readonly DuplicateIssue[];
};

export type ReconciliationApiResponse =
  | ReconciliationCompleteResponse
  | ReconciliationBlockedResponse;

export const DEFAULT_SCENARIO: ScenarioKey = "initial";
export const SMALL_SNAPSHOT_SIZE = 4 as const;
export const LARGE_SNAPSHOT_SIZE = 10000 as const;

const baseSourceRows: readonly SnapshotRow[] = [
  ["orbit-relay", 1299],
  ["riverline", 1599],
  ["signal-vale", 0],
  ["tide-atlas", 2199],
];

export const STEAM_SCENARIOS: Record<ScenarioKey, SnapshotPair> = {
  initial: {
    source: baseSourceRows,
    target: [
      ["mosaic-run", 499],
      ["orbit-relay", 1299],
      ["riverline", 1499],
      ["signal-vale", 0],
    ],
  },
  replay: {
    source: baseSourceRows,
    target: [
      ["signal-vale", 0],
      ["tide-atlas", 2199],
      ["riverline", 1599],
      ["orbit-relay", 1299],
    ],
  },
  duplicates: {
    source: [
      ["orbit-relay", 1299],
      ["riverline", 1599],
      ["riverline", 1699],
      ["signal-vale", 0],
    ],
    target: [
      ["orbit-relay", 1299],
      ["orbit-relay", 1399],
      ["riverline", 1599],
      ["signal-vale", 0],
    ],
  },
};

let largeScenariosCache: Record<ScenarioKey, SnapshotPair> | null = null;

function buildLargeScenarios(): Record<ScenarioKey, SnapshotPair> {
  const extraCount = LARGE_SNAPSHOT_SIZE - SMALL_SNAPSHOT_SIZE;
  const syntheticSource = new Array<SnapshotRow>(extraCount);
  const syntheticTarget = new Array<SnapshotRow>(extraCount);

  for (let i = 0; i < extraCount; i += 1) {
    const index = i + 1;
    const gameId = `catalog-${String(index).padStart(5, "0")}`;
    const priceCents = index % 10 === 0 ? 0 : ((index * 37) % 6900) + 99;
    const row: SnapshotRow = [gameId, priceCents];
    syntheticSource[i] = row;
    syntheticTarget[extraCount - 1 - i] = row;
  }

  return {
    initial: {
      source: [...STEAM_SCENARIOS.initial.source, ...syntheticSource],
      target: [...STEAM_SCENARIOS.initial.target, ...syntheticTarget],
    },
    replay: {
      source: [...STEAM_SCENARIOS.replay.source, ...syntheticSource],
      target: [...STEAM_SCENARIOS.replay.target, ...syntheticTarget],
    },
    duplicates: {
      source: [...STEAM_SCENARIOS.duplicates.source, ...syntheticSource],
      target: [...STEAM_SCENARIOS.duplicates.target, ...syntheticTarget],
    },
  };
}

export function isScenarioKey(value: string): value is ScenarioKey {
  return value === "initial" || value === "replay" || value === "duplicates";
}

export function getSteamSnapshotPair(
  scenario: ScenarioKey,
  size: SnapshotSize,
): SnapshotPair {
  if (size === SMALL_SNAPSHOT_SIZE) {
    return STEAM_SCENARIOS[scenario];
  }
  if (largeScenariosCache === null) {
    largeScenariosCache = buildLargeScenarios();
  }
  return largeScenariosCache[scenario];
}

export function findDuplicates(
  rows: readonly SnapshotRow[],
  side: SnapshotSide,
): DuplicateIssue[] {
  const counts = new Map<string, number>();
  let hasDuplicates = false;

  for (const [gameId] of rows) {
    const nextCount = (counts.get(gameId) ?? 0) + 1;
    counts.set(gameId, nextCount);
    if (nextCount === 2) {
      hasDuplicates = true;
    }
  }

  if (!hasDuplicates) {
    return [];
  }

  const issues: DuplicateIssue[] = [];
  for (const [gameId, count] of counts) {
    if (count > 1) {
      issues.push({ side, gameId, count });
    }
  }

  issues.sort((a, b) => (a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0));
  return issues;
}

export function reconcileSnapshots(
  sourceRows: readonly SnapshotRow[],
  targetRows: readonly SnapshotRow[],
): ReconciliationDetailResult {
  const duplicates = [
    ...findDuplicates(sourceRows, "source"),
    ...findDuplicates(targetRows, "target"),
  ];
  if (duplicates.length > 0) {
    return { valid: false, duplicates };
  }

  const source = new Map(sourceRows);
  const target = new Map(targetRows);
  const keys = [...new Set([...source.keys(), ...target.keys()])].sort();
  const rows = keys.map((key) => ({
    key,
    sourcePrice: source.get(key),
    targetPrice: target.get(key),
  }));
  const differences = rows.filter(
    ({ sourcePrice, targetPrice }) => sourcePrice !== targetPrice,
  );

  return {
    valid: true,
    sourceCount: source.size,
    targetCount: target.size,
    rows,
    differences,
  };
}

export function summarizeReconciliation(
  sourceRows: readonly SnapshotRow[],
  targetRows: readonly SnapshotRow[],
): ReconciliationApiResponse {
  const duplicates = [
    ...findDuplicates(sourceRows, "source"),
    ...findDuplicates(targetRows, "target"),
  ];
  if (duplicates.length > 0) {
    return {
      status: "blocked",
      sourceRows: sourceRows.length,
      targetRows: targetRows.length,
      duplicates,
    };
  }

  const source = new Map<string, number>();
  for (const [gameId, priceCents] of sourceRows) {
    source.set(gameId, priceCents);
  }

  let matching = 0;
  let changed = 0;
  let targetOnly = 0;

  for (const [gameId, targetPrice] of targetRows) {
    const sourcePrice = source.get(gameId);
    if (sourcePrice === undefined) {
      targetOnly += 1;
    } else if (sourcePrice === targetPrice) {
      matching += 1;
    } else {
      changed += 1;
    }
  }

  const sourceOnly = source.size - matching - changed;

  return {
    status: "complete",
    sourceRows: sourceRows.length,
    targetRows: targetRows.length,
    matching,
    changed,
    sourceOnly,
    targetOnly,
    duplicates: [],
  };
}
