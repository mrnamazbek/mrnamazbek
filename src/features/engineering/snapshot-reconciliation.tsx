"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import styles from "./engineering.module.css";

type SnapshotRow = readonly [gameId: string, priceCents: number];
type ScenarioKey = "initial" | "replay" | "duplicates";
type SnapshotSide = "source" | "target";

type DuplicateIssue = {
  readonly side: SnapshotSide;
  readonly gameId: string;
  readonly count: number;
};

type SnapshotPair = {
  readonly source: readonly SnapshotRow[];
  readonly target: readonly SnapshotRow[];
};

const baseSourceRows: readonly SnapshotRow[] = [
  ["orbit-relay", 1299],
  ["riverline", 1599],
  ["signal-vale", 0],
  ["tide-atlas", 2199],
];

const scenarios: Record<ScenarioKey, SnapshotPair> = {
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

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function price(cents: number | undefined) {
  return cents === undefined ? "—" : dollars.format(cents / 100);
}

function isScenarioKey(value: string): value is ScenarioKey {
  return value === "initial" || value === "replay" || value === "duplicates";
}

function findDuplicates(rows: readonly SnapshotRow[], side: SnapshotSide): DuplicateIssue[] {
  const counts: Record<string, number> = Object.create(null);
  for (const [gameId] of rows) {
    counts[gameId] = (counts[gameId] ?? 0) + 1;
  }
  return Object.keys(counts)
    .filter((gameId) => counts[gameId] > 1)
    .sort()
    .map((gameId) => ({ side, gameId, count: counts[gameId] }));
}

function reconcileSnapshots(sourceRows: readonly SnapshotRow[], targetRows: readonly SnapshotRow[]) {
  const duplicates = [
    ...findDuplicates(sourceRows, "source"),
    ...findDuplicates(targetRows, "target"),
  ];
  if (duplicates.length > 0) {
    return { valid: false as const, duplicates };
  }

  const source = new Map(sourceRows);
  const target = new Map(targetRows);
  const keys = [...new Set([...source.keys(), ...target.keys()])].sort();
  const rows = keys.map((key) => ({ key, sourcePrice: source.get(key), targetPrice: target.get(key) }));
  const differences = rows.filter(({ sourcePrice, targetPrice }) => sourcePrice !== targetPrice);

  return {
    valid: true as const,
    sourceCount: source.size,
    targetCount: target.size,
    rows,
    differences,
  };
}

export function SnapshotReconciliation() {
  const [run, setRun] = useState<ScenarioKey>("initial");
  const [showMatches, setShowMatches] = useState(false);
  const { source: sourceRows, target: targetRows } = scenarios[run];
  const result = reconcileSnapshots(sourceRows, targetRows);
  const visibleRows = result.valid ? (showMatches ? result.rows : result.differences) : [];

  return (
    <section className={styles.reconciliation} id="snapshot-reconciliation" aria-labelledby="snapshot-reconciliation-title">
      <h2 id="snapshot-reconciliation-title">Reconcile a catalog backfill</h2>
      <p>Compare prices by game ID before and after replaying a load. The demo uses fictional rows.</p>
      <div className={styles.reconciliationControls}>
        <label>
          Target snapshot
          <select
            value={run}
            onChange={(event) => {
              if (isScenarioKey(event.target.value)) setRun(event.target.value);
            }}
          >
            <option value="initial">Initial load</option>
            <option value="replay">After replay</option>
            <option value="duplicates">Duplicate IDs</option>
          </select>
        </label>
        <label className={styles.checkbox}>
          <input type="checkbox" checked={showMatches} onChange={(event) => setShowMatches(event.target.checked)} />
          Show matching rows
        </label>
      </div>
      <div className={result.valid ? styles.reconciliationSummary : styles.reconciliationBlocked} role="status">
        {result.valid ? (
          <p>
            {result.sourceCount} source rows · {result.targetCount} target rows · {result.differences.length} differences
          </p>
        ) : (
          <>
            <p>Reconciliation blocked: duplicate game IDs found.</p>
            <ul className={styles.reconciliationIssues}>
              {result.duplicates.map(({ side, gameId, count }) => (
                <li key={`${side}-${gameId}`}>
                  {gameId} ({side}, {count} rows)
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {result.valid ? (
        visibleRows.length > 0 ? (
          <table className={styles.reconciliationTable} aria-label="Snapshot prices by game ID">
            <thead>
              <tr><th scope="col">Game ID</th><th scope="col">Source</th><th scope="col">Target</th><th scope="col">Result</th></tr>
            </thead>
            <tbody>
              {visibleRows.map(({ key, sourcePrice, targetPrice }) => (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{price(sourcePrice)}</td>
                  <td>{price(targetPrice)}</td>
                  <td>
                    {sourcePrice === undefined ? "Target only"
                      : targetPrice === undefined ? "Source only"
                      : sourcePrice === targetPrice ? "Match"
                      : "Price differs"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Every source row matches its target row by ID and price.</p>
        )
      ) : null}
      <a className="text-link" href="https://github.com/erezsh/reladiff">
        Explore RelaDiff on GitHub <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </section>
  );
}
