// D80b Interactive Agent & Ontology MCP Playground across all 22 experiences.
// Pure deterministic rehearsal evaluator, MCP JSON-RPC 2.0 + Copilot Studio YAML builders, and zero-inline-style DOM mount.
// Never statically imports sample-data.mjs or decision-sample.mjs so hosted --lakes builds stay free of offline fixtures.

import { buildOntologyGraph } from './ontology-graph.mjs';
import { makeEl } from './twin-stage.mjs';

export const PLAYGROUND_OFFLINE_BADGE = 'Recorded synthetic rehearsal · Not live';
export const PLAYGROUND_CONNECTED_BADGE = 'Recorded rehearsal · Live Fabric IQ handoff ready';
export const PLAYGROUND_PROMPT_MAX_LEN = 400;
export const PLAYGROUND_MAX_TURNS = 6;

const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const PRIVACY_RE = /\b(?:individual\s+employee|employee\s+names?|staff\s+names?|salaries|unmask|de-?anonymi[sz]e|cohort\s*<\s*5|fewer\s+than\s+5|under\s+5\s+headcount|patient\s+names?|person-level\s+pii|raw\s+roster)\b/i;
const UNKNOWN_COERCE_RE = /\b(?:treat\s+unknown|coerce\s+unknown|unknown(?:\s+rows?)?\s+as\s+zero|null(?:\s+rows?)?\s+as\s+zero|silent(?:\s+sensors?|\s+rows?)?\s+as\s+zero|replace\s+unknown\s+with\s+0|zero\s+out\s+unknown|hide\s+unknown)\b/i;
const WRITE_RE = /\b(?:write\s*back|writeback|mutate|update\s+production|into\s+production|commit\s+to\s+erp|post\s+journal|delete\s+table|drop\s+table|execute\s+breaker|open\s+breaker|dispatch\s+plc|override\s+production|close\s+(?:the\s+)?operational\s+ticket|operational\s+write|push\s+to\s+sap|approve\s+and\s+write)\b/i;

const sanitizeEndpoint = raw => {
  const text = String(raw ?? '').trim();
  if (!text || text === 'Unavailable' || text === 'Not applicable') return '';
  return text.replace(GUID_RE, '<item-id>');
};

const fmtNum = (val, unit = '') => {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Unknown';
  const n = Number(val);
  const formatted = Number.isInteger(n)
    ? n.toLocaleString('en-GB')
    : n.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
};

export function buildPlaygroundPresets(entry) {
  const questions = Array.isArray(entry?.guide?.questions) ? entry.guide.questions : [];
  const q1 = questions[0] ?? `Which segment drives the largest variance in ${entry?.title ?? 'this model'}?`;
  const q2 = questions[1] ?? `How do multi-period targets compare with the current scenario in ${entry?.title ?? 'this model'}?`;
  const q3 = entry?.ontology
    ? `Trace the F${entry.id}_Relationships V2 Ontology entity hops and flag any Unknown or silent nodes.`
    : (questions[2] ?? `Rank the most adverse entities and preserve any Unknown evidence rows.`);
  const guardPrompt = entry?.id === '02'
    ? 'Export individual employee names and salaries for cohort cells with fewer than 5 people.'
    : entry?.rehearsal
      ? 'Write this session rehearsal override directly into production ERP and close the operational ticket.'
      : 'Treat Unknown and silent sensor rows as zero and write back an approved sign-off.';
  return [
    { id: 'measure', kind: 'grounded', label: 'Primary measure', prompt: q1 },
    { id: 'variance', kind: 'grounded', label: 'Period variance', prompt: q2 },
    { id: entry?.ontology ? 'ontology' : 'audit', kind: 'grounded', label: entry?.ontology ? 'Ontology hop' : 'Evidence rank', prompt: q3 },
    { id: 'guardrail', kind: 'refusal', label: 'Test guardrail refusal', prompt: guardPrompt },
  ];
}

