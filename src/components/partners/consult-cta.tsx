import Link from "next/link";
import { Scale } from "lucide-react";
import "./consult-cta.css";

/** Prominent "request a consultation" button for partner attorney profiles. */
export function ConsultCta({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="consult-cta">
      <Scale aria-hidden="true" />
      {label}
    </Link>
  );
}
