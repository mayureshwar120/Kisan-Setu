export const OFFICIAL_GOV_DOMAINS = [
  "gov.in",
  "nic.in",
  "pmkisan.gov.in",
  "pmfby.gov.in",
  "mahadbt.maharashtra.gov.in",
  "pmkusum.mnre.gov.in",
  "soilhealth.dac.gov.in",
  "agrimachinery.nic.in",
  "enam.gov.in",
  "krishi.maharashtra.gov.in",
  "pgportal.gov.in",
  "india.gov.in",
  "nabard.org",
  "csc.gov.in",
  "icar.org.in",
  "agricoop.gov.in",
  "agriwelfare.gov.in",
  "agriinfra.dac.gov.in",
  "pmksy.gov.in",
  "dahd.gov.in",
  "dahd.nic.in",
  "dof.gov.in",
  "midh.gov.in",
  "pgsindia-ncof.gov.in",
  "mahapocra.gov.in",
  "ahd.maharashtra.gov.in",
  "upagriculture.com",
  "mpkrishi.mp.gov.in",
  "rajkisan.rajasthan.gov.in",
  "ikhedut.gujarat.gov.in",
  "raitamitra.karnataka.gov.in",
  "tnagrisnet.tn.gov.in",
  "dbtagriculture.bihar.gov.in",
  "agri.punjab.gov.in",
  "agriharyana.gov.in"
] as const;

export function isAllowlistedOfficialUrl(url: string): {
  allowed: boolean;
  hostname: string;
} {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
      return { allowed: false, hostname: parsed.hostname.toLowerCase() };
    }
    const host = parsed.hostname.toLowerCase();
    const allowed = OFFICIAL_GOV_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
    return { allowed, hostname: host };
  } catch {
    return { allowed: false, hostname: "" };
  }
}
