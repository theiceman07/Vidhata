import Link from "next/link";
import { Icon } from "@/components/shared/icon";
import { TEST_DATA_NOTICE } from "@/lib/demo/copy";

/**
 * On every screen of the demo build, signed in or not. Not dismissible, and it prints. One row of a
 * fixed height from md up, which the app shell leaves room for.
 */
export function SyntheticBanner() {
  return (
    <aside
      aria-label="Test data notice"
      data-testid="synthetic-banner"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-move/40 bg-move-tint px-4 py-1 text-meta text-move-text md:h-10"
    >
      <Icon name="warning" size={18} className="shrink-0" />
      <p className="min-w-0 md:truncate">
        {TEST_DATA_NOTICE}{" "}
        <Link href="/demo/frozen" className="link print:hidden">
          Saved outputs
        </Link>
      </p>
    </aside>
  );
}
