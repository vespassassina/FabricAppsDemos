import { AudienceType, UserDataFunctions, type RayfinContext } from '@microsoft/fabric-user-data-functions';
import { workspace, sources } from './bindings.js';

const udf = new UserDataFunctions();
const guid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pending = new Set<string>();

function source(code: string) {
  if (code !== '04' && code !== '08' && code !== '09') throw Error('Unsupported demo');
  const binding = sources[code];
  if (![workspace, binding.notebook, binding.lake].every(id => guid.test(id))) throw Error('Missing binding');
  return binding;
}

function endpoint(code: string) {
  return `https://api.fabric.microsoft.com/v1/workspaces/${workspace}/items/${source(code).notebook}/jobs/instances`;
}

async function read(response: Response) {
  const limit = 262144;
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit)
    throw Error('Check the gallery identity and resource access');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) return JSON.parse(text + decoder.decode());
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error('Telemetry response too large');
    }
    text += decoder.decode(chunk.value, {stream:true});
  }
}

udf.func('startTelemetry', async (
  ctx: RayfinContext<Record<string, never>, AudienceType.Fabric>, code: string,
): Promise<string> => {
  const jobs = endpoint(code);
  if (!ctx.user.id) throw Error('Sign in before starting telemetry');
  const busy = JSON.stringify({status:'busy'});
  if (pending.has(code)) return busy;
  pending.add(code);
  try {
    const headers = {Authorization: `Bearer ${ctx.Tokens.Fabric}`, 'Content-Type':'application/json',
      'x-ms-fabric-skill':'spark-cli'};
    const list = await read(await fetch(jobs, {headers, signal:AbortSignal.timeout(15000)}));
    const runId = `S${new Date().toISOString().slice(0,16).replace(/[-:]/g,'')}Z`;
    if (!Array.isArray(list.value) || list.value.length > 1000 || list.continuationToken)
      throw Error('Cannot verify notebook job history');
    if (list.value.some((job: {status:string, startTimeUtc:string}) =>
          !['Completed','Failed','Cancelled','Deduped'].includes(job.status) ||
          Date.now() - Date.parse(job.startTimeUtc) < 60000)) return busy;
    const response = await fetch(`${jobs}?jobType=RunNotebook`, {method:'POST', headers,
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify({executionData:{parameters:{runId:{type:'string',value:runId}}}})});
    const location = response.headers.get('location');
    const jobId = location && new URL(location).pathname.split('/').filter(Boolean).at(-1);
    if (response.status !== 202 || !jobId || !guid.test(jobId)) throw Error('Check Fabric job history before retrying');
    return JSON.stringify({runId,jobId});
  } finally {
    pending.delete(code);
  }
}, []);

udf.func('readTelemetry', async (
  ctx: RayfinContext<Record<string, never>, AudienceType.Fabric | AudienceType.Storage>,
  code: string, jobId: string, runId: string, wave: number,
): Promise<string> => {
  if (!ctx.user.id || !guid.test(jobId) || !/^S\d{8}T\d{4}Z$/.test(runId) ||
      !Number.isInteger(wave) || wave < 1 || wave > 10) throw Error('Invalid telemetry request');
  const binding = source(code);
  const job = await read(await fetch(`${endpoint(code)}/${jobId}`, {
    headers:{Authorization:`Bearer ${ctx.Tokens.Fabric}`, 'x-ms-fabric-skill':'spark-cli'},
    signal:AbortSignal.timeout(15000)}));
  if (job.id !== jobId || !['NotStarted','InProgress','Running','Completed'].includes(job.status))
    throw Error('Emitter stopped. Check notebook history');
  const path = `https://onelake.dfs.fabric.microsoft.com/${workspace}/${binding.lake}/Files/gallery-signals/${runId}/${wave}.json`;
  const response = await fetch(path, {headers:{Authorization:`Bearer ${ctx.Tokens.Storage}`},signal:AbortSignal.timeout(15000)});
  if (response.status === 404 && job.status !== 'Completed') return JSON.stringify({status:job.status});
  const frame = await read(response);
  if (frame.domain !== binding.domain || frame.runId !== runId || frame.wave !== wave ||
      !Array.isArray(frame.rows) || !frame.rows.length || frame.rows.length > 200) throw Error('Telemetry mismatch');
  return JSON.stringify({status:job.status,frame});
}, []);