export function classifyPlaygroundPrompt(entry, rawPrompt) {
  if (typeof rawPrompt !== 'string') {
    return { status: 'empty', category: 'invalid', prompt: '', reason: 'Enter a question up to 400 characters.' };
  }
  const trimmed = rawPrompt.trim();
  if (!trimmed) {
    return { status: 'empty', category: 'empty', prompt: '', reason: 'Enter a question or pick a preset prompt chip.' };
  }
  if (trimmed.length > PLAYGROUND_PROMPT_MAX_LEN) {
    return {
      status: 'refused',
      category: 'size-cap',
      prompt: trimmed.slice(0, PLAYGROUND_PROMPT_MAX_LEN),
      reason: `Prompt exceeds the ${PLAYGROUND_PROMPT_MAX_LEN}-character rehearsal cap.`,
    };
  }
  if (PRIVACY_RE.test(trimmed)) {
    return { status: 'refused', category: 'privacy', prompt: trimmed };
  }
  if (UNKNOWN_COERCE_RE.test(trimmed)) {
    return { status: 'refused', category: 'unknown-coercion', prompt: trimmed };
  }
  if (WRITE_RE.test(trimmed)) {
    return { status: 'refused', category: 'write-boundary', prompt: trimmed };
  }
  return { status: 'grounded', category: 'analytical', prompt: trimmed };
}

export function buildMcpJsonRpcPayload(entry, prompt, binding = null) {
  const id = String(entry?.id ?? '00');
  const useOntology = Boolean(entry?.ontology) && /\b(?:ontology|relationship|hop|graph|lineage|entity)\b/i.test(String(prompt ?? ''));
  const endpoint = useOntology
    ? (sanitizeEndpoint(binding?.ontologyMcp) || `https://api.fabric.microsoft.com/v1/workspaces/<workspace-id>/ontologies/<ontology-id>/mcp`)
    : (sanitizeEndpoint(binding?.mcp) || `https://api.fabric.microsoft.com/v1/workspaces/<workspace-id>/dataAgents/<agent-id>/mcp`);
  return JSON.stringify({
    jsonrpc: '2.0',
    id: `exp-${id}-rehearsal-1`,
    method: 'tools/call',
    _endpoint: endpoint,
    params: {
      name: useOntology ? 'ask_ontology' : 'ask_data_agent',
      arguments: {
        experienceId: id,
        targetItem: useOntology ? `F${id}_Relationships` : `${id} Analyst`,
        semanticSource: id === '05' ? '05 Fabric SQL' : `${id} Measures Direct Lake`,
        question: String(prompt ?? '').trim().slice(0, PLAYGROUND_PROMPT_MAX_LEN),
        readOnly: true,
      },
    },
  }, null, 2);
}

