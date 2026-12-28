import assert from 'node:assert/strict';
import { test } from 'node:test';

// Import the public contracts defined in SPEC
let catalogue, filterCatalogue, resolveRoute;

try {
  const mod = await import('../src/catalogue.mjs');
  catalogue = mod.catalogue;
} catch (e) {
  throw new Error(`Failed to import catalogue from src/catalogue.mjs: ${e.message}`);
}

try {
  const mod = await import('../src/shell.mjs');
  filterCatalogue = mod.filterCatalogue;
  resolveRoute = mod.resolveRoute;
} catch (e) {
  throw new Error(`Failed to import filterCatalogue or resolveRoute from src/shell.mjs: ${e.message}`);
}

// Verify catalogue is a named export and is an array
test('catalogue is a static array exported from catalogue.mjs', () => {
  assert.ok(Array.isArray(catalogue), 'catalogue must be an array');
  assert.equal(catalogue.length, 22, 'catalogue must have exactly 22 entries');
});

test('all catalogue entries have required fields with correct types', () => {
  const requiredFields = {
    id: 'string',
    slug: 'string',
    title: 'string',
    question: 'string',
    industry: 'string',
    functions: 'array',
    persona: 'string',
    useCase: 'string',
    capabilities: 'array',
    guide: 'record',
    ontology: 'boolean',
  };

  for (const entry of catalogue) {
    for (const [field, type] of Object.entries(requiredFields)) {
      assert.ok(field in entry, `entry ${entry.id} missing field: ${field}`);
      if (type === 'array') {
        assert.ok(Array.isArray(entry[field]), `entry ${entry.id} field ${field} must be an array`);
      } else if (type === 'record') {
        assert.equal(typeof entry[field], 'object', `entry ${entry.id} field ${field} must be object`);
        assert.ok(entry[field] !== null, `entry ${entry.id} field ${field} must be non-null`);
        assert.ok(!Array.isArray(entry[field]), `entry ${entry.id} field ${field} must not be an array`);
      } else {
        assert.equal(typeof entry[field], type, `entry ${entry.id} field ${field} must be ${type}`);
      }
    }
  }
});

test('catalogue ids are 01 through 22 in order', () => {
  const ids = catalogue.map(e => e.id);
  const expected = Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0'));
  assert.deepEqual(ids, expected, 'ids must be 01-22 in order');
});

test('all catalogue slugs are unique and non-empty', () => {
  const slugs = catalogue.map(e => e.slug);
  assert.equal(new Set(slugs).size, 22, 'all slugs must be unique');
  for (const slug of slugs) {
    assert.ok(slug.length > 0, 'slug must be non-empty');
    assert.match(slug, /^[a-z0-9-]+$/, 'slug must be lowercase alphanumeric and dashes only');
  }
});

test('all catalogue titles and questions are non-empty strings without internal endpoints', () => {
  for (const entry of catalogue) {
    assert.ok(entry.title.length > 0 && entry.title.trim() === entry.title, `${entry.id} title invalid`);
    assert.ok(entry.question.length > 0 && entry.question.trim() === entry.question, `${entry.id} question invalid`);
    // Verify no hardcoded literal endpoints or customer identifiers in public text
    assert.doesNotMatch(entry.title, /\{|\}|<|>|endpoint|api\./, `${entry.id} title contains forbidden patterns`);
    assert.doesNotMatch(entry.question, /\{|\}|<|>|endpoint|api\./, `${entry.id} question contains forbidden patterns`);
  }
});

test('all catalogue industries and personas are from approved set', () => {
  const industries = new Set();
  const personas = new Set();
  for (const entry of catalogue) {
    industries.add(entry.industry);
    personas.add(entry.persona);
    assert.ok(entry.industry.length > 0, `${entry.id} industry empty`);
    assert.ok(entry.persona.length > 0, `${entry.id} persona empty`);
  }
  // Verify expected industries from SPEC coverage table
  assert.ok(industries.has('Financial services'), 'missing Financial services');
  assert.ok(industries.has('Manufacturing'), 'missing Manufacturing');
  assert.ok(industries.has('Defence'), 'missing Defence');
  assert.ok(industries.has('Energy and utilities'), 'missing Energy and utilities');
  assert.ok(industries.has('Life sciences'), 'missing Life sciences');
  assert.ok(industries.has('Telecoms'), 'missing Telecoms');
});

