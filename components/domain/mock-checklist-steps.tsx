import { Icon } from "@/components/shared/icon";
import { MOCK_STEPS_LABEL, mockStepsFor } from "@/lib/mock/checklist-steps.mock";
import type { ClientDocument } from "@/lib/types";

/**
 * Shown only where a settled document has no generated execution steps. A MOCK list for the document's
 * type, marked as one on the list itself. It is read-only: nothing here can be ticked, so no progress
 * is claimed, and no figure appears.
 */
export function MockChecklistSteps({ doc }: { doc: ClientDocument }) {
  const list = mockStepsFor(doc.type);
  if (!list) return null;
  return (
    <section
      aria-label="Mock steps"
      data-mock-steps={list.typeId}
      className="mt-6 rounded-card border border-dashed border-line bg-surface p-6 print:hidden"
    >
      <p className="inline-flex items-center gap-2 rounded-full bg-move-tint px-3 py-1 text-label font-medium text-move-text">
        <Icon name="info" size={16} />
        {MOCK_STEPS_LABEL}
      </p>
      <h2 className="mt-3 font-display text-h3 text-ink">{list.typeLabel}</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-body text-ink">
        {list.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}
