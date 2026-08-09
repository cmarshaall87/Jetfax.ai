// Aircraft data access layer.
//
// -------------------------------------------------------------------------
// PRODUCTION DATA SOURCES (all public record):
//
//   FAA Aircraft Registry — N-Number Inquiry
//     https://registry.faa.gov/aircraftinquiry/  (bulk: releasable aircraft DB)
//     -> registration status, owner, make/model/year, airworthiness date
//
//   FAA Airworthiness Directives (Dynamic Regulatory System / DRS)
//     https://drs.faa.gov/  -> mandatory safety fixes by make/model
//
//   FAA Service Difficulty Reporting System (SDRS)
//     https://sdrs.faa.gov/ -> reported mechanical difficulties
//
//   NTSB Aviation Accident Database & CAROL query
//     https://www.ntsb.gov/Pages/AviationQuery.aspx -> accidents/incidents
//
// The functions below return the same shape those feeds would populate. Today
// they read from an in-memory fixture set so the product is fully demonstrable
// offline; swapping `SEED` for live FAA/NTSB fetchers is a drop-in change that
// requires no UI edits.
// -------------------------------------------------------------------------

import type { Aircraft, AircraftReport } from "./types";
import { computeSafetyScore } from "./safety";

export function normalizeTail(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned) return "";
  // US registrations are the "N-number"; add a leading N if the user omits it
  // and the value looks like a US tail (digit-led).
  if (!cleaned.startsWith("N") && /^\d/.test(cleaned)) return `N${cleaned}`;
  return cleaned;
}

