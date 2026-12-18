import type { Metadata } from "next";
import { PriceComparison, StressTestModel } from "@/components/app/economics-model";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Validation model" };

const BENCHMARKS: [string, string, string][] = [
  ["Starting a transaction", "Under 3 minutes", "Time from opening Start a closing to links issued"],
  ["Broker administrative time", "50% reduction", "Same sample deal: existing process vs CloseLayer"],
  ["Buyer and seller ease of use", "4.5 / 5", "Interview principals separately from brokers"],
  ["Unassisted completion of demo workflow", "90%", ""],
  ["Willingness to pay the proposed fee", "70%", "Fee paid from commission at closing"],
  ["Preference over existing process", "70%", ""],
  ["Repeat use on the next eligible deal", "60%", ""],
  ["Critical security vulnerabilities before live launch", "Zero unresolved", "Independent penetration test"],
];

/** Internal planning page for the 30-day validation. Not customer-facing. */
export default function Economics() {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Internal · validation" title="Validation model" description="Planning tools for the 30-day broker validation. Every figure here is an assumption to test, not a forecast or a market statistic." />
      <Alert title="Internal planning only">
        Not shown to customers. Do not describe CloseLayer as the safest, easiest or cheapest option until controlled broker comparisons, signed partner terms and legal clearance support the claim.
      </Alert>
      <Card>
        <CardHeader><CardTitle>Profitability stress test</CardTitle><CardDescription>Base case from the feasibility review: 1,500 initiated deals, 70% completion, $299 average fee, 10% free closings.</CardDescription></CardHeader>
        <CardContent><StressTestModel /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Price comparison at one deal size</CardTitle><CardDescription>Enter current published benchmarks before using this in any discussion.</CardDescription></CardHeader>
        <CardContent><PriceComparison /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Broker validation benchmarks</CardTitle><CardDescription>Run the same sample transaction with 30 independent brokers. If CloseLayer does not measurably beat the existing process, redesign or stop.</CardDescription></CardHeader>
        <CardContent className="px-0">
          <Table>
            <THead><TR><TH>Benchmark</TH><TH>Minimum to proceed</TH><TH>How</TH></TR></THead>
            <TBody>{BENCHMARKS.map(([a, b, c]) => <TR key={a}><TD className="font-medium text-navy-900">{a}</TD><TD>{b}</TD><TD className="text-muted-foreground">{c}</TD></TR>)}</TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
