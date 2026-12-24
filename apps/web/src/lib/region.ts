// Google's terms allow only its paid AI service for users in the European Economic Area, the
// United Kingdom and Switzerland: https://ai.google.dev/gemini-api/terms
const PAID_ONLY = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV',
  'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'AX', 'GF', 'GP', 'MF', 'MQ', 'RE', 'YT', // parts of Finland and France with a code of their own
  'IS', 'LI', 'NO', 'GB', 'CH',
]);

/** Whether visitors from this country may use Google's free AI service. Unknown counts as yes. */
export const freeAiAllowed = (country: string | null): boolean => !PAID_ONLY.has(country ?? '');
