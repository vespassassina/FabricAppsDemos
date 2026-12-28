import { browserSession } from '@microsoft/rayfin-auth';
import { initEmbeddedAuth, ensureSignedInWithFabric } from '@microsoft/rayfin-auth-provider-fabric';
import { fabricSemanticModel } from '@microsoft/rayfin-connector-fabric-semanticmodel';
import { RayfinClient, resolveRayfinConfig } from '@microsoft/rayfin-client';
import { connectorsService } from '@microsoft/rayfin-connectors';
import { readFamilyLedger, readFinanceClose } from './finance-read.mjs';
import { schemas, columns, queryFor, decodeRows } from './lake-schema.mjs';
import { DECISION_QUERY, DECISION_ROW_LIMIT, decodeDecision } from './depth-view.mjs';
import { history, periodLabels, historyQuery, decodeHistory, historyRowCount } from './history-schema.mjs';

const UUID = /^(?!0{8}-0{4}-0{4}-0{4}-0{12}$)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PORTAL = /^https:\/\/app\.fabric\.microsoft\.com\/?$/;

// Messages are fixed on purpose: SDK errors and configuration values can carry
// keys, tokens or tenant data.
const fail = (reason, stage, extra) => Object.assign(
  new Error(`Finance client unavailable: ${reason}. Check the Fabric deployment settings and reload.`),
  stage ? { stage, ...extra } : {},
);

// Server codes are shown only from this fixed list; anything else is dropped.
const SERVER_CODES = new Set(['BadRequest', 'Unauthorized', 'Forbidden', 'NotFound', 'Timeout', 'TooManyRequests',
  'InternalServerError', 'ServiceUnavailable', 'PowerBIEntityNotFound', 'DatasetExecuteQueriesError']);
const serverCodeOf = error => SERVER_CODES.has(error?.serverErrorCode) ? { serverCode: error.serverErrorCode } : {};

// Only a plain HTTP status number is safe to surface from an SDK error.
const httpStatusOf = error => {
  const status = error?.status;
  return Number.isInteger(status) && status >= 100 && status <= 599 ? { httpStatus: status } : {};
};

// Known SDK messages that are safe to show; any other message is dropped.
const KNOWN_MESSAGES = new Set(['An unexpected error occurred.']);

// One bounded diagnostic per connector query failure: fixed fields only, never raw errors, config or data.
function reportFailure(connector, stage, error) {
  const diagnostic = { connector, stage, ...httpStatusOf(error), ...serverCodeOf(error) };
  if (typeof error?.requestId === 'string' && UUID.test(error.requestId)) diagnostic.requestId = error.requestId;
  if (KNOWN_MESSAGES.has(error?.message)) diagnostic.message = error.message;
  try {
    console.error('Fabric connector failure', diagnostic);
  } catch { /* logging must never mask the failure */ }
}

// The SDK-resolved backend base is used only when it is this gallery's origin or the regional Fabric
// backend of this workspace and app (and tenant, when configured). Anything else is refused.
function checkBase(baseUrl, { workspaceId, itemId, tenantId }) {
  const refused = () => fail('the backend address does not match this deployment', 'config', { code: 'base' });
  if (typeof baseUrl !== 'string' || baseUrl.length > 512) throw refused();
  let url;
  try {
    url = new URL(baseUrl, window.location.origin);
  } catch {
    throw refused();
  }
  if (url.origin === window.location.origin) return baseUrl;
  const tenant = tenantId ? tenantId.toLowerCase() : '[0-9a-f-]{36}';
  const path = new RegExp(`^/v1/tenants/${tenant}/workspaces/${workspaceId.toLowerCase()}/appbackends/${itemId.toLowerCase()}/baasservice/$`);
  const ok = url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.search && !url.hash
    && /^[a-z0-9-]+\.pbidedicated\.windows\.net$/.test(url.hostname)
    && path.test(url.pathname.toLowerCase())
    && (tenantId || UUID.test(url.pathname.split('/')[3]));
  if (!ok) throw refused();
  return baseUrl;
}

function readConfig(config) {
  const runtime = config?.runtimeConfig;
  const { workspaceId, itemId, portalUrl, tenantId } = runtime ?? {};
  const key = config?.publishableKey;
  if (typeof key !== 'string' || !key.trim()) throw fail('the publishable key is missing', 'config', { code: 'key' });
  if (typeof workspaceId !== 'string' || !UUID.test(workspaceId)) throw fail('the workspace ID is invalid', 'config', { code: 'ids' });
  if (typeof itemId !== 'string' || !UUID.test(itemId)) throw fail('the item ID is invalid', 'config', { code: 'ids' });
  if (typeof portalUrl !== 'string' || !PORTAL.test(portalUrl)) throw fail('the Fabric portal URL is invalid', 'config', { code: 'portal' });
  if (tenantId != null && (typeof tenantId !== 'string' || !UUID.test(tenantId))) throw fail('the tenant ID is invalid', 'config', { code: 'ids' });
  return { key, workspaceId, itemId, portalUrl, tenantId: tenantId ?? undefined };
}

