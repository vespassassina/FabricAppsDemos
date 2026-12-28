import { AudienceType, UserDataFunctions, type RayfinContext } from '@microsoft/fabric-user-data-functions';
import { workspace, sources } from './bindings.js';

const udf = new UserDataFunctions();
const guid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pending = new Set<string>();

function source(code: string) {
  if (code !== '04' && code !== '08' && code !== '09' && code !== '16' && code !== '18' && code !== '20' && code !== '22') throw Error('Unsupported demo');
  const binding = sources[code];
  if (!binding || ![workspace, binding.notebook, binding.lake].every(id => guid.test(id))) throw Error('Missing binding');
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
    const launch = code === '09'
      ? `https://api.fabric.microsoft.com/v1/workspaces/${workspace}/notebooks/${source(code).notebook}/jobs/execute/instances?beta=false`
      : `${jobs}?jobType=RunNotebook`;
    const request = code === '09' ? {executionData:{compute:'Spark'},parameters:[
      {name:'runId',type:'Text',value:runId},
      {name:'_inlineInstallationEnabled',type:'Boolean',value:true},
    ]} : {executionData:{parameters:{runId:{type:'string',value:runId}}}};
    const response = await fetch(launch, {method:'POST', headers,
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify(request)});
    const location = response.headers.get('location');
    const jobId = location && new URL(location).pathname.split('/').filter(Boolean).at(-1);
    if (response.status !== 202 || !jobId || !guid.test(jobId)) throw Error('Check Fabric job history before retrying');
    return JSON.stringify({runId,jobId});
  } finally {
    pending.delete(code);
  }
}, []);

// D47: the fixed synthetic replay day. No path input; only Building (09) can ask for it.
udf.func('readBuildingDay', async (
  ctx: RayfinContext<Record<string, never>, AudienceType.Storage>, code: string,
): Promise<string> => {
  if (!ctx.user.id || code !== '09') throw Error('Invalid building request');
  const binding = source('09');
  const path = `https://onelake.dfs.fabric.microsoft.com/${workspace}/${binding.lake}/Files/gallery-signals/building-day-v1.json`;
  const day = await read(await fetch(path, {headers:{Authorization:`Bearer ${ctx.Tokens.Storage}`},
    signal:AbortSignal.timeout(15000)}));
  if (day?.domain !== 'building' || !Array.isArray(day.frames) || day.frames.length !== 96) throw Error('Building day mismatch');
  return JSON.stringify(day);
}, []);

// Same device set and units as fabric/streaming/emit_building.py, which refuses to save anything else.
const buildingUnits: Record<string, string> = {power_kw:'kW', heating:'flag', occupied:'flag', wifi:'count', motion:'flag', lights:'flag'};
const buildingRooms = ['R101','R102','R103','R201','R202','R203'];
// Name, floor, open hour, close hour, open kW, closed kW per room, as Rooms and OperatingSchedules in building.kql.
const buildingFacts: Record<string, [string, number, number, number, number, number]> = {
  R101:['Reception',1,7,19,4.5,0.6], R102:['Studio',1,8,18,3.5,0.4], R103:['Cafe',1,7,19,4.5,0.6],
  R201:['Library',2,8,18,3.5,0.4], R202:['Boardroom',2,8,18,2.5,0.3], R203:['Workshop',2,8,18,2.5,0.3]};

// Fabric UTC timestamp (Z, 0 to 7 fractional digits) as milliseconds, or null.
function utcMillis(text: unknown): number | null {
  const m = typeof text === 'string' ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?Z$/.exec(text) : null;
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const d = new Date(ms);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day &&
    hour < 24 && minute < 60 && second < 60 ? ms : null;
}

// AfterHours as building.kql computes it in Europe/Brussels (CEST between the last Sundays of March and
// October at 01:00 UTC), written out so it needs no time zone data.
function afterHoursAt(entity: string, ms: number): boolean {
  const year = new Date(ms).getUTCFullYear();
  const lastSunday = (month: number) => {
    const end = new Date(Date.UTC(year, month + 1, 0));
    return Date.UTC(year, month, end.getUTCDate() - end.getUTCDay(), 1);
  };
  const local = new Date(ms + (ms >= lastSunday(2) && ms < lastSunday(9) ? 2 : 1) * 3600000);
  const [, , open, close] = buildingFacts[entity];
  const day = local.getUTCDay(), hour = local.getUTCHours();
  return day === 0 || day === 6 || hour < open || hour >= close;
}

function checkBuildingRows(rows: Array<Record<string, unknown>>) {
  const seen = new Set<string>();
  const times: number[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error('Telemetry mismatch');
    const key = `${row.EntityId}:${row.Metric}`;
    if (!buildingRooms.includes(row.EntityId as string) ||
        typeof row.Metric !== 'string' || !Object.hasOwn(buildingUnits, row.Metric) || buildingUnits[row.Metric] !== row.Unit ||
        row.DeviceId !== key || seen.has(key)) throw Error('Telemetry mismatch');
    seen.add(key);
    const value = row.Value, unit = buildingUnits[row.Metric];
    if (!['ok','stale','late'].includes(row.Quality as string) ||
        (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
          (unit === 'flag' && value !== 0 && value !== 1) || (row.Metric === 'wifi' && !Number.isSafeInteger(value)))))
      throw Error('Telemetry mismatch');
    const events = row.Events, silent = row.SilentSec, at = utcMillis(row.LastSeen);
    if (!Number.isSafeInteger(events) || (events as number) < 1 || !Number.isSafeInteger(silent) || (silent as number) < 0 ||
        at === null) throw Error('Telemetry mismatch');
    const state = (silent as number) > 60 ? 'silent' : value === null || row.Quality === 'stale' ? 'unknown' : 'live';
    const [name, floor, , , open, closed] = buildingFacts[row.EntityId as string];
    if (row.State !== state || row.RoomName !== name || row.Floor !== floor || typeof row.AfterHours !== 'boolean' ||
        row.AfterHours !== afterHoursAt(row.EntityId as string, at) || row.ExpectedKW !== (row.AfterHours ? closed : open))
      throw Error('Telemetry mismatch');
    times.push(at);
  }
  if (seen.size !== 36) throw Error('Telemetry mismatch');
  // building.kql: SilentSec is the whole UTC seconds between the newest LastSeen and this row's.
  const newest = Math.max(...times);
  rows.forEach((row, i) => {
    if (row.SilentSec !== (newest - times[i]) / 1000) throw Error('Telemetry mismatch');
  });
}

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
  if (binding.domain === 'building') checkBuildingRows(frame.rows);
  return JSON.stringify({status:job.status,frame});
}, []);
