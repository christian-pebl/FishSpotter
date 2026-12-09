import Link from "next/link";
import { MarinePattern } from "@/components/MarinePattern";
import { CertificateSeal } from "@/components/profile/CertificateSeal";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { formatCertificateNumber } from "@/lib/certificate-art";
import { speciesSlug } from "@/lib/species-slug";

/**
 * The certificate section on a profile (src/lib/certificates.ts): the seal on
 * the marine pattern, the number, the species linked to its guide page, and
 * the award date. Server component.
 */
export function CertificateCard({
  number,
  scientificName,
  awardedAt,
}: {
  number: number;
  scientificName: string;
  awardedAt: Date;
}) {
  const no = formatCertificateNumber(number);
  const species = CATALOGUE[scientificName];
  const common = species?.commonName ?? scientificName;
  const awarded = awardedAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <section
      className="pebl-surface shrink-0 overflow-hidden rounded-card"
      aria-labelledby="certificate-heading"
    >
      <div className="flex flex-col sm:flex-row">
        <div className="relative overflow-hidden bg-teal-500 px-6 py-5 sm:w-72 sm:shrink-0">
          <MarinePattern className="text-teal-600/30" />
          <CertificateSeal
            number={number}
            scientificName={scientificName}
            commonName={common}
            className="relative mx-auto w-56 max-w-full"
          />
        </div>
        <div className="flex flex-col justify-center p-6">
          <h2 id="certificate-heading" className="pebl-eyebrow">
            Certificate No. {no}
          </h2>
          <p className="mt-2 font-brand text-h3 text-navy-900">
            {species ? (
              <Link href={`/species/${speciesSlug(scientificName)}`} className="hover:text-teal-700">
                {common}
              </Link>
            ) : (
              common
            )}
          </p>
          <p className="text-sm italic text-navy-600">{scientificName}</p>
          <p className="mt-3 text-sm leading-6 text-navy-900/70">
            Certified fish spotter number {number}. Every certificate carries its own species.
          </p>
          <p className="mt-1 text-xs text-navy-900/55">Awarded {awarded}</p>
        </div>
      </div>
    </section>
  );
}
