import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-[28px] font-semibold">Not found</h1>
      <p className="mt-2 text-muted-text">This page does not exist. <Link href="/" className="text-accent-text underline">Back to the overview</Link></p>
    </div>
  );
}