// Same-origin client signed in through the Fabric embedded handoff. It is
// returned only once the session is authenticated.
export async function createFinanceClient() {
  return createClient('finance');
}

// Demo 05 live SQL repair: the opt-in logisticsSql option reads the Lakehouse SQL endpoint instead of the model.
const SQL = 'logisticssql';
const SQL_ENTITIES = {
  journeys: ['ordinal', 'shipment', 'origin', 'destination', 'promisehours', 'estimatehours', 'slackhours', 'revisionhours'],
  history: ['ordinal', 'periodkey', 'categorykey', 'value', 'target'],
  dimperiod: ['periodkey', 'period'],
  dimcategory: ['categorykey', 'category'],
};

// Bounded read of one entity: explicit select, ordered, capped at the expected count plus one so surplus rows are refused.
// The SDK returns an array of row objects.
async function selectRows(connector, entity, orderColumn, limit) {
  const result = await connector[entity].select(SQL_ENTITIES[entity]).orderBy({ [orderColumn]: 'asc' }).first(limit).execute();
  if (!Array.isArray(result)) throw Error('SQL read');
  return result;
}

// Shapes SQL rows like the model result so the existing decoders stay the single validation point.
async function readJourneysSql(connector, id) {
  if (id !== '05') throw Error('Unknown model');
  const [name,, count] = schemas[id];
  const fields = ['Ordinal', ...columns(id).map(c => c.name)];
  const rows = await selectRows(connector, 'journeys', 'ordinal', count + 1);
  return {
    columns: fields.map(f => ({ name: `${name}[${f}]` })),
    rows: rows.map(row => fields.map(f => row?.[f.toLowerCase()])),
  };
}

async function readHistorySql(connector, id) {
  if (id !== '05') throw Error('Unknown history model');
  const [periods, categories] = [periodLabels(id).length, history[id][5].length];
  const [facts, periodRows, categoryRows] = await Promise.all([
    selectRows(connector, 'history', 'ordinal', historyRowCount(id) + 1),
    selectRows(connector, 'dimperiod', 'periodkey', periods + 1),
    selectRows(connector, 'dimcategory', 'categorykey', categories + 1),
  ]);
  const labels = (rows, key, label, max) => {
    if (rows.length > max) throw Error('Oversized dimension');
    const map = new Map(rows.map(row => [row?.[key], row?.[label]]));
    if (map.size !== rows.length) throw Error('Duplicate dimension key');
    return map;
  };
  const periodOf = labels(periodRows, 'periodkey', 'period', periods);
  const categoryOf = labels(categoryRows, 'categorykey', 'category', categories);
  return {
    columns: ['Ordinal', 'Period', 'Category', 'Value', 'Target'].map(name => ({ name })),
    rows: facts.map(row => {
      if (!periodOf.has(row?.periodkey) || !categoryOf.has(row.categorykey)) throw Error('Unmatched dimension key');
      return [row.ordinal, periodOf.get(row.periodkey), categoryOf.get(row.categorykey), row.value, row.target];
    }),
  };
}

export async function readLake(id, { diagnose = false, logisticsSql = false } = {}) {
  if (!Object.hasOwn(schemas,id)) throw Error('Unknown model');
  const client = await createClient(logisticsSql ? SQL : `demo${id}`);
  let rows;
  try {
    rows = await client.readRows(id);
  } catch (error) {
    // One bounded comparison, Demo05 and HTTP 500 only; the caller limits it to once per page.
    if (diagnose && !logisticsSql && id === '05' && error?.stage === 'query' && error.httpStatus === 500) {
      try {
        const diagnosed = await client.diagnose(id, error);
        client.dispose();
        return diagnosed;
      } catch (diagnostic) {
        try { client.dispose(); } catch { /* ignored */ }
        throw diagnostic;
      }
    }
    // The read failure is the actionable error; a cleanup failure must not mask it.
    try { client.dispose(); } catch { /* ignored */ }
    throw error;
  }
  client.dispose();
  return rows;
}

export async function readHistory(id, { logisticsSql = false } = {}) {
  if (!Object.hasOwn(schemas,id) || id === '02') throw Error('Unknown history model');
  const client = await createClient(logisticsSql ? SQL : `demo${id}`);
  try {
    return await client.readRows(id, true);
  } finally {
    client.dispose();
  }
}

