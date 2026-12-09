/**
 * The in-app "you're a certified fish spotter" message: what POST
 * /api/me/certificate hands CertificateNotice. Shown once, ever, to each
 * certificate holder (src/lib/certificate-ping-server.ts stamps it).
 */
export type CertificatePing =
  | { show: false }
  | {
      show: true;
      number: number;
      scientificName: string;
      commonName: string;
      /** The holder's own profile, where the certificate card is. */
      profileUrl: string;
    };

export const NO_CERTIFICATE_PING: CertificatePing = { show: false };