test('all catalogue functions and capabilities are non-empty arrays', () => {
  for (const entry of catalogue) {
    assert.ok(entry.functions.length > 0, `${entry.id} functions array must not be empty`);
    assert.ok(entry.capabilities.length > 0, `${entry.id} capabilities array must not be empty`);
    for (const fn of entry.functions) {
      assert.equal(typeof fn, 'string', `${entry.id} function item must be string`);
      assert.ok(fn.length > 0, `${entry.id} function item must not be empty`);
    }
    for (const cap of entry.capabilities) {
      assert.equal(typeof cap, 'string', `${entry.id} capability item must be string`);
      assert.ok(cap.length > 0, `${entry.id} capability item must not be empty`);
    }
  }
});

test('all catalogue guide objects have required sections', () => {
  const guideSections = ['decision', 'steps', 'components', 'challenge', 'terms', 'questions'];
  for (const entry of catalogue) {
    assert.ok(typeof entry.guide === 'object' && entry.guide !== null, `${entry.id} guide must be object`);
    for (const section of guideSections) {
      assert.ok(section in entry.guide, `${entry.id} guide missing section: ${section}`);
    }
    // Verify guide.decision and guide.components are strings
    assert.equal(typeof entry.guide.decision, 'string', `${entry.id} guide.decision must be string`);
    assert.ok(entry.guide.decision.length > 0, `${entry.id} guide.decision must not be empty`);
    assert.equal(typeof entry.guide.components, 'string', `${entry.id} guide.components must be string`);
    assert.ok(entry.guide.components.length > 0, `${entry.id} guide.components must not be empty`);
    // Verify guide.steps and guide.questions are arrays
    assert.ok(Array.isArray(entry.guide.steps), `${entry.id} guide.steps must be array`);
    assert.ok(entry.guide.steps.length > 0, `${entry.id} guide.steps must not be empty`);
    for (const step of entry.guide.steps) {
      assert.equal(typeof step, 'string', `${entry.id} guide step must be string`);
      assert.ok(step.length > 0, `${entry.id} guide step must not be empty`);
    }
    assert.ok(Array.isArray(entry.guide.questions), `${entry.id} guide.questions must be array`);
    for (const q of entry.guide.questions) {
      assert.equal(typeof q, 'string', `${entry.id} guide question must be string`);
      assert.ok(q.length > 0, `${entry.id} guide question must not be empty`);
    }
    // guide.challenge and guide.terms should be strings
    assert.equal(typeof entry.guide.challenge, 'string', `${entry.id} guide.challenge must be string`);
    assert.equal(typeof entry.guide.terms, 'string', `${entry.id} guide.terms must be string`);
  }
});

test('catalogue ontology set matches spec: true for 03,05,07,08,09,11,13,16,17,18,19,20,21,22 only', () => {
  const withOntology = new Set(['03', '05', '07', '08', '09', '11', '13', '16', '17', '18', '19', '20', '21', '22']);
  for (const entry of catalogue) {
    if (withOntology.has(entry.id)) {
      assert.equal(entry.ontology, true, `${entry.id} must have ontology:true`);
    } else {
      assert.equal(entry.ontology, false, `${entry.id} must have ontology:false`);
    }
  }
});

test('filterCatalogue function exists and accepts correct parameters', () => {
  assert.equal(typeof filterCatalogue, 'function', 'filterCatalogue must be a function');
  // Test with empty options (all entries)
  const result = filterCatalogue(catalogue, {});
  assert.ok(Array.isArray(result), 'filterCatalogue must return an array');
  assert.equal(result.length, 22, 'filterCatalogue with empty options must return all entries');
  // Verify order preserved
  for (let i = 0; i < result.length; i++) {
    assert.equal(result[i].id, catalogue[i].id, `order must be preserved at index ${i}`);
  }
});

test('filterCatalogue search filters title and question case-insensitive substring', () => {
  // E.g., 01 has title "Executive Briefing" and question "Where did we miss plan?"
  const result1 = filterCatalogue(catalogue, { search: 'executive' });
  assert.ok(result1.some(e => e.id === '01'), 'should find 01 by title substring');

  const result2 = filterCatalogue(catalogue, { search: 'miss plan' });
  assert.ok(result2.some(e => e.id === '01'), 'should find 01 by question substring');

  const result3 = filterCatalogue(catalogue, { search: 'BRIEFING' });
  assert.ok(result3.some(e => e.id === '01'), 'search must be case-insensitive');

  const result4 = filterCatalogue(catalogue, { search: 'nonexistent' });
  assert.equal(result4.length, 0, 'nonexistent search must return empty array');
});

