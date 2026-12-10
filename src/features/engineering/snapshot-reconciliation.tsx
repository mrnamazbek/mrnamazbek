"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import styles from "./engineering.module.css";
import {
  isScenarioKey,
  reconcileSnapshots,
  STEAM_SCENARIOS,
  type ScenarioKey,
} from "./steam-reconciliation";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function price(cents: number | undefined) {
  return cents === undefined ? "—" : dollars.format(cents / 100);
}

export function SnapshotReconciliation() {
  const [run, setRun] = useState<ScenarioKey>("initial");
  const [showMatches, setShowMatches] = useState(false);
  const { source: sourceRows, target: targetRows } = STEAM_SCENARIOS[run];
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
