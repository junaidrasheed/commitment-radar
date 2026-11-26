"use client";
// Evidence display: the exact quote with its span highlighted, speaker and a link into the transcript.
import Link from "next/link";
import type { Evidence } from "@/lib/schemas";
import { segments, sourceById } from "@/lib/client/data";
import { fmtDay } from "@/lib/client/format";

export function EvidenceQuote({ ev, label }: { ev: Evidence; label?: string }) {
  const seg = segments.get(ev.segmentId);
  const src = sourceById(ev.sourceId);
  if (!seg) return null;
  const start = ev.startOffset - seg.startOffset;
  const end = ev.endOffset - seg.startOffset;
  const ok = start >= 0 && end <= seg.text.length;
  return (
    <figure className="rounded-[8px] border border-border bg-quote px-3 py-2">
      {label && <figcaption className="mb-1 text-[11.5px] font-medium uppercase tracking-wide text-muted-text">{label}</figcaption>}
      <blockquote className="text-[14px] leading-6">
        <span className="font-medium">{seg.speakerLabel}: </span>
        {ok ? <>{seg.text.slice(0, start)}<mark className="evidence">{seg.text.slice(start, end)}</mark>{seg.text.slice(end)}</> : seg.text}
      </blockquote>
      {src && (
        <p className="mt-1 text-[12px] text-muted-text">
          {src.title} · {fmtDay(src.startedAt)} ·{" "}
          <Link href={`/sources/${src.id}#seg-${seg.id}`} className="text-accent-text underline">View in transcript</Link>
        </p>
      )}
    </figure>
  );
}
