import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { stageDemo } from '../scripts/standalone.mjs';
import { catalogue } from '../src/catalogue.mjs';
import {
  buildOntologyMcpJsonConfig,
  buildStudioConnectorConfig,
  describeConnections,
} from '../src/shell.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const WORKSPACE = '00000000-0000-4000-8000-0000000000a1';

const ACTIVE_V2_ONTOLOGIES = Object.freeze({
  '03': '00000009-0000-4000-8000-000000000003',
  '05': '00000009-0000-4000-8000-000000000005',
  '07': '00000009-0000-4000-8000-000000000007',
  '08': '00000009-0000-4000-8000-000000000008',
  '09': '00000009-0000-4000-8000-000000000009',
  '11': '00000009-0000-4000-8000-000000000011',
  '13': '00000009-0000-4000-8000-000000000013',
  '16': '00000009-0000-4000-8000-000000000016',
  '17': '00000009-0000-4000-8000-000000000017',
  '18': '00000009-0000-4000-8000-000000000018',
  '19': '00000009-0000-4000-8000-000000000019',
  '20': '00000009-0000-4000-8000-000000000020',
  '21': '00000009-0000-4000-8000-000000000021',
  '22': '00000009-0000-4000-8000-000000000022',
});

function discardRoot(root) {
  const toRepo = relative(root, repo);
  const containsRepo = toRepo === '' || (!toRepo.startsWith('..') && !isAbsolute(toRepo));
  if (!isAbsolute(root) || containsRepo || !existsSync(join(root, 'site'))) {
    throw new Error(`Refusing to discard non-package path: ${root}`);
  }
  rmSync(root, { recursive: true, force: true });
}

test('D57: all 14 ontology experiences describe active V2 Ontology MCP and Studio connectors without secrets', () => {
  const ontologyEntries = catalogue.filter(entry => entry.ontology);
  assert.deepEqual(ontologyEntries.map(entry => entry.id), Object.keys(ACTIVE_V2_ONTOLOGIES).sort());

  for (const entry of ontologyEntries) {
    const ontology = ACTIVE_V2_ONTOLOGIES[entry.id];
    const agent = `00000002-0000-4000-8000-0000000000${entry.id}`;
    const model = `00000001-0000-4000-8000-0000000000${entry.id}`;
    const mcp = `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/${agent}/agent`;
    const ontologyMcp = `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${WORKSPACE}/items/${ontology}/ontologyEndpoint`;
    const binding = {
      model,
      agent,
      mcp,
      ontology,
      ontologyMcp,
      ontologyStatus: 'active',
    };

    const desc = describeConnections(entry, WORKSPACE, binding, { lakeOn: true, financeOn: true });
    assert.match(desc.ontologyMcp, new RegExp(`^F${entry.id}_Relationships · ${ontology} · V2 Ontology MCP active · `));
    assert.doesNotMatch(desc.ontologyMcp, /pending in Fabric V2 portal|not yet bound/i);
    assert.ok(desc.ontologyMcp.endsWith(ontologyMcp));
    assert.match(desc.studio, /Streamable HTTP MCP · Microsoft Entra delegated auth/);

    const ontCfg = JSON.parse(buildOntologyMcpJsonConfig(entry, ontologyMcp));
    assert.deepEqual(ontCfg, {
      servers: {
        [`fabric-${entry.id}-ontology`]: {
          type: 'http',
          url: ontologyMcp,
        },
      },
    });

    const studioCfg = JSON.parse(buildStudioConnectorConfig(entry, WORKSPACE, binding));
    assert.equal(studioCfg.name, `${entry.id} Analyst`);
    assert.equal(studioCfg.authentication, 'microsoft-entra-delegated');
    assert.equal(studioCfg.transport, 'streamable-http');
    assert.equal(studioCfg.mcpUrl, mcp);
    assert.ok(!('token' in studioCfg) && !('secret' in studioCfg));
  }
});

test('D57: stageDemo persists active ontologyStatus and canonical ontologyEndpoint across ontology routes', async () => {
  for (const code of ['03', '05', '13', '16', '17', '18']) {
    const ontology = ACTIVE_V2_ONTOLOGIES[code];
    const agent = `00000002-0000-4000-8000-0000000000${code}`;
    const model = `00000001-0000-4000-8000-0000000000${code}`;
    const input = {
      code,
      galleryUrl: 'https://fake-gallery-00.webapp.fabricapps.net/',
      workspace: WORKSPACE,
      binding: {
        model,
        agent,
        mcp: `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/${agent}/agent`,
        prompt: `Grounded prompt for ${code}`,
        telemetry: false,
        ontology,
        ontologyStatus: 'active',
      },
    };
    if (code === '05') input.sql = '00000003-0000-4000-8000-000000000005';

    const root = await stageDemo(input);
    try {
      const stagedPath = join(root, 'site', 'bindings.mjs');
      const raw = readFileSync(stagedPath, 'utf8');
      assert.doesNotMatch(raw, /Bearer|eyJ0eXAi/i);
      const mod = await import(`${pathToFileURL(stagedPath).href}?t=${Date.now()}-${code}`);
      assert.equal(mod.bindings[code].ontology, ontology);
      assert.equal(mod.bindings[code].ontologyStatus, 'active');
      assert.equal(
        mod.bindings[code].ontologyMcp,
        `https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/${WORKSPACE}/items/${ontology}/ontologyEndpoint`,
      );
    } finally {
      discardRoot(root);
    }
  }
});

test('D57: all 8 non-ontology experiences expose delegated Studio connectors and keep Ontology MCP Not applicable', () => {
  const nonOntologyEntries = catalogue.filter(entry => !entry.ontology);
  assert.deepEqual(
    nonOntologyEntries.map(entry => entry.id),
    ['01', '02', '04', '06', '10', '12', '14', '15'],
  );

  for (const entry of nonOntologyEntries) {
    const agent = `00000002-0000-4000-8000-0000000000${entry.id}`;
    const model = `00000001-0000-4000-8000-0000000000${entry.id}`;
    const mcp = `https://api.fabric.microsoft.com/v1/mcp/workspaces/${WORKSPACE}/dataagents/${agent}/agent`;
    const binding = { model, agent, mcp };
    const desc = describeConnections(entry, WORKSPACE, binding, { lakeOn: true, financeOn: true });
    assert.match(desc.ontologyMcp, /^Not applicable/i);
    assert.match(desc.studio, /Streamable HTTP MCP · Microsoft Entra delegated auth/);
    const studioCfg = JSON.parse(buildStudioConnectorConfig(entry, WORKSPACE, binding));
    assert.equal(studioCfg.name, `${entry.id} Analyst`);
    assert.equal(studioCfg.authentication, 'microsoft-entra-delegated');
    assert.equal(studioCfg.mcpUrl, mcp);
  }
});
