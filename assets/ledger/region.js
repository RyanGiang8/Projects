/* My Budget: where someone lives. It decides the money the app counts in, the kinds of account offered and whose news comes first. */
export const REGIONS = { ca: 'Canada', us: 'United States', both: 'Both' };

/* ---------- kinds of account ---------- */
export const KINDS = {
  tfsa: { name: 'TFSA', in: 'ca' },
  fhsa: { name: 'FHSA', in: 'ca' },
  rrsp: { name: 'RRSP', in: 'ca' },
  resp: { name: 'RESP', in: 'ca' },
  rrif: { name: 'RRIF', in: 'ca' },
  lira: { name: 'LIRA', in: 'ca' },
  nonreg: { name: 'Non-registered', in: 'ca' },
  roth: { name: 'Roth IRA', in: 'us' },
  k401r: { name: 'Roth 401(k)', in: 'us' },
  hsa: { name: 'HSA', in: 'us' },
  s529: { name: '529 plan', in: 'us' },
  k401: { name: '401(k)', in: 'us' },
  ira: { name: 'Traditional IRA', in: 'us' },
  broker: { name: 'Brokerage', in: 'us' }
};
export const kindsIn = region => Object.keys(KINDS).filter(k => region === 'both' || KINDS[k].in === region);
/* the ones offered first where an account is picked */
export const usual = region => ({ ca: ['tfsa', 'rrsp', 'fhsa', 'nonreg'], us: ['roth', 'k401', 'ira', 'broker'], both: ['tfsa', 'rrsp', 'fhsa', 'nonreg', 'roth', 'k401', 'ira', 'broker'] })[region];
/* what kind an account is, read from what it is called. Nothing is assumed from a name that says nothing */
const READ = [['k401r', /\broth\b.*\b401\s?\(?k|401\s?\(?k\)?.*\broth\b/i], ['roth', /\broth\b/i], ['k401', /\b(401\s?\(?k|403\s?\(?b|457|tsp\b)/i], ['ira', /\bira\b/i], ['hsa', /\bhsa\b/i], ['s529', /\b529\b/], ['tfsa', /\b(tfsa|celi)\b/i], ['fhsa', /\b(fhsa|celiapp)\b/i], ['rrif', /\b(rrif|ferr)\b/i], ['rrsp', /\b(rrsp|reer)\b/i], ['resp', /\b(resp|reee)\b/i], ['lira', /\b(lira|cri|lrsp)\b/i], ['nonreg', /\b(non[ -]?reg\w*|unregistered|cash account|margin|taxable|personal)\b/i], ['broker', /\bbrokerage\b/i]];
export const kindFrom = (name, region) => { const k = (READ.find(([, re]) => re.test(name)) || [''])[0]; return k === 'nonreg' && region === 'us' ? 'broker' : k; };

/* a first guess, from the clock's own time zone and nothing else */
export const US_ZONE = /^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Adak|Detroit|Boise|Menominee|Metlakatla|Yakutat|(Indiana|Kentucky|North_Dakota)\/\w+)|Pacific\/Honolulu|US\/\w+)$/;
export const guessRegion = () => { try { return US_ZONE.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'us' : 'ca'; } catch { return 'ca'; } };
