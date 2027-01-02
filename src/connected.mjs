import { connectorsService } from '@microsoft/rayfin-connectors';
import { functionsService } from '@microsoft/rayfin-functions';
import { fabricIqMcp, createFabricIqMcpConnectorClient } from '@microsoft/rayfin-connector-fabric-iq-mcp';
import { createClient, signInToFabric, readLake, readDecision } from './finance-client.mjs';
import { signInButton, needsSignIn, wrongViewer, viewerMismatch, ORIGINAL_ACCOUNT } from './sign-in-button.mjs';
import { mountBuildingTwin } from './building-twin.mjs';
import { mountCarFleet } from './car-fleet.mjs';
import { mountPlantLive } from './plant-live.mjs';
import { validateWaveFrame } from './twin-stage.mjs';

// The 3D twins for 16, 18 and 20 are mounted by the Explore view, not here, so verified frames reach
// them as document events. The frame is validated first: a rejected frame is never announced.
// signals_model.py emits 14 to 15 rows per wave for 16, 18 and 20; validateWaveFrame caps at 64.
function createSystemTwinAdapter(domain) {
  const announce = (type, detail) => globalThis.document?.dispatchEvent?.(new CustomEvent(type, {detail: {domain, ...detail}}));
  return {
    onFrame(frame) {
      validateWaveFrame(frame, domain);
      announce('fabric-telemetry:frame', {frame});
    },
    onStatus(text) {
      announce('fabric-telemetry:status', {text: String(text ?? '').slice(0, 240)});
    },
  };
}

const domains = {'04':'plant','08':'cars','09':'building','16':'grid','18':'telecom','20':'aviation','22':'finops'};
const metrics = {
  plant: {productive_s:'Productive seconds', rejects:'Rejects', heartbeat:'Heartbeat'},
  cars: {battery_pct:'Battery %', pickups:'Pickups', state:'State code'},
  building: {power_kw:'Power kW', heating:'Heating', occupied:'Occupancy', wifi:'Wi-Fi devices', motion:'Motion', lights:'Lights'},
  grid: {apparent_mva:'Apparent MVA', load_pct:'Thermal loading %', bess_soe_pct:'BESS SOE %'},
  telecom: {p99_ms:'Slice p99 ms', sinr_db:'Radio SINR dB', span_util_pct:'Span util %'},
  aviation: {turn_progress_pct:'Turn progress %', holdover_remaining_min:'Holdover remaining min', gse_battery_pct:'GSE battery %'},
  finops: {kv_cache_pct:'KV-cache %', power_kw:'Rack power kW', ttft_ms:'p95 TTFT ms'},
};