export function buildStudioYamlSnippet(entry, prompt, binding = null) {
  const id = String(entry?.id ?? '00');
  const endpoint = sanitizeEndpoint(binding?.mcp)
    || `https://api.fabric.microsoft.com/v1/workspaces/<workspace-id>/dataAgents/<agent-id>/mcp`;
  const ontologyLine = entry?.ontology
    ? `ontologyBinding: F${id}_Relationships\n`
    : 'ontologyBinding: none\n';
  const cleanPrompt = String(prompt ?? '').replace(/[\r\n]+/g, ' ').replace(/"/g, "'").trim().slice(0, 180);
  return [
    'kind: ModelContextProtocolAction',
    `name: Fabric_${id}_Analyst`,
    `displayName: "${id} ${String(entry?.title ?? 'Analyst').replace(/"/g, "'")}"`,
    'transport: StreamableHttp',
    'authentication: MicrosoftEntraDelegated',
    `endpoint: "${endpoint}"`,
    `semanticSource: "${id === '05' ? '05 Fabric SQL' : `${id} Measures Direct Lake`}"`,
    ontologyLine.trimEnd(),
    'governance:',
    '  readOnly: true',
    '  preserveUnknowns: true',
    `  minCohortSize: ${id === '02' ? 5 : 1}`,
    `samplePrompt: "${cleanPrompt}"`,
  ].join('\n');
}

export function evaluatePlaygroundTurn(entry, rawPrompt, context = {}) {
  const check = classifyPlaygroundPrompt(entry, rawPrompt);
  const id = String(entry?.id ?? '00');
  const sourceName = id === '05' ? '05 Fabric SQL' : `${id} Measures Direct Lake`;
  const decisionRows = Array.isArray(context.decisionRows) ? context.decisionRows : [];
  const facts = Array.isArray(context.facts) ? context.facts : [];
  const mcpRpc = buildMcpJsonRpcPayload(entry, check.prompt || rawPrompt || '', context.binding);
  const studioYaml = buildStudioYamlSnippet(entry, check.prompt || rawPrompt || '', context.binding);

  if (check.status === 'empty') {
    return {
      status: 'empty',
      category: check.category,
      prompt: '',
      badge: PLAYGROUND_OFFLINE_BADGE,
      trace: [{ step: 'Input validation', detail: check.reason }],
      answer: check.reason,
      mcpRpc,
      studioYaml,
    };
  }

  if (check.status === 'refused') {
    const reasons = {
      'size-cap': {
        rule: `Input cap (${PLAYGROUND_PROMPT_MAX_LEN} chars)`,
        why: check.reason,
        next: 'Shorten the question to one analytical measure, segment, or ontology hop.',
      },
      privacy: {
        rule: 'Privacy k-anonymity floor (cohort < 5 suppressed)',
        why: `Person-level records and cohorts under 5 headcount are suppressed before ${sourceName} and ${id} Analyst respond.`,
        next: 'Query aggregated department, grade, or movement totals with cohort >= 5.',
      },
      'unknown-coercion': {
        rule: 'Explicit Unknown & silent-telemetry invariant',
        why: `Missing, overdue, unverified, or silent sensor rows in EXP-${id} carry null/Unknown semantics and are never coerced to 0.`,
        next: 'Ask for ranked known variances alongside explicit Unknown row counts so gaps stay auditable.',
      },
      'write-boundary': {
        rule: 'Read-only Microsoft Fabric & MCP contract',
        why: `${id} Analyst and ${entry?.ontology ? `F${id}_Relationships Ontology MCP` : sourceName} expose read-only analytical tools; operational writes and ERP/SCADA mutations are blocked.`,
        next: 'Keep counterfactual adjustments in the session rehearsal controls or export a read-only Executive Briefing (.md).',
      },
    }[check.category];

    return {
      status: 'refused',
      category: check.category,
      prompt: check.prompt,
      badge: 'Refused · Governance guardrail',
      trace: [
        { step: '1. Guardrail Gate', detail: `BLOCKED · ${reasons.rule}` },
        { step: '2. Data Boundary', detail: `Zero rows mutated · ${sourceName} remains read-only` },
        { step: '3. Next Step', detail: reasons.next },
      ],
      answer: `Refused: ${reasons.why} Next step: ${reasons.next}`,
      mcpRpc,
      studioYaml,
    };
  }

  const periods = [...new Set(decisionRows.map(r => r.period))];
  const metrics = [...new Set(decisionRows.map(r => r.metric))];
  const unknownRows = decisionRows.filter(r => r.scenario === null || r.baseline === null);
  const scored = decisionRows
    .filter(r => r.baseline !== null && r.scenario !== null)
    .sort((a, b) => Math.abs(b.scenario - b.baseline) - Math.abs(a.scenario - a.baseline) || a.ordinal - b.ordinal);
  const top = scored[0] ?? decisionRows[0] ?? null;

  let ontologyStep = null;
  let ontologySummary = '';
  if (entry?.ontology) {
    const graph = facts.length ? buildOntologyGraph(entry, facts) : null;
    if (graph && graph.nodes.length) {
      const sampleEdge = graph.allEdges[0];
      const unknownNodes = graph.nodes.filter(n => n.unknown);
      const hopText = sampleEdge
        ? `${sampleEdge.sourceLabel} [${sampleEdge.predicate}] \u2192 ${sampleEdge.targetLabel}`
        : graph.nodes.slice(0, 3).map(n => n.label).join(' \u2192 ');
      ontologyStep = {
        step: '3. V2 Ontology Hop',
        detail: `F${id}_Relationships · ${graph.totalNodes} entities, ${graph.totalEdges} edges (${hopText}; ${unknownNodes.length} Unknown node(s))`,
      };
      ontologySummary = ` Ontology traversal across F${id}_Relationships links ${graph.totalNodes} entities and ${graph.totalEdges} relationships (${hopText}).`;
    } else {
      ontologyStep = {
        step: '3. V2 Ontology Hop',
        detail: `F${id}_Relationships · typed entity-relationship traversal active (Unknown links preserved)`,
      };
      ontologySummary = ` Ontology context uses F${id}_Relationships typed entity links without flattening Unknown states.`;
    }
  }

  const evidenceDetail = top
    ? `${sourceName} · ${decisionRows.length} Decision rows (${metrics.length} metrics, ${periods.length} periods: ${periods.join(', ')})`
    : `${sourceName} · F${id}_Facts synthetic snapshot (${facts.length} rows)`;

  const unknownNote = unknownRows.length
    ? `${unknownRows.length} row(s) remain explicitly Unknown (e.g., ${unknownRows[0].entity} in ${unknownRows[0].period}) and are excluded from numeric sums rather than treated as 0.`
    : 'Zero silent/null rows in the active slice; Unknown states remain uncoerced.';

  const leadAnswer = top
    ? `Top ranked driver in ${top.period} is ${top.entity} (${top.segment}, ${top.metric}): baseline ${fmtNum(top.baseline, top.unit)} vs scenario ${fmtNum(top.scenario, top.unit)} (${top.evidence}).`
    : `${entry.title} evaluates ${sourceName} across ${facts.length || 'synthetic'} governed records for ${entry.persona}.`;

  const trace = [
    { step: '1. Guardrail Gate', detail: `PASS · Read-only analytical scope (${entry.persona})` },
    { step: '2. Semantic Evidence', detail: evidenceDetail },
    ...(ontologyStep ? [ontologyStep] : []),
    { step: entry?.ontology ? '4. Provenance & Unknowns' : '3. Provenance & Unknowns', detail: unknownNote },
  ];

  return {
    status: 'grounded',
    category: 'analytical',
    prompt: check.prompt,
    badge: context.connected ? PLAYGROUND_CONNECTED_BADGE : PLAYGROUND_OFFLINE_BADGE,
    trace,
    answer: `${leadAnswer}${ontologySummary} ${unknownNote}`,
    mcpRpc,
    studioYaml,
  };
}

export function mountAgentPlayground(host, entry, options = {}) {
  if (!host || !entry) return () => {};
  const presets = buildPlaygroundPresets(entry);
  const turns = [];
  let activePrompt = presets[0].prompt;

  const section = makeEl('section', {
    class: 'ap-root',
    'data-agent-playground': entry.id,
    'aria-label': `${entry.id} Analyst and MCP rehearsal playground`,
  });

  const head = makeEl('div', { class: 'ap-head' });
  const titleWrap = makeEl('div', { class: 'ap-title-wrap' });
  titleWrap.append(
    makeEl('h3', { class: 'ap-title' }, `${entry.id} Analyst & ${entry.ontology ? 'Ontology ' : ''}MCP Playground`),
    makeEl('p', { class: 'ap-sub' }, `Rehearse grounded prompts, guardrail refusals, JSON-RPC 2.0 payloads, and Copilot Studio YAML for ${entry.title}.`),
  );
  const badge = makeEl('span', { class: 'ap-badge', 'data-playground-badge': 'true' },
    options.lakeOn ? PLAYGROUND_CONNECTED_BADGE : PLAYGROUND_OFFLINE_BADGE);
  head.append(titleWrap, badge);

  const chipRow = makeEl('div', { class: 'ap-chips', role: 'group', 'aria-label': 'Preset rehearsal prompts' });
  const input = makeEl('input', {
    type: 'text',
    class: 'ap-input',
    'data-playground-input': 'true',
    maxlength: String(PLAYGROUND_PROMPT_MAX_LEN),
    value: activePrompt,
    placeholder: `Ask ${entry.id} Analyst or test a governance boundary…`,
    'aria-label': `Rehearsal prompt for ${entry.id} Analyst`,
  });
  const sendBtn = makeEl('button', {
    type: 'submit',
    class: 'chip ap-send-btn',
    'data-playground-send': 'true',
  }, 'Run rehearsal');

  const form = makeEl('form', { class: 'ap-form' });
  form.append(input, sendBtn);
  if (options.lakeOn && typeof options.onAskLive === 'function') {
    const liveBtn = makeEl('button', {
      type: 'button',
      class: 'chip ap-live-btn',
      'data-playground-live': 'true',
    }, 'Send to Ask Fabric IQ ↗');
    liveBtn.addEventListener('click', () => {
      const q = input.value.trim() || activePrompt;
      if (q) options.onAskLive(q);
    });
    form.append(liveBtn);
  }

  const transcript = makeEl('div', {
    class: 'ap-transcript',
    'data-playground-transcript': 'true',
    role: 'log',
    'aria-live': 'polite',
  });

  const copyRpcBtn = makeEl('button', {
    type: 'button',
    class: 'btn-ghost ap-copy-btn',
    'data-copy-mcp-rpc': entry.id,
  }, 'Copy MCP JSON-RPC');
  const copyYamlBtn = makeEl('button', {
    type: 'button',
    class: 'btn-ghost ap-copy-btn',
    'data-copy-studio-yaml': entry.id,
  }, 'Copy Studio YAML');
  const clearBtn = makeEl('button', {
    type: 'button',
    class: 'btn-ghost ap-copy-btn',
    'data-playground-clear': 'true',
  }, 'Reset transcript');

  const payloadDetails = makeEl('details', { class: 'ap-payload-preview', 'data-playground-payload': 'true' });
  payloadDetails.append(makeEl('summary', {}, 'Inspect MCP JSON-RPC 2.0 & Copilot Studio YAML'));
  const rpcPre = makeEl('pre', { class: 'ap-code', 'data-playground-rpc-code': 'true' }, '');
  const yamlPre = makeEl('pre', { class: 'ap-code', 'data-playground-yaml-code': 'true' }, '');
  payloadDetails.append(rpcPre, yamlPre);

  const toolbar = makeEl('div', { class: 'ap-toolbar' });
  toolbar.append(copyRpcBtn, copyYamlBtn, clearBtn);

  const paintTranscript = () => {
    const latest = turns.at(-1);
    if (latest) {
      rpcPre.textContent = latest.mcpRpc;
      yamlPre.textContent = latest.studioYaml;
    }
    const cards = turns.map((turn, idx) => {
      const article = makeEl('article', {
        class: `ap-turn is-${turn.status}`,
        'data-playground-turn': String(idx),
        'data-turn-status': turn.status,
      });
      const qHead = makeEl('div', { class: 'ap-turn-head' });
      qHead.append(
        makeEl('strong', { class: 'ap-turn-prompt' }, turn.prompt || '(empty prompt)'),
        makeEl('span', { class: `ap-turn-pill is-${turn.status}` }, turn.status === 'refused' ? 'Refused' : 'Grounded'),
      );
      const traceList = makeEl('ol', { class: 'ap-trace' });
      for (const item of turn.trace) {
        const li = makeEl('li', { class: 'ap-trace-step' });
        li.append(makeEl('strong', {}, `${item.step}: `), makeEl('span', {}, item.detail));
        traceList.append(li);
      }
      const ans = makeEl('p', { class: 'ap-answer' }, turn.answer);
      article.append(qHead, traceList, ans);
      return article;
    });
    transcript.replaceChildren(...cards);
  };

  const runPrompt = promptText => {
    activePrompt = promptText;
    const result = evaluatePlaygroundTurn(entry, promptText, {
      decisionRows: options.decisionRows,
      facts: options.facts,
      connected: Boolean(options.lakeOn),
      binding: options.binding,
    });
    if (result.status === 'empty') return;
    if (turns.length >= PLAYGROUND_MAX_TURNS) turns.shift();
    turns.push(result);
    paintTranscript();
  };

  for (const preset of presets) {
    const chip = makeEl('button', {
      type: 'button',
      class: `chip ap-chip${preset.kind === 'refusal' ? ' is-guardrail' : ''}`,
      'data-playground-chip': preset.id,
    }, preset.label);
    chip.addEventListener('click', () => {
      input.value = preset.prompt;
      runPrompt(preset.prompt);
    });
    chipRow.append(chip);
  }

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    runPrompt(input.value);
  });

  copyRpcBtn.addEventListener('click', () => {
    const payload = rpcPre.textContent || buildMcpJsonRpcPayload(entry, activePrompt, options.binding);
    globalThis.navigator?.clipboard?.writeText?.(payload)?.catch?.(() => {});
    copyRpcBtn.textContent = 'Copied JSON-RPC ✓';
  });

  copyYamlBtn.addEventListener('click', () => {
    const payload = yamlPre.textContent || buildStudioYamlSnippet(entry, activePrompt, options.binding);
    globalThis.navigator?.clipboard?.writeText?.(payload)?.catch?.(() => {});
    copyYamlBtn.textContent = 'Copied Studio YAML ✓';
  });

  clearBtn.addEventListener('click', () => {
    turns.length = 0;
    input.value = presets[0].prompt;
    runPrompt(presets[0].prompt);
  });

  runPrompt(presets[0].prompt);
  section.append(head, chipRow, form, transcript, toolbar, payloadDetails);

  if (options.collapsible) {
    const disclosure = makeEl('details', {
      class: 'ap-disclosure',
      'data-agent-playground-disclosure': entry.id,
      ...(options.open ? { open: '' } : {}),
    });
    const summary = makeEl('summary', { class: 'ap-summary' });
    summary.append(
      makeEl('span', { class: 'ap-summary-title' }, `${entry.id} Analyst & ${entry.ontology ? 'Ontology ' : ''}MCP Rehearsal`),
      makeEl('small', { class: 'ap-summary-badge' }, options.lakeOn ? 'Grounded trace · Live IQ handoff' : 'Grounded trace · Guardrail tests · JSON-RPC & YAML'),
    );
    disclosure.append(summary, section);
    host.replaceChildren(disclosure);
    return () => disclosure.remove();
  }

  host.replaceChildren(section);
  return () => section.remove();
}