const SEED: Aircraft[] = [
  {
    tail: "N918JF",
    specs: {
      manufacturer: "Gulfstream Aerospace",
      model: "G550",
      yearManufactured: 2014,
      serialNumber: "5412",
      seats: 16,
      engines: 2,
      engineModel: "Rolls-Royce BR710",
      rangeNm: 6750,
      cruiseSpeedKts: 488,
      maxAltitudeFt: 51000,
      category: "Heavy Jet",
    },
    registration: {
      status: "Valid",
      certificateIssued: "2014-03-19",
      expires: "2027-03-31",
      airworthinessDate: "2014-03-19",
      faaRegion: "Southwest",
    },
    totalAirframeHours: 4820,
    totalCycles: 1980,
    ownership: [
      {
        owner: "Meridian Aviation Holdings LLC",
        type: "LLC",
        location: "Wilmington, DE",
        from: "2014-03-19",
        to: "2019-06-01",
        registrationEvent: "New delivery",
      },
      {
        owner: "Summit Peak Charter Group",
        type: "Charter Operator",
        location: "Scottsdale, AZ",
        from: "2019-06-01",
        to: null,
        registrationEvent: "Sale / re-registration",
      },
    ],
    maintenance: [
      {
        date: "2025-11-12",
        type: "Annual Inspection",
        facility: "Gulfstream Service Center — Dallas",
        description: "Annual/12-month inspection completed. No discrepancies.",
        airframeHours: 4790,
        severity: "info",
        passed: true,
      },
      {
        date: "2024-09-02",
        type: "Hot Section Inspection",
        facility: "Rolls-Royce Authorized — Dallas",
        description: "Both engines HSI completed within CorporateCare program.",
        airframeHours: 4310,
        severity: "info",
        passed: true,
      },
      {
        date: "2023-05-18",
        type: "Avionics Upgrade",
        facility: "Gulfstream Service Center — Dallas",
        description: "PlaneView ADS-B Out compliance & FANS 1/A+ upgrade.",
        airframeHours: 3760,
        severity: "info",
        passed: true,
      },
    ],
    airworthinessDirectives: [
      {
        adNumber: "AD 2021-14-05",
        subject: "Rudder actuator inspection — recurring",
        issued: "2021-07-14",
        status: "Recurring",
        recurring: true,
        lastComplied: "2025-11-12",
      },
      {
        adNumber: "AD 2019-03-11",
        subject: "Fuel quantity indication software",
        issued: "2019-02-20",
        status: "Complied",
        recurring: false,
        lastComplied: "2019-06-30",
      },
    ],
    accidents: [],
    damageDisclosed: false,
    availability: {
      charterAvailable: true,
      hourlyRateUsd: 9200,
      forSale: false,
      askingPriceUsd: null,
      acceptsOffers: true,
      operator: "Summit Peak Charter Group",
      emptyLegs: [
        { id: "el-918-1", from: "KSDL — Scottsdale", to: "KTEB — Teterboro", date: "2026-08-14", seats: 14, priceUsd: 21500 },
        { id: "el-918-2", from: "KTEB — Teterboro", to: "KMIA — Miami", date: "2026-08-16", seats: 14, priceUsd: 16800 },
      ],
    },
  },
  {
    tail: "N447CX",
    specs: {
      manufacturer: "Cessna (Textron Aviation)",
      model: "Citation XLS+",
      yearManufactured: 2011,
      serialNumber: "560-6112",
      seats: 9,
      engines: 2,
      engineModel: "Pratt & Whitney PW545C",
      rangeNm: 2100,
      cruiseSpeedKts: 441,
      maxAltitudeFt: 45000,
      category: "Midsize Jet",
    },
    registration: {
      status: "Valid",
      certificateIssued: "2011-08-04",
      expires: "2026-08-31",
      airworthinessDate: "2011-08-04",
      faaRegion: "Great Lakes",
    },
    totalAirframeHours: 6120,
    totalCycles: 4890,
    ownership: [
      { owner: "Lakeshore Industries Inc.", type: "Corporation", location: "Chicago, IL", from: "2011-08-04", to: "2016-02-10", registrationEvent: "New delivery" },
      { owner: "BlueRiver Fractional LLC", type: "Fractional", location: "Columbus, OH", from: "2016-02-10", to: "2021-10-05", registrationEvent: "Sale" },
      { owner: "Anderson Family Trust", type: "Individual", location: "Naperville, IL", from: "2021-10-05", to: null, registrationEvent: "Sale" },
    ],
    maintenance: [
      { date: "2025-03-22", type: "Progressive Inspection", facility: "Textron Service — Chicago", description: "Phase 3 & 4 progressive inspection, gear overhaul completed.", airframeHours: 6040, severity: "info", passed: true },
      { date: "2024-01-15", type: "AD Compliance", facility: "Textron Service — Chicago", description: "Complied with AD 2023-19-08 (elevator trim).", airframeHours: 5720, severity: "minor", passed: true },
      { date: "2022-11-30", type: "Unscheduled Maintenance", facility: "Duncan Aviation — Lincoln", description: "Nose gear steering actuator replaced after ground handling event.", airframeHours: 5210, severity: "minor", passed: true },
    ],
    airworthinessDirectives: [
      { adNumber: "AD 2023-19-08", subject: "Elevator trim tab attachment", issued: "2023-09-25", status: "Complied", recurring: false, lastComplied: "2024-01-15" },
      { adNumber: "AD 2020-06-02", subject: "Engine fuel pump — recurring", issued: "2020-03-11", status: "Recurring", recurring: true, lastComplied: "2025-03-22" },
    ],
    accidents: [],
    damageDisclosed: false,
    availability: {
      charterAvailable: true,
      hourlyRateUsd: 4300,
      forSale: true,
      askingPriceUsd: 5950000,
      acceptsOffers: true,
      operator: "Midwest Jet Access",
      emptyLegs: [
        { id: "el-447-1", from: "KDPA — Chicago", to: "KASE — Aspen", date: "2026-08-11", seats: 7, priceUsd: 9400 },
      ],
    },
  },
  {
    tail: "N203TL",
    specs: {
      manufacturer: "Embraer",
      model: "Phenom 300",
      yearManufactured: 2016,
      serialNumber: "50500-321",
      seats: 8,
      engines: 2,
      engineModel: "Pratt & Whitney PW535E",
      rangeNm: 1971,
      cruiseSpeedKts: 453,
      maxAltitudeFt: 45000,
      category: "Light Jet",
    },
    registration: {
      status: "Valid",
      certificateIssued: "2016-05-27",
      expires: "2026-05-31",
      airworthinessDate: "2016-05-27",
      faaRegion: "Eastern",
    },
    totalAirframeHours: 5240,
    totalCycles: 5010,
    ownership: [
      { owner: "TomrwLaize Air LLC", type: "Charter Operator", location: "Opa-locka, FL", from: "2016-05-27", to: "2020-01-14", registrationEvent: "New delivery" },
      { owner: "Coastal Wings Charter LLC", type: "Charter Operator", location: "Opa-locka, FL", from: "2020-01-14", to: "2022-08-30", registrationEvent: "Sale" },
      { owner: "Apex Air Partners LLC", type: "LLC", location: "Dover, DE", from: "2022-08-30", to: "2024-04-02", registrationEvent: "Sale" },
      { owner: "Skyline Charter Collective", type: "Charter Operator", location: "Fort Lauderdale, FL", from: "2024-04-02", to: null, registrationEvent: "Sale" },
    ],
    maintenance: [
      { date: "2024-02-08", type: "100-Hour Inspection", facility: "Independent MRO — Opa-locka", description: "100-hour inspection. Two squawks deferred to next cycle.", airframeHours: 5060, severity: "minor", passed: false },
      { date: "2022-06-19", type: "Unscheduled Maintenance", facility: "Embraer Service — Fort Lauderdale", description: "Brake assembly and tire replacement after hard landing report.", airframeHours: 4310, severity: "major", passed: true },
    ],
    airworthinessDirectives: [
      { adNumber: "AD 2023-05-14", subject: "Wing spar cap inspection", issued: "2023-03-01", status: "Open", recurring: false },
      { adNumber: "AD 2021-22-09", subject: "Cabin pressure controller software", issued: "2021-11-02", status: "Complied", recurring: false, lastComplied: "2022-01-20" },
    ],
    accidents: [
      {
        ntsbNumber: "ERA22LA318",
        date: "2022-06-11",
        severity: "Substantial",
        injuries: "Minor",
        phase: "Landing",
        summary:
          "Hard landing at destination; main gear and lower fuselage skin substantially damaged. Aircraft repaired and returned to service.",
        probableCause: "Unstabilized approach and excessive sink rate during flare.",
        repaired: true,
      },
    ],
    damageDisclosed: true,
    availability: {
      charterAvailable: true,
      hourlyRateUsd: 3600,
      forSale: false,
      askingPriceUsd: null,
      acceptsOffers: true,
      operator: "Skyline Charter Collective",
      emptyLegs: [
        { id: "el-203-1", from: "KFLL — Fort Lauderdale", to: "KTEB — Teterboro", date: "2026-08-12", seats: 6, priceUsd: 7200 },
      ],
    },
  },
  {
    tail: "N771BM",
    specs: {
      manufacturer: "Bombardier",
      model: "Challenger 350",
      yearManufactured: 2019,
      serialNumber: "20812",
      seats: 10,
      engines: 2,
      engineModel: "Honeywell HTF7350",
      rangeNm: 3200,
      cruiseSpeedKts: 470,
      maxAltitudeFt: 45000,
      category: "Super Midsize Jet",
    },
    registration: {
      status: "Valid",
      certificateIssued: "2019-09-10",
      expires: "2028-09-30",
      airworthinessDate: "2019-09-10",
      faaRegion: "Western-Pacific",
    },
    totalAirframeHours: 2140,
    totalCycles: 980,
    ownership: [
      { owner: "Pacific Crest Management LLC", type: "LLC", location: "Van Nuys, CA", from: "2019-09-10", to: null, registrationEvent: "New delivery" },
    ],
    maintenance: [
      { date: "2026-01-20", type: "Annual Inspection", facility: "Bombardier Service — Van Nuys", description: "12-month inspection completed. No discrepancies noted.", airframeHours: 2110, severity: "info", passed: true },
      { date: "2024-10-05", type: "Avionics Upgrade", facility: "Bombardier Service — Van Nuys", description: "Cabin connectivity & Collins Pro Line Fusion software update.", airframeHours: 1620, severity: "info", passed: true },
    ],
    airworthinessDirectives: [
      { adNumber: "AD 2022-08-19", subject: "Thrust reverser actuator — recurring", issued: "2022-04-27", status: "Recurring", recurring: true, lastComplied: "2026-01-20" },
    ],
    accidents: [],
    damageDisclosed: false,
    availability: {
      charterAvailable: true,
      hourlyRateUsd: 6800,
      forSale: false,
      askingPriceUsd: null,
      acceptsOffers: true,
      operator: "Pacific Crest Aviation",
      emptyLegs: [
        { id: "el-771-1", from: "KVNY — Van Nuys", to: "KLAS — Las Vegas", date: "2026-08-10", seats: 8, priceUsd: 5600 },
        { id: "el-771-2", from: "KLAS — Las Vegas", to: "KSFO — San Francisco", date: "2026-08-13", seats: 8, priceUsd: 8900 },
      ],
    },
  },
];