// Same shapes as rayfin/functions/src/function_app.ts; anything else is never shown or sent back.
const guidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const runPattern = /^S\d{8}T\d{4}Z$/;
const pendingStates = ['NotStarted','InProgress','Running'];
const framedStates = [...pendingStates,'Completed'];

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function telemetry(root, code, acquire, signal, twin) {
  const domain = domains[code];
  const panel = element('section','');
  panel.className = 'history-panel stream-bar';
  const start = element('button','Start telemetry');
  start.className = 'primary';
  const emitter = code === '09' ? 'F09_BuildingSensors' : `F${code}_Emitter`;
  const status = element('p',`${emitter} · 10 waves, 20 s apart · Synthetic`);
  status.setAttribute('role','status');
  const picker = element('select','');
  picker.setAttribute('aria-label','Telemetry metric');
  for (const [key,label] of Object.entries(metrics[domain])) picker.append(new Option(label,key));
  const plot = element('div','');
  plot.className = 'signal-grid';
  let frame;   // last verified frame; only replaced by one that passed validation and drew
  let receipt; // confirmed job, kept in this view only until wave 10 is verified
  let wave = 1;
  function draw(shown = frame) {
    if (!shown) return;
    const rows = shown.rows.filter(r => r.Metric === picker.value);
    if (!rows.length) {
      plot.replaceChildren(element('p',`${picker.selectedOptions[0]?.text ?? 'Metric'} is unavailable in this snapshot.`));
      return;
    }
    const max = Math.max(1, ...rows.map(r => r.Value ?? 0));
    plot.replaceChildren(...rows.map(r => {
      const tile = element('details','');
      const label = element('summary',r.EntityId);
      const known = r.State === 'live' && Number.isFinite(r.Value);
      label.append(element('strong',known ? r.Value.toLocaleString('en-GB',{maximumFractionDigits:2}) : r.State));
      if (known) {
        const meter = document.createElement('meter');
        meter.max = max;
        meter.value = r.Value;
        meter.setAttribute('aria-label',picker.selectedOptions[0].text);
        label.append(meter);
      }
      tile.append(label,element('small',`${r.LastSeen} · ${r.Events} events · ${r.Quality}`));
      return tile;
    }));
  }
  picker.onchange = () => draw();
  const retained = () => frame ? ` Snapshot retained: wave ${frame.wave}/10.` : '';
  // Only the building twin keeps showing the retained wave, so only it needs the not-live reminder.
  const notLive = () => domain === 'building' && frame ? ' Retained data is not live.' : '';
  const kept = () => `${retained()}${notLive()}`;
  const interrupted = () => `${receipt.runId} · Telemetry interrupted.${kept()} Press Resume telemetry to read wave ${wave} again. No new job is submitted.`;
  let active = false;
  start.onclick = async () => {
    if (active) return;
    active = true;
    start.disabled = true;
    try {
      if (!receipt) {
        frame = undefined;
        wave = 1;
        plot.replaceChildren();
        status.textContent = `Starting ${emitter} in Fabric…`;
      } else status.textContent = `${receipt.runId} · Resuming at wave ${wave}…`;
      const client = await acquire();
      if (signal.aborted) return;
      if (!receipt) {
        const run = await client.invoke('startTelemetry',{code});
        if (signal.aborted) return;
        if (run.status === 'busy') {
          status.textContent = `${emitter} is active or started recently. No new job submitted. Check Fabric job history before retrying.`;
          return;
        }
        if (!run || typeof run.jobId !== 'string' || typeof run.runId !== 'string' || !guidPattern.test(run.jobId) ||
            !runPattern.test(run.runId)) throw Error('Missing job receipt');
        receipt = {jobId:run.jobId, runId:run.runId};
        status.textContent = `${receipt.runId} · Waiting for Spark`;
      }
      const {jobId,runId} = receipt;
      const deadline = Date.now() + 12 * 60000;
      while (wave <= 10 && Date.now() < deadline) {
        if (signal.aborted) return;
        const reply = await client.invoke('readTelemetry',{code,jobId,runId,wave});
        if (signal.aborted) return;
        if (!reply || typeof reply !== 'object') throw Error('Unexpected reply');
        const hasFrame = 'frame' in reply;
        // Completed without a frame, or any unknown status, would otherwise poll silently until timeout.
        if (!hasFrame && !pendingStates.includes(reply.status)) throw Error('Unexpected status');
        if (hasFrame) {
          const next = reply.frame;
          if (!next || typeof next !== 'object' || !framedStates.includes(reply.status) ||
              next.wave !== wave || next.domain !== domain || next.runId !== runId ||
              !Array.isArray(next.rows) || !next.rows.length || next.rows.length > 200 ||
              next.rows.some(r => !r || typeof r !== 'object')) {
            throw Error('Unexpected projection');
          }
          // The twin validates first and may throw: nothing is drawn, kept or advanced, and Resume reads this wave again.
          twin?.onFrame(next);
          draw(next);
          frame = next;
          status.textContent = `${runId} · Eventhouse wave ${wave}/10${wave === 10 ? ' · Final snapshot' : ''}`;
          twin?.onStatus(status.textContent);
          wave++;
        }
        if (wave <= 10) await new Promise(resolve => setTimeout(resolve,hasFrame ? 1000 : 8000));
      }
      if (wave <= 10) throw Error('Telemetry timeout');
      receipt = undefined;
      start.textContent = 'Start telemetry';
    } catch (error) {
      if (signal.aborted) return;
      if (wrongViewer(error)) {
        status.textContent = receipt ? `${receipt.runId} · ${ORIGINAL_ACCOUNT}${kept()} Press Resume telemetry afterwards.` : ORIGINAL_ACCOUNT;
        if (receipt) {
          start.textContent = 'Resume telemetry';
          twin?.onStatus(status.textContent);
        }
        return;
      }
      if (needsSignIn(error)) {
        // Sign-in only restores access: the user presses the button again, so no job is started on their behalf.
        status.textContent = receipt ? `${receipt.runId} · Sign in to Fabric to resume telemetry.${kept()}` : 'Sign in to Fabric to start telemetry.';
        if (receipt) twin?.onStatus(status.textContent);
        status.append(signInButton(signInToFabric, () => {
          status.textContent = receipt ? interrupted() : `Signed in. Press Start telemetry when ready. ${emitter} · Synthetic`;
          if (receipt) twin?.onStatus(status.textContent);
          start.focus();
        }));
        if (receipt) start.textContent = 'Resume telemetry';
        return;
      }
      if (receipt) {
        start.textContent = 'Resume telemetry';
        status.textContent = interrupted();
        twin?.onStatus(status.textContent);
      } else {
        status.textContent = `Telemetry stopped${frame ? ' · Last snapshot retained' : ''}. Check ${emitter} jobs and app permissions in Fabric before retrying.`;
        twin?.onStatus(status.textContent);
      }
    } finally {
      active = false;
      start.disabled = false;
    }
  };
  const head = element('div','');
  head.className = 'stream-head';
  head.append(element('h3','Eventhouse telemetry'),start,picker,status);
  panel.append(head,plot);
  root.append(panel);
}

