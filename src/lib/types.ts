// Core domain types for JetFax.ai
//
// The data model mirrors the public records that back a real aircraft
// history report:
//   - FAA Aircraft Registry (N-Number inquiry)      -> registration, owner, specs
//   - FAA Airworthiness Directives (AD) database     -> mandatory safety fixes
//   - FAA Service Difficulty Reports (SDR)           -> reported mechanical issues
//   - NTSB Aviation Accident Database                -> accidents & incidents
//   - Manufacturer / operator maintenance logbooks   -> inspections, work orders
//
// See src/lib/data.ts for how these map to live data sources.

export type AircraftCategory = "Light Jet" | "Midsize Jet" | "Super Midsize Jet" | "Heavy Jet" | "Turboprop" | "Piston";

export type EventSeverity = "info" | "minor" | "major" | "critical";

export interface OwnershipRecord {
  owner: string;
  type: "Individual" | "Corporation" | "LLC" | "Charter Operator" | "Fractional";
  location: string;
  from: string; // ISO date
  to: string | null; // null = current owner
  registrationEvent?: string;
}

export interface MaintenanceEvent {
  date: string; // ISO date
  type:
    | "Annual Inspection"
    | "100-Hour Inspection"
    | "Progressive Inspection"
    | "Engine Overhaul"
    | "Hot Section Inspection"
    | "Avionics Upgrade"
    | "AD Compliance"
    | "Component Replacement"
    | "Unscheduled Maintenance";
  facility: string;
  description: string;
  airframeHours: number;
  severity: EventSeverity;
  passed: boolean;
}

export interface AirworthinessDirective {
  adNumber: string; // e.g. "AD 2021-14-05"
  subject: string;
  issued: string; // ISO date
  status: "Complied" | "Not Applicable" | "Open" | "Recurring";
  recurring: boolean;
  lastComplied?: string;
}

export interface AccidentRecord {
  ntsbNumber: string;
  date: string;
  severity: "None" | "Minor" | "Substantial" | "Destroyed";
  injuries: "None" | "Minor" | "Serious" | "Fatal";
  phase: string; // e.g. "Landing", "Cruise", "Taxi"
  summary: string;
  probableCause?: string;
  repaired: boolean;
}

export interface AircraftSpecs {
  manufacturer: string;
  model: string;
  yearManufactured: number;
  serialNumber: string;
  seats: number;
  engines: number;
  engineModel: string;
  rangeNm: number;
  cruiseSpeedKts: number;
  maxAltitudeFt: number;
  category: AircraftCategory;
}

export interface SafetyBreakdown {
  label: string;
  score: number; // 0-100 for this factor
  weight: number; // relative weight
  detail: string;
}

export interface SafetyScore {
  score: number; // 0-100 overall
  grade: "A+" | "A" | "B" | "C" | "D" | "F";
  headline: string;
  breakdown: SafetyBreakdown[];
}

export interface BookingAvailability {
  charterAvailable: boolean;
  emptyLegs: EmptyLeg[];
  hourlyRateUsd: number | null;
  forSale: boolean;
  askingPriceUsd: number | null;
  acceptsOffers: boolean; // true even when not "for sale" — a core JetFax idea
  operator: string;
}

export interface EmptyLeg {
  id: string;
  from: string;
  to: string;
  date: string;
  seats: number;
  priceUsd: number;
}

export interface Aircraft {
  tail: string; // normalized N-number, e.g. "N918JF"
  specs: AircraftSpecs;
  registration: {
    status: "Valid" | "Expired" | "Pending" | "Deregistered";
    certificateIssued: string;
    expires: string;
    airworthinessDate: string;
    faaRegion: string;
  };
  totalAirframeHours: number;
  totalCycles: number;
  ownership: OwnershipRecord[];
  maintenance: MaintenanceEvent[];
  airworthinessDirectives: AirworthinessDirective[];
  accidents: AccidentRecord[];
  damageDisclosed: boolean;
  availability: BookingAvailability;
  heroImage?: string;
}

export interface AircraftReport extends Aircraft {
  safety: SafetyScore;
  ownerCount: number;
  lastInspection: MaintenanceEvent | null;
  openADs: number;
}
