import { plainTypeLabel } from "@/lib/api/backend-documents";
import { CONTRACT_TYPES } from "@/lib/mock/intake-options.mock";
import type { ContractDocument } from "@/lib/types";

/** The value that means every contract type. Never a real type code. */
export const ALL_TYPES = "all";

export interface QueueTypeOption {
  /** The backend's contract code when the document has one, else the modelled type. */
  key: string;
  label: string;
  count: number;
}

type TypedDoc = Pick<ContractDocument, "type" | "typeCode">;

/** The one key a document is filtered by. */
export function queueTypeKey(doc: TypedDoc): string {
  return doc.typeCode?.trim() || doc.type;
}

/** The plain label for a type key: the catalogue's own label, else the code spaced out. */
export function queueTypeLabel(doc: TypedDoc): string {
  const modelled = doc.type !== "other" ? CONTRACT_TYPES.find((t) => t.value === doc.type)?.label : undefined;
  if (modelled) return modelled;
  return plainTypeLabel(queueTypeKey(doc));
}

/**
 * The types present in a queue with how many documents each has, most documents first, then by
 * label. A type with no document in the queue is not listed: there is nothing to filter to.
 */
export function queueTypeOptions(docs: readonly TypedDoc[]): QueueTypeOption[] {
  const byKey = new Map<string, QueueTypeOption>();
  for (const doc of docs) {
    const key = queueTypeKey(doc);
    const found = byKey.get(key);
    if (found) found.count += 1;
    else byKey.set(key, { key, label: queueTypeLabel(doc), count: 1 });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** True when the document is in the chosen type, or no type is chosen. */
export function matchesQueueType(doc: TypedDoc, chosen: string): boolean {
  return chosen === ALL_TYPES || queueTypeKey(doc) === chosen;
}
