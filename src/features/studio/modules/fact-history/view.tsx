"use client";

import { useId, useState } from "react";
import type { ModuleViewProps } from "../types";
import studio from "../../components/studio.module.css";
import styles from "../../components/workbench.module.css";
import {
  DEFAULT_AS_OF_DATE,
  SAMPLE_DATES,
  SPENDING_LIMIT_WINDOWS,
  getWindowStatusAsOf,
  queryFactAsOf,
  type WindowStatus,
} from "./model";

const STATUS_LABELS: Record<WindowStatus, string> = {
  active: "Active as of date",
  superseded: "Superseded",
  future: "Not yet effective",
  unknown: "Waiting for valid date",
};

export default function FactHistoryView({ definition }: ModuleViewProps) {
  const [asOfDate, setAsOfDate] = useState<string>(DEFAULT_AS_OF_DATE);
  const headingId = useId();
  const historyId = useId();
  const dateInputId = useId();
  const dateHintId = useId();
  const dateErrorId = useId();

  const result = queryFactAsOf(asOfDate, SPENDING_LIMIT_WINDOWS);
  const isInvalid = result.status === "invalid";

  return (
    <section className={studio.workbench} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <div>
          <p className={studio.eyebrow}>
            <span className={studio.dot} aria-hidden="true" />
            <span>Temporal fact query</span>
          </p>
          <h2 id={headingId}>{definition.title}</h2>
        </div>
        <span className={studio.badge}>{definition.boundary}</span>
      </div>

      <p>Pick a date to see the spending limit in effect and the episode that set it.</p>

      <div className={styles.split}>
        <fieldset className={styles.fieldset}>
          <legend>As-of query</legend>

          <div className={styles.field}>
            <label htmlFor={dateInputId}>As-of date (YYYY-MM-DD)</label>
            <input
              id={dateInputId}
              name="as-of-date"
              type="date"
              value={asOfDate}
              onChange={(event) => setAsOfDate(event.target.value)}
              aria-describedby={
                isInvalid ? `${dateHintId} ${dateErrorId}` : dateHintId
              }
              aria-invalid={isInvalid}
            />
            <p id={dateHintId} className={styles.subtle}>
              Use a sample below to jump to a change in the timeline.
            </p>
            {isInvalid ? (
              <p
                id={dateErrorId}
                className={styles.fieldError}
                role="alert"
              >
                {result.message}
              </p>
            ) : null}
          </div>

          <div
            className={styles.tabs}
            role="group"
            aria-label="Sample boundary dates"
          >
            {SAMPLE_DATES.map((sample) => (
              <button
                key={sample.date}
                type="button"
                aria-pressed={asOfDate === sample.date}
                onClick={() => setAsOfDate(sample.date)}
              >
                {sample.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setAsOfDate(DEFAULT_AS_OF_DATE)}>
            Reset demo
          </button>
        </fieldset>

        <aside
          className={styles.inspector}
          aria-label="Current as-of fact"
          aria-live="polite"
        >
          <p className={studio.eyebrow}>
            <span>
              {result.status === "invalid"
                ? "Invalid date"
                : `As of ${result.asOfDate}`}
            </span>
          </p>

          {result.status === "found" ? (
            <>
              <h3>{result.fact.valueLabel}</h3>
              <dl className={styles.facts}>
                <div>
                  <dt>Fact</dt>
                  <dd>{result.fact.factName}</dd>
                </div>
                <div>
                  <dt>Episode</dt>
                  <dd className={studio.mono}>{result.fact.episodeId}</dd>
                </div>
                <div>
                  <dt>Effective date</dt>
                  <dd className={studio.mono}>{result.fact.effectiveDate}</dd>
                </div>
                <div>
                  <dt>Validity window</dt>
                  <dd className={studio.mono}>{result.fact.windowLabel}</dd>
                </div>
              </dl>
            </>
          ) : result.status === "empty" ? (
            <div className={styles.empty}>
              <span aria-hidden="true">—</span>
              <h3>{result.label}</h3>
              <p>
                No synthetic spending limit is effective on{" "}
                <span className={studio.mono}>{result.asOfDate}</span>. The
                first episode (
                <span className={studio.mono}>{result.firstEpisodeId}</span>)
                takes effect on{" "}
                <span className={studio.mono}>
                  {result.firstEffectiveDate}
                </span>
                .
              </p>
            </div>
          ) : (
            <div className={`${studio.status} ${studio.error}`} role="alert">
              {result.message}
            </div>
          )}
        </aside>
      </div>

      <section className={studio.panel} aria-labelledby={historyId}>
        <h3 id={historyId}>Event history</h3>
        <ol className={styles.list}>
          {SPENDING_LIMIT_WINDOWS.map((entry) => {
            const status = getWindowStatusAsOf(entry, asOfDate);
            return (
              <li
                className={styles.row}
                key={entry.episodeId}
                aria-current={status === "active" ? "true" : undefined}
              >
                <div>
                  <strong>{entry.valueLabel}</strong>
                  <p className={studio.mono}>
                    <time dateTime={entry.effectiveDate}>{entry.effectiveDate}</time>
                    {" · "}{entry.episodeId}
                  </p>
                  <p className={styles.subtle}>{STATUS_LABELS[status]}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </section>
  );
}