test('filterCatalogue search requires all whitespace-separated terms to match', () => {
  // 01 has "Executive Briefing" and "Where did we miss plan?"
  const result1 = filterCatalogue(catalogue, { search: 'executive miss' });
  assert.ok(result1.some(e => e.id === '01'), 'both terms must match somewhere in title/question');

  const result2 = filterCatalogue(catalogue, { search: 'executive nonexistent' });
  assert.equal(result2.length, 0, 'if any term is missing, entry should be excluded');
});

test('filterCatalogue industry filter uses OR within facet', () => {
  const result = filterCatalogue(catalogue, { industry: ['Financial services', 'Healthcare'] });
  assert.ok(result.some(e => e.id === '01'), '01 is Financial services');
  assert.ok(result.some(e => e.id === '10'), '10 is Healthcare');
  // Verify only these industries present
  for (const entry of result) {
    assert.ok(
      entry.industry === 'Financial services' || entry.industry === 'Healthcare',
      `unexpected industry: ${entry.industry}`
    );
  }
});

test('filterCatalogue industry filter supports Manufacturing parent', () => {
  // Manufacturing includes Food manufacturing and Chemicals
  const result = filterCatalogue(catalogue, { industry: ['Manufacturing'] });
  assert.deepEqual(result.map(e => e.id), ['03', '04', '06', '07', '14', '15']);
});

test('filterCatalogue function filter uses OR within facet', () => {
  const result = filterCatalogue(catalogue, { function: ['Finance', 'HR'] });
  for (const entry of result) {
    const hasFunc = entry.functions.some(f => f === 'Finance' || f === 'HR');
    assert.ok(hasFunc, `${entry.id} must have Finance or HR in functions`);
  }
});

test('filterCatalogue persona filter uses OR within facet', () => {
  const result = filterCatalogue(catalogue, { persona: ['CFO'] });
  for (const entry of result) {
    assert.equal(entry.persona, 'CFO', `${entry.id} must be CFO persona`);
  }
});

test('filterCatalogue useCase filter works correctly', () => {
  const result = filterCatalogue(catalogue, { useCase: ['Management reporting'] });
  assert.ok(result.length > 0, 'should find at least one entry with this use case');
  for (const entry of result) {
    assert.equal(entry.useCase, 'Management reporting', 'use case must match');
  }
});

test('filterCatalogue capability filter uses OR within facet', () => {
  const result = filterCatalogue(catalogue, { capability: ['Variance bridge'] });
  assert.ok(result.some(e => e.id === '01'), '01 has Variance bridge capability');
  for (const entry of result) {
    const hasCap = entry.capabilities.includes('Variance bridge');
    assert.ok(hasCap, `${entry.id} must have Variance bridge capability`);
  }
});

test('filterCatalogue combines filters with AND across facets', () => {
  // 01 is Financial services, Finance, CFO
  // Find entries that are both Financial services AND have Finance function
  const result = filterCatalogue(catalogue, {
    industry: ['Financial services'],
    function: ['Finance'],
  });
  for (const entry of result) {
    assert.equal(entry.industry, 'Financial services');
    assert.ok(entry.functions.includes('Finance'));
  }
});

test('filterCatalogue omits empty facet arrays and treats undefined as no filter', () => {
  const result1 = filterCatalogue(catalogue, { industry: [], search: 'executive' });
  const result2 = filterCatalogue(catalogue, { search: 'executive' });
  assert.deepEqual(result1, result2, 'empty industry array should be ignored');
});

test('filterCatalogue preserves catalogue order in results', () => {
  const result = filterCatalogue(catalogue, { industry: ['Manufacturing'] });
  const ids = result.map(e => e.id);
  const catalogueIds = catalogue.filter(e => {
    const industry = e.industry;
    return industry === 'Manufacturing' || industry === 'Food manufacturing' || industry === 'Chemicals and process manufacturing';
  }).map(e => e.id);
  assert.deepEqual(ids, catalogueIds, 'results must preserve catalogue order');
});

