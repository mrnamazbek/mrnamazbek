import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./github-picks.module.css";

const groups = [
  {
    title: "Data engineering",
    repositories: [
      ["RelaDiff", "erezsh/reladiff", "Compare rows by key across databases before signing off on a migration or backfill."],
      ["pg-index-health", "mfvanek/pg-index-health", "Use its PostgreSQL schema checks to build a review checklist for indexes and constraints."],
      ["StarRocks", "StarRocks/starrocks", "Explore how an analytical engine queries lakehouse tables and accelerates repeated workloads."],
    ],
  },
  {
    title: "Software engineering",
    repositories: [
      ["Modern Web Guidance", "GoogleChrome/modern-web-guidance", "Find concrete patterns for responsive interactions, accessible interfaces, and browser APIs."],
      ["FastAPI Best Practices", "zhanymkanov/fastapi-best-practices", "Study how a larger API organizes domain modules, dependencies, and validation."],
      ["Build Your Own X", "codecrafters-io/build-your-own-x", "Follow an implementation of a database or interpreter to learn how it works under the hood."],
    ],
  },
  {
    title: "AI engineering",
    repositories: [
      ["Made With ML", "GokuMohandas/Made-With-ML", "Trace a model from data preparation to evaluation, serving, and monitoring."],
      ["Graphiti", "getzep/graphiti", "See how an agent can retrieve what was true at a given time and trace facts back to their source."],
      ["Hindsight", "hindsightai/hindsight", "Explore how agent memory can retain experiences, retrieve context, and reflect on what it learned."],
    ],
  },
] as const;

export function GitHubPicks() {
  return (
    <section className={styles.shelf} id="github-picks" aria-labelledby="github-picks-title">
      <header className={styles.heading}>
        <div>
          <h2 id="github-picks-title">GitHub picks</h2>
          <p>Selected repositories from my GitHub stars, with a starting point for each.</p>
        </div>
        <Link href="/projects/steam-data-pipeline#snapshot-reconciliation" className={styles.link}>
          Try a snapshot comparison <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <div className={styles.groups}>
        {groups.map(({ title, repositories }) => (
          <div className={styles.group} key={title}>
            <h3>{title}</h3>
            <ul>
              {repositories.map(([name, repository, note]) => (
                <li key={repository}>
                  <a href={`https://github.com/${repository}`} className={styles.link}>
                    {name} <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                  <p>{note}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
