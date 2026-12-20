import { connectorsService } from '@microsoft/rayfin-connectors';
import { functionsService } from '@microsoft/rayfin-functions';
import { fabricIqMcp, createFabricIqMcpConnectorClient } from '@microsoft/rayfin-connector-fabric-iq-mcp';
import { createClient } from './finance-client.mjs';

const domains = {'04':'plant','08':'cars','09':'building'};
const metrics = {
  plant: {productive_s:'Productive seconds', rejects:'Rejects', heartbeat:'Heartbeat'},
  cars: {battery_pct:'Battery %', pickups:'Pickups', state:'State code'},
  building: {kwh:'Energy kWh', occupied:'Occupancy'},
};

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function telemetry(root, code, acquire, signal) {
  const domain = domains[code];
  const panel = element('section','');
  panel.className = 'history-panel';
  const start = element('button','Start telemetry');
  const status = element('p',`F${code}_Emitter · 10 waves, 20 s apart · Synthetic`);
  status.setAttribute('role','status');
  const picker = element('select','');
  picker.setAttribute('aria-label','Telemetry metric');
  for (const [key,label] of Object.entries(metrics[domain])) picker.append(new Option(label,key));
  const plot = element('div','');
  plot.className = 'signal-grid';
  let frame;
  function draw() {
    if (!frame) return;
    const rows = frame.rows.filter(r => r.Metric === picker.value);
    if (!rows.length) throw Error('Missing metric');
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
  picker.onchange = draw;
  start.onclick = async () => {
    start.disabled = true;
    frame = undefined;
    plot.replaceChildren();
    status.textContent = `Starting F${code}_Emitter in Fabric…`;
    try {
      const client = await acquire();
      if (signal.aborted) return;
      const run = await client.invoke('startTelemetry',{code});
      if (run.status === 'busy') {
        status.textContent = `F${code}_Emitter is active or started recently. No new job submitted. Check Fabric job history before retrying.`;
        return;
      }
      if (!run.jobId || !run.runId) throw Error('Missing job receipt');
      const deadline = Date.now() + 12 * 60000;
      let wave = 1;
      status.textContent = `${run.runId} · Waiting for Spark`;
      while (wave <= 10 && Date.now() < deadline) {
        if (signal.aborted) return;
        const reply = await client.invoke('readTelemetry',{code,jobId:run.jobId,runId:run.runId,wave});
        if (signal.aborted) return;
        if (reply.frame) {
          frame = reply.frame;
          if (frame.wave !== wave || frame.domain !== domain || frame.runId !== run.runId ||
              !Array.isArray(frame.rows) || frame.rows.length > 200) throw Error('Unexpected projection');
          draw();
          status.textContent = `${run.runId} · Eventhouse wave ${wave}/10${wave === 10 ? ' · Final snapshot' : ''}`;
          wave++;
        }
        if (wave <= 10) await new Promise(resolve => setTimeout(resolve,reply.frame ? 1000 : 8000));
      }
      if (wave <= 10) throw Error('Telemetry timeout');
    } catch {
      status.textContent = `Telemetry stopped${frame ? ' · Last snapshot retained' : ''}. Check F${code}_Emitter jobs and app permissions in Fabric before retrying.`;
    } finally {
      start.disabled = false;
    }
  };
  panel.append(element('h3','Eventhouse telemetry'),start,picker,status,plot);
  root.append(panel);
}

export function mountConnected(root, entry, binding) {
  const controller = new AbortController();
  const {signal} = controller;
  let pending;
  const acquire = () => pending ??= createClient('assistant',{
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
  }).catch(error => { pending = undefined; throw error; });
  if (domains[entry.id] && binding.telemetry) telemetry(root,entry.id,acquire,signal);
  const panel = element('details','');
  panel.className = 'history-panel';
  const form = element('form','');
  const question = document.createElement('input');
  question.type = 'search';
  question.required = true;
  question.maxLength = 500;
  question.setAttribute('aria-label','Question about this model');
  question.value = binding.prompt;
  const send = element('button','Ask');
  const cancel = element('button','Cancel');
  cancel.type = 'button';
  cancel.disabled = true;
  const answer = element('p','');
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
      const slice = [...root.parentElement.querySelectorAll('.control-strip select, #fb-month')]
        .map(s => `${s.labels?.[0]?.firstChild?.textContent?.trim() || 'Filter'}: ${s.selectedOptions[0]?.text}`).join('; ');
      const content = `Use only ${entry.title} synthetic model data. Cite the measure and period. ` +
        `Do not infer simulated changes. View: ${slice || 'model only'}. ${question.value.trim()}`;
      const response = await client.invoke('ask',{messages:[...history,{role:'user',content}],signal:request.signal});
      request.signal.throwIfAborted();
      const blocks = response.result.content;
      if (response.result.isError || !Array.isArray(blocks) || blocks.length > 32) throw Error('No result');
      const text = blocks.filter(b => b?.type === 'text' && typeof b.text === 'string' && b.text.length <= 16000)
        .map(b => b.text).join('\n');
      if (!text.trim()) throw Error('No text');
      history = response.messages.slice(-6);
      answer.textContent = text;
      question.value = '';
      question.placeholder = 'Ask a follow-up';
    } catch {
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
  panel.append(element('summary',`Ask Fabric IQ · ${entry.title}`),form,answer,
    element('small','AI output is unverified. Compare with the model, not replay or local actions.'));
  root.append(panel);
  return () => {
    controller.abort();
    pending?.then(client => client.dispose()).catch(() => console.error('Fabric session cleanup failed'));
  };
}
