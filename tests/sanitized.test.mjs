import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  scanContent,
  scanRepository,
  templateLogicalId,
} from '../scripts/check-sanitized.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

test('public-candidate repository has zero private GUIDs, hosts, capacities, tenant UPNs or secrets', () => {
  const result = scanRepository(repoRoot);
  assert.ok(result.checkedFiles >= 450, `Expected full public-candidate tree, scanned ${result.checkedFiles}`);
  assert.deepEqual(result.findings, []);
});

test('scanContent rejects leaked workspace GUIDs, live webapps, capacities, tenant UPNs, tokens and forbidden paths', () => {
  const leakedGuid = ['2fbea716', '7571', '4ec9', '88a9', '9d28548a74cd'].join('-');
  const leakedHost = `${['rival', 'falls', '32f4d8b9da', 'swedencentral'].join('-')}.webapp.fabricapps.net`;
  const leakedCap = ['swe', 'f64'].join('');
  const leakedUpn = `admin@${['mngenv' + 'mcap497743', 'onmicro' + 'soft', 'com'].join('.')}`;
  const leakedJwt = ['eyJhbGciOiJSUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'c2lnbmF0dXJlMTIzNDU2'].join('.');

  assert.equal(scanContent('docs/VERIFICATION.md', `Workspace ${leakedGuid}`)[0]?.rule, 'non-synthetic-uuid');
  assert.equal(scanContent('tests/example.test.mjs', `const W = '${leakedGuid}';`)[0]?.rule, 'non-synthetic-uuid');
  assert.equal(scanContent('docs/PLAN.md', `Open https://${leakedHost}/`)[0]?.rule, 'live-webapp-host');
  assert.equal(scanContent('tests/example.test.mjs', `https://${leakedHost}/`)[0]?.rule, 'live-webapp-host');
  assert.equal(scanContent('docs/ROADMAP.md', `Resume ${leakedCap} capacity`)[0]?.rule, 'capacity-identifier');

  const upnRules = scanContent('docs/VERIFICATION.md', `Signed in as ${leakedUpn}`).map(f => f.rule);
  assert.ok(upnRules.includes('non-synthetic-email'));
  assert.ok(upnRules.includes('tenant-domain'));

  assert.equal(scanContent('src/client.mjs', `Bearer ${leakedJwt}`)[0]?.rule, 'jwt-token');
  assert.equal(scanContent('site/bindings.mjs', 'export const bindings = {};')[0]?.rule, 'forbidden-path');
  assert.equal(
    scanContent('reports/16/16 Grid & BESS Dispatch.Report/.platform', `"logicalId": "${leakedGuid}"`)[0]?.rule,
    'non-synthetic-uuid',
  );
});

test('scanContent allows deterministic PBIR template logicalIds and synthetic test fixtures only in their scopes', () => {
  const logical16 = templateLogicalId('16');
  assert.deepEqual(
    scanContent('reports/16/16 Grid & BESS Dispatch.Report/.platform', `{"logicalId":"${logical16}"}`),
    [],
  );
  // That same template UUID is rejected outside its matching .platform file.
  assert.equal(
    scanContent('reports/17/17 Pharma Cold-Chain Release.Report/.platform', `{"logicalId":"${logical16}"}`)[0]?.rule,
    'non-synthetic-uuid',
  );
  assert.equal(
    scanContent('src/catalogue.mjs', `const id = '${logical16}';`)[0]?.rule,
    'non-synthetic-uuid',
  );

  // Synthetic fixtures pass in tests/ and fail in src/.
  const synthSample = [
    "const W = '00000000-0000-4000-8000-0000000000a1';",
    "const U = 'https://fake-demo-05.webapp.fabricapps.net/';",
    "const E = 'person@example.com';",
  ].join('\n');
  assert.deepEqual(scanContent('tests/fixture.test.mjs', synthSample), []);
  assert.equal(scanContent('src/app.mjs', synthSample).length, 2);
});
