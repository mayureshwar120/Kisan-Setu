export const SUPPORTED_COUNTRY_CODES = [
  { code: "+91", label: "India (+91)", minDigits: 10, maxDigits: 10 },
  { code: "+1", label: "USA / Canada (+1)", minDigits: 10, maxDigits: 10 },
  { code: "+44", label: "UK (+44)", minDigits: 10, maxDigits: 10 },
  { code: "+971", label: "UAE (+971)", minDigits: 9, maxDigits: 9 },
  { code: "+65", label: "Singapore (+65)", minDigits: 8, maxDigits: 8 },
  { code: "+61", label: "Australia (+61)", minDigits: 9, maxDigits: 9 },
] as const;
