/**
 * Company size, asked on /signup (components/marketing/signup-form.tsx) and on /onboarding/organisation. Required in both forms.
 *
 * NOT STORED. It is held in the form's state only: it is not written to Supabase user metadata, not
 * sent with the sign-up, and nothing may use it for any logic. It has nowhere to go until the backend
 * has an organisation for it: see createOrganisation (lib/api/organisation.ts, a MOCK until the backend
 * endpoint exists; it replaced the old saveCompanySizeToProfile stub). The `value` strings below
 * are what that endpoint would receive (the labels are display only); the backend must validate them
 * server-side.
 *
 * COMPANY_SIZE_KEY is the name the field would carry. Kept so the backend can match it.
 */
export const COMPANY_SIZE_KEY = "company_size";

export const COMPANY_SIZES = [
  { value: "just_me", label: "Just me" },
  { value: "2-10", label: "2–10" },
  { value: "11-50", label: "11–50" },
  { value: "51-200", label: "51–200" },
  { value: "200+", label: "200+" },
] as const;

export type CompanySize = (typeof COMPANY_SIZES)[number]["value"];

export function isCompanySize(v: unknown): v is CompanySize {
  return typeof v === "string" && COMPANY_SIZES.some((s) => s.value === v);
}