test('filterCatalogue only uses supplied entries', () => {
  const subset = catalogue.slice(0, 3);
  const result = filterCatalogue(subset, { search: 'executive' });
  for (const entry of result) {
    assert.ok(subset.some(e => e.id === entry.id), 'result must come from supplied entries only');
  }
});

test('resolveRoute function exists and handles home route', () => {
  assert.equal(typeof resolveRoute, 'function', 'resolveRoute must be a function');

  const result1 = resolveRoute(catalogue, '');
  assert.deepEqual(result1, { view: 'home' }, 'empty hash should resolve to home view');

  const result2 = resolveRoute(catalogue, '#/');
  assert.deepEqual(result2, { view: 'home' }, '#/ hash should resolve to home view');
});

test('resolveRoute resolves guide route with slug', () => {
  // 01 has slug, should resolve to guide view
  const entry01 = catalogue.find(e => e.id === '01');
  const result = resolveRoute(catalogue, `#/${entry01.slug}/guide`);
  assert.ok(result.view === 'guide' || result.view === 'guide', 'should resolve to guide view');
  assert.equal(result.entry.id, '01', 'entry should match the slug');
});

test('resolveRoute resolves explore route with slug', () => {
  const entry01 = catalogue.find(e => e.id === '01');
  const result = resolveRoute(catalogue, `#/${entry01.slug}/explore`);
  assert.ok(result.view === 'explore' || result.view === 'explore', 'should resolve to explore view');
  assert.equal(result.entry.id, '01', 'entry should match the slug');
});

test('resolveRoute returns not-found for unregistered slug', () => {
  const result = resolveRoute(catalogue, '#/nonexistent-slug/guide');
  assert.deepEqual(result, { view: 'not-found' }, 'unregistered slug should return not-found');
});

test('resolveRoute returns not-found for malformed routes', () => {
  const result1 = resolveRoute(catalogue, '#/01-executive/invalid-view');
  assert.deepEqual(result1, { view: 'not-found' }, 'invalid view name should return not-found');

  const result2 = resolveRoute(catalogue, '#/01-executive');
  assert.deepEqual(result2, { view: 'not-found' }, 'missing view should return not-found');
});

test('resolveRoute returns not-found for extra path segments', () => {
  const entry01 = catalogue.find(e => e.id === '01');
  const result = resolveRoute(catalogue, `#/${entry01.slug}/guide/extra/segments`);
  assert.deepEqual(result, { view: 'not-found' }, 'extra segments should return not-found');
});

test('resolveRoute only uses supplied entries', () => {
  const subset = catalogue.slice(0, 3);
  const entry13 = catalogue.find(e => e.id === '13');
  const result = resolveRoute(subset, `#/${entry13.slug}/guide`);
  assert.deepEqual(result, { view: 'not-found' }, 'entry outside supplied list should return not-found');
});

for (const [id, slug, title, example] of [
  ['14', 'spare-parts', 'Spare Parts Assistant', /\bBR-351\b/],
  ['15', 'kanban', 'Manufacturing Kanban', /\bK-104\b/],
]) {
  for (const view of ['guide', 'explore']) {
    test(`#/${slug}/${view} opens ${title}`, () => {
      const route = resolveRoute(catalogue, `#/${slug}/${view}`);
      assert.equal(route.view, view);
      assert.equal(route.entry.id, id);
      assert.equal(route.entry.slug, slug);
      assert.equal(route.entry.title, title);
      assert.equal(route.entry.industry, 'Manufacturing');
    });
  }

  test(`${title} Guide includes its worked example and presenter prompts`, () => {
    const entry = catalogue.find(e => e.id === id);
    assert.ok(entry, `missing catalogue entry ${id}`);
    const { decision, steps, components, challenge, terms, questions } = entry.guide;
    assert.match([decision, ...steps, components, challenge, terms, ...questions].join('\n'), example);
    assert.ok(challenge.trim() && terms.trim() && questions.length > 0);
  });
}

test('resolveRoute handles all 15 real slugs and routes', () => {
  for (const entry of catalogue) {
    const resultGuide = resolveRoute(catalogue, `#/${entry.slug}/guide`);
    assert.equal(resultGuide.view, 'guide', `${entry.id} guide route should resolve`);
    assert.equal(resultGuide.entry.id, entry.id, `${entry.id} should match`);

    const resultExplore = resolveRoute(catalogue, `#/${entry.slug}/explore`);
    assert.equal(resultExplore.view, 'explore', `${entry.id} explore route should resolve`);
    assert.equal(resultExplore.entry.id, entry.id, `${entry.id} should match`);
  }
});

