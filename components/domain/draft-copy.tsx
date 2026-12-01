"use client";

/**
 * Wraps draft text whose markers are drawn calmly (brackets and prefixes hidden). If a copy takes in
 * a marker, the clipboard gets the marker as the Drafting Agent wrote it ([[TO BE CONFIRMED: ...]]),
 * so display is the only thing that changed. A copy that takes in no marker is left alone.
 */
export function RawCopy({ children, className }: { children: React.ReactNode; className?: string }) {
  function onCopy(e: React.ClipboardEvent<HTMLDivElement>) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const box = document.createElement("div");
    box.appendChild(sel.getRangeAt(0).cloneContents());
    // Screen-reader labels ("To be confirmed marker: ...") are never part of the text.
    const labels = box.querySelectorAll("[data-copy-skip]");
    const marks = box.querySelectorAll("[data-raw]");
    if (marks.length === 0 && labels.length === 0) return;
    labels.forEach((el) => el.remove());
    marks.forEach((el) => el.replaceWith(document.createTextNode(el.getAttribute("data-raw") ?? "")));
    box.querySelectorAll("p,h2,h3,li,div").forEach((el) => el.append("\n"));
    e.clipboardData.setData("text/plain", box.textContent ?? "");
    e.preventDefault();
  }
  return (
    <div className={className} onCopy={onCopy}>
      {children}
    </div>
  );
}
