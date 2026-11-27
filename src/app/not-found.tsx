import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-12">
      <h1 className="font-display text-2xl font-medium">Not here</h1>
      <p className="mt-2">
        <Link href="/" className="underline">
          Back to the overview
        </Link>
      </p>
    </div>
  );
}
