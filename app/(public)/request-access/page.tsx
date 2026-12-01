import { redirect } from "next/navigation";

/**
 * Clients create an account at /signup; they no longer request access. Old links and bookmarks
 * land there. The access-request form stays in components/marketing/access-forms.tsx, unlinked.
 */
export default function RequestAccessPage() {
  redirect("/signup");
}