// D43 expanded snapshot: the Decision table of one experience's own semantic connector (finance for 01).
// 05 uses its model connector here, not the SQL one. Failures are never replaced by other data.
export async function readDecision(id) {
  if (typeof id !== 'string' || !/^(0[1-9]|1[0-9]|2[0-2])$/.test(id)) throw Error('Unknown model');
  const client = await createClient(id === '01' ? 'finance' : `demo${id}`);
  try {
    return await client.readDecision();
  } finally {
    client.dispose();
  }
}

// Only a window that is its own top may use a standalone session. Anything else, or a window that
// cannot say, needs the host handoff.
const isTopLevel = () => window.self === window && window.top === window;

// D45: the user-gesture sign-in for a protected app opened directly. Call it from a click handler.
// The session is kept by the SDK, so the next read restores it silently. Embedded windows never get this.
export async function signInToFabric() {
  if (!isTopLevel()) throw fail('sign-in is only offered when the app is opened directly', 'auth');
  // No connector is needed for auth, so a non-finance app is never assumed to have the finance model.
  const client = await createClient(undefined, { services: {}, invoke() {} }, true);
  client.dispose();
}

export async function createClient(connector, extension, interactive = false) {
  let config;
  try {
    config = await resolveRayfinConfig({});
  } catch {
    throw fail('the deployment configuration could not be loaded', 'config', { code: 'load' });
  }
  const { key, workspaceId, itemId, portalUrl, tenantId } = readConfig(config);
  const baseUrl = checkBase(config.baseUrl, { workspaceId, itemId, tenantId });
  let client;
  try {
    client = RayfinClient.create({
      baseUrl,
      publishableKey: key,
      runtimeConfig: config.runtimeConfig,
      auth: browserSession(),
      services: extension?.services ?? {
        // Demo 05 SQL entities need no runtime hook. Explicit column lists stand in for the decorated
        // classes so the browser bundle carries no decorators.
        connectors: connector === SQL
          ? connectorsService({ configs: { [SQL]: { connector: 'fabric-sqlanalytics', operations: ['read'], entities: SQL_ENTITIES } } })
          : connectorsService({
            configs: { [connector]: { connector: 'fabric-semanticmodel' } },
            runtime: { [connector]: fabricSemanticModel() },
          }),
      },
    });
  } catch {
    throw fail('the SDK client could not be created', 'client');
  }
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    try {
      client.dispose();
    } catch {
      throw fail('the SDK client could not be disposed', 'dispose');
    }
  };
  // Cleanup after a refused sign-in must not mask the sign-in failure.
  const disposeQuietly = () => {
    try {
      dispose();
    } catch {
      // The sign-in failure is the actionable error.
    }
  };
  // Returns the viewer ID of a fully signed-in session, else undefined.
  const viewerOf = session => {
    const id = session?.user?.id;
    return session?.isAuthenticated === true && session.isAnonymous === false &&     typeof id === 'string' && id.trim() && id.trim().toLowerCase() !== 'unknown'
      ? id
      : undefined;
  };
  let viewer;
  const signedIn = () => {
    try {
      return !disposed && viewer !== undefined && viewerOf(client.auth.getSession()) === viewer;
    } catch {
      return false;
    }
  };
  const topLevel = isTopLevel();
  const authOptions = { workspaceId, projectId: itemId, fabricPortalUrl: portalUrl, tenantId, returnOrigin: window.location.origin };
  let session;
  let offerClick = false;
  try {
    // The SDK handoff returns null in a top-level window by design. Only there may a restored session
    // stand in; a failed or null embedded handoff never falls back.
    session = interactive && topLevel
      ? await ensureSignedInWithFabric(client.auth, authOptions)
      : await initEmbeddedAuth(client.auth, authOptions);
    offerClick = topLevel && !interactive && session === null;
    if (offerClick) session = client.auth.getSession();
  } catch {
    disposeQuietly();
    throw fail('sign-in through Fabric failed', 'auth');
  }
  viewer = viewerOf(session);
  if (!signedIn()) {
    disposeQuietly();
    // A top-level visit without a restored viewer is the one case a click can fix.
    throw fail('sign-in through Fabric did not complete', 'auth', offerClick ? { code: 'signin' } : undefined);
  }
  // D46: a lost session is a sign-in error only where a click can fix it (direct visit); embedded needs a new handoff.
  // A different viewer is refused without naming either account.
  const sessionError = () => {
    let current;
    try {
      current = viewerOf(client.auth.getSession());
    } catch { /* treated as a lost session */ }
    return current !== undefined && current !== viewer
      ? fail('the signed-in viewer changed; the original account is required', 'auth', { code: 'viewer' })
      : fail('the session ended', 'auth', topLevel ? { code: 'signin' } : undefined);
  };
  if (extension) return {
    viewerId: viewer,
    dispose,
    async invoke(...args) {
      if (!signedIn()) throw sessionError();
      let response;
      try {
        response = await extension.invoke(client, ...args);
      } catch (error) {
        if (!signedIn()) throw sessionError();
        throw error;
      }
      if (!signedIn()) throw sessionError();
      return response;
    },
  };
  if (connector === SQL) return {
    async readRows(id, history = false) {
      if (!signedIn()) throw fail('the session is not signed in', 'auth');
      let raw;
      try {
        raw = history ? await readHistorySql(client.connectors[SQL], id) : await readJourneysSql(client.connectors[SQL], id);
      } catch (error) {
        reportFailure(SQL, 'query', error);
        throw fail('the SQL query failed', 'query', httpStatusOf(error));
      }
      if (!signedIn()) throw fail('the session ended during the read', 'auth');
      try {
        return history ? decodeHistory(id, raw) : decodeRows(id, raw);
      } catch {
        throw fail('the SQL result could not be decoded', 'decode');
      }
    },
    dispose,
  };
  const readDecisionRows = async () => {
    if (!signedIn()) throw fail('the session is not signed in', 'auth');
    let response;
    try {
      response = await client.connectors[connector].executeQuery({ query: DECISION_QUERY, resultSetRowCountLimit: DECISION_ROW_LIMIT });
    } catch (error) {
      reportFailure(connector, 'query', error);
      throw fail('the expanded snapshot query failed', 'query', httpStatusOf(error));
    }
    if (!signedIn()) throw fail('the session ended during the read', 'auth');
    if (response?.status !== 'success') throw fail('the expanded snapshot query was not successful', 'query');
    try {
      return decodeDecision(response.table);
    } catch {
      throw fail('the expanded snapshot could not be decoded', 'decode');
    }
  };
  if (connector !== 'finance') return {
    readDecision: readDecisionRows,
    // Demo05 diagnostic after HTTP 500: a bare probe, then the same query without the optional row limit.
    async diagnose(id, original) {
      if (!signedIn()) throw original;
      const failure = (diagnostic, stage, error) => fail('the Demo05 diagnostic found a fault', stage,
        { httpStatus: original.httpStatus, diagnostic, ...serverCodeOf(error) });
      try {
        const probe = await client.connectors[connector].executeQuery({ query: 'EVALUATE ROW("Probe",1)' });
        if (probe?.status !== 'success') throw Error('probe');
      } catch (error) {
        throw failure('probe-failed', 'query', error);
      }
      let response;
      try {
        response = await client.connectors[connector].executeQuery({ query: queryFor(id) });
        if (response?.status !== 'success') throw Error('query');
      } catch (error) {
        throw failure('unlimited-failed', 'query', error);
      }
      if (!signedIn()) throw fail('the session ended during the read', 'auth');
      let rows;
      try {
        rows = decodeRows(id, response.table);
      } catch {
        throw failure('unlimited-decode', 'decode');
      }
      return Object.assign(rows, {
        notice: 'Fabric rejected the query with the row limit (HTTP 500). The identical query without the row limit succeeded, so these are real rows from the same model.',
      });
    },
    async readRows(id, history = false) {
      if (!signedIn()) throw fail('the session is not signed in', 'auth');
      let response;
      try {
        response = await client.connectors[connector].executeQuery({
          query: history ? historyQuery(id) : queryFor(id),
          resultSetRowCountLimit: (history ? historyRowCount(id) : schemas[id][2]) + 1,
        });
      } catch (error) {
        reportFailure(connector, 'query', error);
        throw fail('the model query failed', 'query', httpStatusOf(error));
      }
      if (!signedIn()) throw fail('the session ended during the read', 'auth');
      if (response?.status !== 'success') throw fail('the model query was not successful', 'query');
      try {
        return history ? decodeHistory(id,response.table) : decodeRows(id,response.table);
      } catch {
        throw fail('the model result could not be decoded', 'decode');
      }
    },
    dispose,
  };
  // Logs each failed query before finance-read replaces the error with a fixed message.
  const financeConnector = {
    executeQuery: async input => {
      try {
        return await client.connectors.finance.executeQuery(input);
      } catch (error) {
        reportFailure('finance', 'query', error);
        throw error;
      }
    },
  };
  return {
    readDecision: readDecisionRows,
    // detail = { runId, step } reads that family's ledger cells instead of the close.
    readClose: async (month, detail) => {
      if (!signedIn()) throw fail('the session is not signed in');
      const result = detail === undefined
        ? await readFinanceClose(financeConnector, month)
        : await readFamilyLedger(financeConnector, month, detail.runId, detail.step);
      if (!signedIn()) throw fail('the session ended during the read');
      return result;
    },
    dispose,
  };
}