const INDEX = new Map(SEED.map((a) => [a.tail, a]));

export function getAircraft(tailInput: string): Aircraft | null {
  const tail = normalizeTail(tailInput);
  return INDEX.get(tail) ?? null;
}

export function buildReport(a: Aircraft): AircraftReport {
  const inspections = a.maintenance
    .filter((m) => m.type.includes("Inspection"))
    .sort((x, y) => y.date.localeCompare(x.date));
  return {
    ...a,
    safety: computeSafetyScore(a),
    ownerCount: a.ownership.length,
    lastInspection: inspections[0] ?? null,
    openADs: a.airworthinessDirectives.filter((d) => d.status === "Open").length,
  };
}

export function getReport(tailInput: string): AircraftReport | null {
  const a = getAircraft(tailInput);
  return a ? buildReport(a) : null;
}

export function listAircraft(): AircraftReport[] {
  return SEED.map(buildReport);
}

export function listEmptyLegs() {
  return SEED.flatMap((a) =>
    a.availability.emptyLegs.map((leg) => ({
      ...leg,
      tail: a.tail,
      aircraft: `${a.specs.manufacturer} ${a.specs.model}`,
      category: a.specs.category,
      operator: a.availability.operator,
      safetyGrade: computeSafetyScore(a).grade,
    })),
  );
}
