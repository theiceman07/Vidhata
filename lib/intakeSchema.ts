import { z } from "zod";
import { planCovers } from "@/lib/config/plans";
import { CONTRACT_CATALOGUE } from "@/lib/mock/intake-options.mock";

/**
 * The rules a new draft must meet. The intake form holds them on the screen and the
 * client API holds them again, from this one definition, so a draft made by anything
 * but the form is refused the same way. The messages are the form's own.
 */
export const intakeSchema = z.object({
  title: z.string().min(3, "Give this deal a short name."),
  type: z.enum(["nda", "vendor", "msa", "employment", "other"], {
    required_error: "Choose a contract type.",
  }),
  // The backend contract code; needed only for a type the screens do not model ("other").
  typeCode: z.string().optional(),
  clientName: z.string().min(2, "Enter your company name."),
  counterpartyName: z.string().min(2, "Enter the counterparty's name."),
  counterpartyIsMsme: z.boolean(),
  // Left blank, nothing is sent and nothing is stored. A typed 0 is a real zero (Tejaswi, 17 Dec 2026).
  transactionValue: z.preprocess(
    (v) => (v === "" || v === null || v === undefined || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
    z.coerce.number().min(0, "Transaction value cannot be negative.").optional(),
  ),
  durationMonths: z.coerce.number().min(1, "Enter the contract duration."),
  stateOfExecution: z.string().min(1, "Choose the state of execution."),
  governingLaw: z.string().min(2, "Enter the governing law."),
  keyTerms: z.string().optional(),
  plan: z.enum(["freemium", "standard", "business", "premium"], {
    required_error: "Choose a plan.",
  }),
})
  // Any type is drafted only once its catalogue entry is marked available: the four the screens
  // model (found by draftType) and the rest (found by backend code).
  .refine((v) => CONTRACT_CATALOGUE.some((e) => e.available && (v.type === "other" ? !e.draftType && e.code === v.typeCode : e.draftType === v.type)), {
    path: ["type"],
    message: "Choose a contract type.",
  })
  // The plan has to cover the agreement: an MSA is not in Standard, and so on (lib/config/plans.ts).
  .refine((v) => planCovers(v.plan, v.type, v.typeCode), {
    path: ["plan"],
    message: "That plan doesn't cover this agreement type. Choose another plan.",
  });

export type IntakeFormValues = z.infer<typeof intakeSchema>;