const MAX_IQ_BLOCK_CHARS = 65536;

function cleanIqProse(raw) {
  return String(raw)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

// Extracts only the user-facing Answer from AskPowerBI JSON envelopes while preserving plain-text blocks.
export function extractFabricIqAnswer(blocks) {
  if (!Array.isArray(blocks) || blocks.length > 32) throw Error('No result');
  const parts = [];
  for (const b of blocks) {
    if (b?.type !== 'text' || typeof b.text !== 'string') continue;
    if (b.text.length > MAX_IQ_BLOCK_CHARS) continue;
    const trimmed = b.text.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      let parsed = null;
      try { parsed = JSON.parse(trimmed); } catch { parsed = null; }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
          ('Answer' in parsed || 'answer' in parsed || 'Instructions' in parsed || 'QueriesRan' in parsed)) {
        const ansRaw = typeof parsed.Answer === 'string' ? parsed.Answer
          : typeof parsed.answer === 'string' ? parsed.answer
          : '';
        const cleaned = cleanIqProse(ansRaw);
        if (parsed.Status === 'error' && !cleaned) throw Error('AskPowerBI error');
        if (!cleaned) continue;
        parts.push(parsed.Status === 'partial' && !/\(Partial result\.\)$/i.test(cleaned)
          ? `${cleaned} (Partial result.)`
          : cleaned);
        continue;
      }
    }
    parts.push(b.text);
  }
  return parts.join('\n');
}

