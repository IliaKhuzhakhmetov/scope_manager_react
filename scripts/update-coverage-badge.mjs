import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const workspaceRoot = process.cwd();
const summaries = [
  readCoverageSummary('packages/core/coverage/coverage-summary.json'),
  readCoverageSummary('packages/react/coverage/coverage-summary.json'),
];

const totals = summaries.reduce(
  (aggregate, summary) => ({
    covered: aggregate.covered + summary.total.lines.covered,
    total: aggregate.total + summary.total.lines.total,
  }),
  { covered: 0, total: 0 },
);

if (totals.total === 0) {
  throw new Error('Coverage total is 0. Run `pnpm coverage` before updating the badge.');
}

const coveragePct = roundToTwoDecimals((totals.covered / totals.total) * 100);
const badge = `![Coverage](https://img.shields.io/badge/coverage-${encodeURIComponent(`${coveragePct}%`)}-${getBadgeColor(coveragePct)})`;
const readmePath = resolve(workspaceRoot, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
const nextReadme = replaceBetweenMarkers(
  readme,
  '<!-- coverage-badge:start -->',
  '<!-- coverage-badge:end -->',
  badge,
);

writeFileSync(readmePath, nextReadme);
console.log(`Updated README coverage badge to ${coveragePct}%.`);

function readCoverageSummary(relativePath) {
  const filePath = resolve(workspaceRoot, relativePath);
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function roundToTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

function getBadgeColor(coveragePct) {
  if (coveragePct >= 95) {
    return 'brightgreen';
  }

  if (coveragePct >= 90) {
    return 'green';
  }

  if (coveragePct >= 80) {
    return 'yellowgreen';
  }

  if (coveragePct >= 70) {
    return 'yellow';
  }

  if (coveragePct >= 60) {
    return 'orange';
  }

  return 'red';
}

function replaceBetweenMarkers(source, startMarker, endMarker, replacement) {
  const startIndex = source.indexOf(startMarker);
  const endIndex = source.indexOf(endMarker);

  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    throw new Error('README coverage badge markers were not found.');
  }

  const prefix = source.slice(0, startIndex + startMarker.length);
  const suffix = source.slice(endIndex);

  return `${prefix}\n${replacement}\n${suffix}`;
}