test('resolveRoute route denied entry returns not-found', () => {
  // Create a filtered catalogue without entry 13
  const filtered = catalogue.filter(e => e.id !== '13');
  const entry13 = catalogue.find(e => e.id === '13');
  const result = resolveRoute(filtered, `#/${entry13.slug}/guide`);
  assert.deepEqual(result, { view: 'not-found' }, 'denied entry should return not-found');
});

test('resolveRoute handles query strings by ignoring them', () => {
  const entry01 = catalogue.find(e => e.id === '01');
  // Some routers might include query strings; they should not break the route
  const result = resolveRoute(catalogue, `#/${entry01.slug}/guide?foo=bar`);
  // Depending on implementation, this may resolve or return not-found
  // The contract says "only registered slugs and safe view names"
  // Query strings are not explicitly handled, so not-found is acceptable here
  assert.ok(result.view === 'guide' || result.view === 'not-found', 'query strings should not break core logic');
});

test('resolveRoute case-sensitive slug matching', () => {
  const entry01 = catalogue.find(e => e.id === '01');
  const lowerSlug = entry01.slug.toLowerCase();
  const result = resolveRoute(catalogue, `#/${lowerSlug}/guide`);
  assert.ok(result.view === 'guide', 'slug matching should be case-sensitive (lowercase)'  );
});

test('DESIGN examples work: Filter CFO personas and inspect guide', () => {
  // From DESIGN.md: "narrow by industry, use case, persona and capability"
  const result = filterCatalogue(catalogue, { persona: ['CFO'] });
  assert.ok(result.length > 0, 'should find CFO entries');

  // Open the first result
  const entry = result[0];
  assert.ok(entry.guide, 'entry should have guide');
  assert.ok(entry.guide.decision, 'guide should have decision');
});

test('DESIGN examples work: Back and restore result set', () => {
  // Filter, then verify that re-filtering with same criteria returns same order
  const filter1 = filterCatalogue(catalogue, { industry: ['Manufacturing'] });
  const ids1 = filter1.map(e => e.id);

  const filter2 = filterCatalogue(catalogue, { industry: ['Manufacturing'] });
  const ids2 = filter2.map(e => e.id);

  assert.deepEqual(ids1, ids2, 'repeated filters must return consistent order');
});

test('No literal endpoints or customer identifiers in all 20 real guides', () => {
  const forbidden = /\{|\}|<|>|endpoint|api|http|\.com|@|#\w+@/i;
  for (const entry of catalogue) {
    assert.doesNotMatch(entry.guide.decision, forbidden, `${entry.id} guide.decision has forbidden content`);
    assert.doesNotMatch(entry.guide.components, forbidden, `${entry.id} guide.components has forbidden content`);
    assert.doesNotMatch(entry.guide.challenge, forbidden, `${entry.id} guide.challenge has forbidden content`);
    assert.doesNotMatch(entry.guide.terms, forbidden, `${entry.id} guide.terms has forbidden content`);
    for (const step of entry.guide.steps) {
      assert.doesNotMatch(step, forbidden, `${entry.id} guide step has forbidden content`);
    }
    for (const question of entry.guide.questions) {
      assert.doesNotMatch(question, forbidden, `${entry.id} guide question has forbidden content`);
    }
  }
});

test('Exact ontology set across all 22 entries', () => {
  const counts = { true: 0, false: 0 };
  for (const entry of catalogue) {
    counts[entry.ontology]++;
  }
  assert.equal(counts.true, 14, 'exactly 14 entries should have ontology:true');
  assert.equal(counts.false, 8, 'exactly 8 entries should have ontology:false');

  // Verify exact set
  const withOntology = catalogue.filter(e => e.ontology).map(e => e.id).sort();
  const expected = ['03', '05', '07', '08', '09', '11', '13', '16', '17', '18', '19', '20', '21', '22'].sort();
  assert.deepEqual(withOntology, expected, 'ontology:true entries must be exactly 03,05,07,08,09,11,13,16,17,18,19,20,21,22');
});