export function mountConnected(root, entry, binding, options = {}) {
  const askOnly = Boolean(options?.askOnly);
  const focusAsk = Boolean(options?.focusAsk);
  const controller = new AbortController();
  const {signal} = controller;
  let pending;
  let viewer; // opaque ID of the viewer who opened this view; only that viewer may resume or ask
  let live;
  const evict = wrapper => {
    // A session loss ends the cached client; the next explicit action opens a fresh one.
    if (live !== wrapper) return;
    live = pending = undefined;
    try { wrapper.dispose(); } catch { console.error('Fabric session cleanup failed'); }
  };
  const acquire = () => pending ??= open().catch(error => { pending = undefined; throw error; });
  const open = async () => {
    const client = await createClient('assistant',{
      services:{
        connectors:connectorsService({configs:{assistant:{connector:'fabriciqmcp'}}, runtime:{assistant:fabricIqMcp()}}),
        functions:functionsService(),
      },
      async invoke(client, action, params) {
        if (action === 'ask') return createFabricIqMcpConnectorClient(client.connectors.assistant)
          .ask(binding.model,params.messages,{signal:params.signal});
        const output = await client.functions[action].invoke(params,{timeoutMs:45000});
        return typeof output === 'string' ? JSON.parse(output) : output;
      },
    });
    if (viewer === undefined) viewer = client.viewerId;
    if (typeof viewer !== 'string' || client.viewerId !== viewer) {
      try { client.dispose(); } catch { console.error('Fabric session cleanup failed'); }
      throw viewerMismatch();
    }
    const wrapper = {
      dispose: () => client.dispose(),
      invoke: async (...args) => {
        try {
          return await client.invoke(...args);
        } catch (error) {
          if (error?.stage === 'auth') evict(wrapper);
          throw error;
        }
      },
    };
    live = wrapper;
    return wrapper;
  };
  const streamSlot = element('div','');
  streamSlot.className = 'stream-slot';
  let twin;
  if (!askOnly) {
    if (domains[entry.id] && binding.telemetry) root.append(streamSlot);
    if (entry.id === '04') {
      const stage = element('div','');
      root.append(stage);
      twin = mountPlantLive(stage, {
        signal,
        loadShift: async () => {
          const [production, decision] = await Promise.all([
            readLake('04'),
            readDecision('04').catch(() => null),
          ]);
          return {production, decision};
        },
        describe: (error, retry) => {
          if (wrongViewer(error)) return {text: ORIGINAL_ACCOUNT};
          if (needsSignIn(error)) {
            return {text: 'Sign in to Fabric to read Shift B production. ', node: signInButton(signInToFabric, retry)};
          }
        },
      });
    } else if (entry.id === '08') {
      const stage = element('div','');
      root.append(stage);
      twin = mountCarFleet(stage, {
        signal,
        loadFleet: async () => {
          const [vehicles, decision] = await Promise.all([
            readLake('08'),
            readDecision('08').catch(() => null),
          ]);
          return {vehicles, decision};
        },
        describe: (error, retry) => {
          if (wrongViewer(error)) return {text: ORIGINAL_ACCOUNT};
          if (needsSignIn(error)) {
            return {text: 'Sign in to Fabric to read depot readiness. ', node: signInButton(signInToFabric, retry)};
          }
        },
      });
    } else if (entry.id === '09') {
      // The cutaway leads Explore. The day comes through the same cached session as telemetry and Ask.
      const stage = element('div','');
      root.append(stage);
      twin = mountBuildingTwin(stage, {
        signal,
        loadDay: async () => (await acquire()).invoke('readBuildingDay',{code:'09'}),
        describe: (error, retry) => {
          if (wrongViewer(error)) return {text: ORIGINAL_ACCOUNT};
          if (needsSignIn(error)) {
            return {text: 'Sign in to Fabric to read the replay day. ', node: signInButton(signInToFabric, retry)};
          }
        },
      });
    } else if (entry.id === '16') twin = createSystemTwinAdapter('grid');
    else if (entry.id === '18') twin = createSystemTwinAdapter('telecom');
    else if (entry.id === '20') twin = createSystemTwinAdapter('aviation');
    else if (entry.id === '22') twin = createSystemTwinAdapter('finops');
    if (domains[entry.id] && binding.telemetry) telemetry(streamSlot,entry.id,acquire,signal,twin);
  }
  const panel = element('details','');
  panel.className = 'history-panel iq-disclosure';
  const form = element('form','');
  const question = document.createElement('input');
  question.type = 'search';
  question.required = true;
  question.maxLength = 500;
  question.setAttribute('aria-label','Question about this model');
  question.value = typeof binding?.prompt === 'string' && binding.prompt.trim()
    ? binding.prompt
    : (typeof entry?.question === 'string' ? entry.question : '');
  const send = element('button','Ask');
  send.className = 'iq-ask-btn';
  const cancel = element('button','Cancel');
  cancel.className = 'iq-cancel-btn';
  cancel.type = 'button';
  cancel.disabled = true;
  const answer = element('p','');
  answer.className = 'iq-answer';
  answer.setAttribute('role','status');
  let history = [];
  let request;
  cancel.onclick = () => request?.abort();
  signal.addEventListener('abort', () => request?.abort(), {once:true});
  form.onsubmit = async event => {
    event.preventDefault();
    if (send.disabled || !question.value.trim()) return;
    request = new AbortController();
    const timer = setTimeout(() => request.abort(), 120000);
    send.disabled = question.disabled = true;
    cancel.disabled = false;
    answer.textContent = 'Asking Fabric IQ…';
    try {
      const client = await acquire();
      request.signal.throwIfAborted();
      const slice = [...(root.parentElement?.querySelectorAll('.control-strip select, #fb-month, .ip-ctl select, .ip-ctl button[aria-pressed="true"], .dp-field select') ?? [])]
        .map(el => el.tagName === 'SELECT'
          ? `${el.getAttribute('aria-label') || el.labels?.[0]?.firstChild?.textContent?.trim() || 'Filter'}: ${el.selectedOptions?.[0]?.text ?? el.value}`
          : `${el.closest('[role="group"]')?.getAttribute('aria-label') || 'Slice'}: ${el.textContent?.trim()}`)
        .filter(Boolean).join('; ');
      const content = `Use only ${entry.title} synthetic model data. Cite the measure and period. ` +
        `Do not infer simulated changes. View: ${slice || 'model only'}. ${question.value.trim()}`;
      const response = await client.invoke('ask',{messages:[...history,{role:'user',content}],signal:request.signal});
      request.signal.throwIfAborted();
      const blocks = response.result.content;
      if (response.result.isError || !Array.isArray(blocks) || blocks.length > 32) throw Error('No result');
      const text = extractFabricIqAnswer(blocks);
      if (!text.trim()) throw Error('No text');
      history = Array.isArray(response.messages)
        ? response.messages.slice(-6)
        : [...history, { role: 'assistant', content: text }].slice(-6);
      answer.textContent = text;
      question.value = '';
      question.placeholder = 'Ask a follow-up';
    } catch (error) {
      if (wrongViewer(error) && !request.signal.aborted) {
        answer.textContent = ORIGINAL_ACCOUNT;
        return;
      }
      if (needsSignIn(error) && !request.signal.aborted) {
        // Sign-in only restores access. The question stays in the box and is sent only when the user presses Ask.
        answer.textContent = 'Sign in to Fabric to ask. ';
        answer.append(signInButton(signInToFabric, () => {
          answer.textContent = 'Signed in. Your question is kept. Press Ask to send it.';
          question.focus();
        }));
        return;
      }
      answer.textContent = request.signal.aborted ? 'Request cancelled or timed out.' :
        'No answer. Check Fabric IQ availability, sign-in and model access before retrying.';
    } finally {
      clearTimeout(timer);
      send.disabled = question.disabled = false;
      cancel.disabled = true;
    }
  };
  form.className = 'row';
  form.append(question,send,cancel);
  const quickRow = element('div','');
  quickRow.className = 'chips iq-starters';
  for (const [label, promptText] of [
    ['Primary variance', `Summarize the largest confirmed variance in ${entry.title} and cite its measure and period.`],
    ['Entity lineage', `List the key entities and relationships governing ${entry.title}.`],
    ['Data completeness', `Report any missing, unestimated or silent records in ${entry.title} without treating missing values as zero.`],
  ]) {
    const chipBtn = element('button', label);
    chipBtn.type = 'button';
    chipBtn.className = 'chip';
    chipBtn.onclick = () => {
      question.value = promptText;
      question.focus?.();
    };
    quickRow.append(chipBtn);
  }
  const onIqPrefill = ev => {
    const qText = ev?.detail?.question;
    if (typeof qText === 'string' && qText.trim()) {
      panel.open = true;
      question.value = qText.trim().slice(0, 500);
      answer.textContent = 'Context loaded. Press Ask to query Fabric IQ.';
      question.focus?.();
    }
  };
  globalThis.document?.addEventListener?.('fabric-iq:prefill', onIqPrefill);
  signal.addEventListener('abort', () => {
    globalThis.document?.removeEventListener?.('fabric-iq:prefill', onIqPrefill);
  }, {once:true});
  const askSummary = element('summary',`Ask Fabric IQ · ${entry.title}`);
  askSummary.className = 'iq-summary';
  panel.append(askSummary,quickRow,form,answer,
    element('small','AI output is unverified. Compare with the model, not replay or local actions.'));
  root.append(panel);
  if (focusAsk) {
    panel.open = true;
    queueMicrotask(() => question.focus?.());
  }
  return () => {
    controller.abort();
    pending?.then(client => client.dispose()).catch(() => console.error('Fabric session cleanup failed'));
  };
}
