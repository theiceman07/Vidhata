"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { payClientFee } from "@/lib/api/client/documents";
import { MOCK_CLIENT_ORG } from "@/lib/mock/client.mock";
import { rupees } from "@/lib/config/pricing";
import { PLAN_BY_ID } from "@/lib/config/plans";
import { CONTRACT_TYPES } from "@/lib/mock/intake-options.mock";
import type { ClientDocument } from "@/lib/types";

/**
 * The step between a screened document and an advocate: one fixed fee.
 *
 * It says what the client already knows and nothing drawn from the review: the
 * plan they chose at intake, its price per contract, and the deal facts. A
 * client reads no finding before sign-off, so nothing here comes from one.
 *
 * The step is a plainly fake "Continue with the [plan] plan" button, with nothing to type. It can
 * be pressed again after a failure, and pressing it twice pays once.
 */
export function PaymentPanel({
  doc,
  onPaid,
  className,
}: {
  doc: Pick<ClientDocument, "id" | "type" | "plan" | "deal">;
  onPaid: (paid: ClientDocument) => void;
  className?: string;
}) {
  const [paying, setPaying] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // State alone cannot stop two presses in the same instant, because neither
  // has re-rendered yet. The ref is set at once, so only the first goes out.
  const inFlight = useRef(false);

  const plan = PLAN_BY_ID[doc.plan];
  const typeLabel = CONTRACT_TYPES.find((t) => t.value === doc.type)?.label ?? "Agreement";

  async function pay() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPaying(true);
    setFailed(null);
    try {
      onPaid(await payClientFee(MOCK_CLIENT_ORG.id, doc.id));
    } catch (err) {
      setFailed(err instanceof Error ? err.message : "The payment did not go through. Try again.");
      setPaying(false);
      inFlight.current = false;
    }
  }

  return (
    <section
      aria-labelledby="pay-title"
      className={cn(
        "grid items-stretch gap-x-10 gap-y-6 rounded-card bg-parchment p-5 md:px-6 md:py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-label font-medium text-muted-fg">Screened</p>
        <h2 id="pay-title" className="mt-1 font-display text-h2 text-ink">
          Pay the fee for your plan
        </h2>
        <p className="mt-3 max-w-measure text-body text-ink">
          You chose the {plan.label} plan for this document. This is a preview: no payment is taken.
        </p>

        <h3 className="mt-5 text-meta font-medium text-ink">The deal</h3>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            ["Agreement", typeLabel],
            ...(doc.deal.transactionValue > 0 ? [["Deal value", rupees(doc.deal.transactionValue)]] : []),
            ["Counterparty", doc.deal.counterpartyIsMsme ? "A registered MSME" : "Not a registered MSME"],
          ].map(([term, value]) => (
            <div key={term} className="min-w-0 rounded-control bg-paper px-4 py-3">
              <dt className="text-label text-muted-fg">{term}</dt>
              <dd className="mt-0.5 text-body font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="min-w-0 rounded-card bg-paper p-5">
        <p className="text-label font-medium text-muted-fg">{plan.label} plan · {plan.per}</p>
        <p className="mt-2 font-display text-h1 text-ink">{plan.price}</p>
        <p className="mt-4 text-meta text-ink">One fee for the document.</p>

        {failed && (
          <p role="alert" className="mt-4 text-meta text-ink">
            {failed}
          </p>
        )}

        <Button className="mt-5 w-full" size="lg" onClick={pay} disabled={paying}>
          {paying ? "Continuing" : failed ? "Try again" : `Continue with the ${plan.label} plan`}
        </Button>
        <p className="mt-3 text-meta text-muted-fg">Preview. No payment is taken.</p>
      </div>
    </section>
  );
}
