// JetFax Safety Score engine.
//
// Produces a transparent, explainable 0-100 score (with a letter grade)
// from the public-record signals we collect for an aircraft. The goal is a
// "Carfax rating" for airplanes: a customer chartering an empty leg should
// be able to glance at a grade and drill into exactly why.
//
// Every factor is intentionally explainable — we never return a black-box
// number. Weights are tuned so that safety-critical signals (accidents,
// open airworthiness directives) dominate.

import type { Aircraft, SafetyScore, SafetyBreakdown } from "./types";

const CURRENT_YEAR = 2026;

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function scoreAccidents(a: Aircraft): SafetyBreakdown {
  let score = 100;
  let detail = "No accidents or incidents on record.";
  if (a.accidents.length > 0) {
    const parts: string[] = [];
    for (const acc of a.accidents) {
      if (acc.injuries === "Fatal") score -= 60;
      else if (acc.injuries === "Serious") score -= 35;
      else if (acc.injuries === "Minor") score -= 15;

      if (acc.severity === "Destroyed") score -= 50;
      else if (acc.severity === "Substantial") score -= 25;
      else if (acc.severity === "Minor") score -= 10;

      if (acc.repaired) score += 8; // documented, certified repair recovers some trust
      parts.push(`${acc.date.slice(0, 4)} ${acc.phase.toLowerCase()} event (${acc.severity.toLowerCase()} damage)`);
    }
    detail = `${a.accidents.length} NTSB record${a.accidents.length > 1 ? "s" : ""}: ${parts.join("; ")}.`;
  }
  return { label: "Accident & Incident History", score: clamp(score), weight: 0.32, detail };
}

function scoreAirworthiness(a: Aircraft): SafetyBreakdown {
  const open = a.airworthinessDirectives.filter((d) => d.status === "Open").length;
  const recurring = a.airworthinessDirectives.filter((d) => d.recurring).length;
  let score = 100 - open * 30;
  let detail: string;
  if (open === 0) {
    detail = `All applicable Airworthiness Directives complied with (${recurring} recurring, up to date).`;
  } else {
    score -= 5;
    detail = `${open} open Airworthiness Directive${open > 1 ? "s" : ""} awaiting compliance — a safety-critical gap.`;
  }
  if (a.registration.status !== "Valid") {
    score -= 25;
    detail += ` Registration status is ${a.registration.status}.`;
  }
  return { label: "Airworthiness & Compliance", score: clamp(score), weight: 0.24, detail };
}

function scoreMaintenance(a: Aircraft): SafetyBreakdown {
  const inspections = a.maintenance
    .filter((m) => m.type.includes("Inspection"))
    .sort((x, y) => y.date.localeCompare(x.date));
  const last = inspections[0];
  let score = 70;
  let detail = "Limited maintenance history on file.";
  if (last) {
    const monthsSince =
      (Date.parse(`${CURRENT_YEAR}-08-01`) - Date.parse(last.date)) / (1000 * 60 * 60 * 24 * 30);
    if (monthsSince <= 12) score = 100;
    else if (monthsSince <= 18) score = 82;
    else if (monthsSince <= 24) score = 60;
    else score = 35;

    const failed = a.maintenance.filter((m) => !m.passed).length;
    score -= failed * 12;

    detail = `Last inspection: ${last.type} on ${last.date} at ${last.facility} (${Math.round(
      monthsSince,
    )} months ago). ${a.maintenance.length} logged maintenance events${
      failed ? `, ${failed} with open findings` : ", all passed"
    }.`;
  }
  return { label: "Maintenance Currency", score: clamp(score), weight: 0.22, detail };
}

function scoreAge(a: Aircraft): SafetyBreakdown {
  const age = CURRENT_YEAR - a.specs.yearManufactured;
  // Business jets are routinely safe well past 20 years with good upkeep;
  // age is a soft signal, not a hard penalty.
  const hoursPerYear = a.totalAirframeHours / Math.max(age, 1);
  let score = clamp(100 - age * 1.8);
  let detail = `${age} years old (${a.specs.yearManufactured}), ${a.totalAirframeHours.toLocaleString()} airframe hours (~${Math.round(
    hoursPerYear,
  )} hrs/yr).`;
  if (hoursPerYear > 700) {
    score -= 10;
    detail += " High annual utilization — verify component life-limits.";
  }
  return { label: "Airframe Age & Utilization", score: clamp(score), weight: 0.12, detail };
}

function scoreProvenance(a: Aircraft): SafetyBreakdown {
  const owners = a.ownership.length;
  let score = clamp(100 - Math.max(0, owners - 2) * 12);
  let detail = `${owners} owner${owners > 1 ? "s" : ""} on record.`;
  if (a.damageDisclosed) {
    score -= 15;
    detail += " Prior damage disclosed in records.";
  }
  if (owners <= 2) detail += " Stable ownership history.";
  else if (owners >= 5) detail += " Frequent ownership changes — worth a closer look.";
  return { label: "Ownership & Provenance", score: clamp(score), weight: 0.1, detail };
}

export function computeSafetyScore(a: Aircraft): SafetyScore {
  const breakdown: SafetyBreakdown[] = [
    scoreAccidents(a),
    scoreAirworthiness(a),
    scoreMaintenance(a),
    scoreAge(a),
    scoreProvenance(a),
  ];

  const totalWeight = breakdown.reduce((s, b) => s + b.weight, 0);
  const weighted = breakdown.reduce((s, b) => s + b.score * b.weight, 0) / totalWeight;
  const score = Math.round(clamp(weighted));

  const grade: SafetyScore["grade"] =
    score >= 95 ? "A+" : score >= 88 ? "A" : score >= 78 ? "B" : score >= 65 ? "C" : score >= 50 ? "D" : "F";

  const headline =
    score >= 88
      ? "Excellent record — clean history with current inspections and full compliance."
      : score >= 78
        ? "Solid record — well-maintained with minor items to review."
        : score >= 65
          ? "Fair record — review the flagged items before you fly."
          : "Elevated risk — significant history items. Diligence strongly advised.";

  return { score, grade, headline, breakdown };
}
