export const facets = {
  industry: 'Industry', function: 'Function', useCase: 'Use case',
  persona: 'Persona', capability: 'Capability',
};

export function labels(entry, key) {
  if (key === 'function') return entry.functions;
  if (key === 'capability') return entry.capabilities;
  return [entry[key]];
}

const children = ['Food manufacturing', 'Chemicals and process manufacturing'];
export const searchLimit = 256;

// Short domain names for the Report and Detail links between Explore and Guide.
export const pageNames = {
  '01': ['Variance', 'Close'], '02': ['Movement', 'FTE and cost'], '03': ['Downtime', 'Timeline'],
  '04': ['OEE', 'Pace'], '05': ['Accuracy', 'Delays'], '06': ['Exposure', 'Shocks'],
  '07': ['Accuracy', 'Drift'], '08': ['Readiness', 'Exceptions'], '09': ['Vacant energy', 'Meters'],
  '10': ['Occupancy', 'Beds'], '11': ['Balances', 'Delays'], '12': ['Contribution', 'Margin'],
  '13': ['Conflicts', 'Notices'], '14': ['Cover', 'Shortfall'], '15': ['Throughput', 'Handover'],
};

export function filterCatalogue(entries, options = {}) {
  const search = options.search ?? '';
  if (typeof search !== 'string' || search.length > searchLimit) return [];
  const terms = search.toLowerCase().trim().split(/\s+/);
  const keys = Object.keys(facets);
  return entries.filter(entry => {
    const text = [entry.title, entry.question, ...keys.flatMap(key => labels(entry, key))]
      .join(' ').toLowerCase();
    return terms.every(term => text.includes(term)) && keys.every(key => {
      const selected = options[key];
      if (!selected?.length) return true;
      if (key === 'industry' && selected.includes('Manufacturing') && children.includes(entry.industry)) return true;
      return labels(entry, key).some(label => selected.includes(label));
    });
  });
}

export function resolveRoute(entries, hash) {
  if (hash === '' || hash === '#/') return { view: 'home' };
  if (typeof hash === 'string' && hash.length <= 128) {
    const match = /^#\/([a-z0-9-]+)\/(explore|guide|report|detail)$/.exec(hash);
    const entry = match && entries.find(item => item.slug === match[1]);
    if (entry) return { view: match[2], entry };
  }
  return { view: 'not-found' };
}
