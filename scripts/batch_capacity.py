"""Operate only the existing F64 assigned to the recorded gallery workspace."""
import json
import pathlib
import sys
import time

from azure.cli.core import get_default_cli
from azure.cli.core._profile import Profile
from azure.core import PipelineClient
from azure.core.pipeline.policies import BearerTokenCredentialPolicy
from azure.core.rest import HttpRequest

_scripts_dir = str(pathlib.Path(__file__).resolve().parent)
if _scripts_dir not in sys.path:
    sys.path.insert(0, _scripts_dir)
from az_auth import install_wam_account_guard

install_wam_account_guard()
local = pathlib.Path('.vscode')
saved = json.loads((local / 'gallery-workspace.json').read_text())
cfg = json.loads((local / 'fabric-config.json').read_text(encoding='utf-8-sig'))
credential, subscription, tenant = Profile(cli_ctx=get_default_cli()).get_login_credentials(
    subscription_id=cfg['subscription']['subscriptionId'])
if (subscription, tenant) != (cfg['subscription']['subscriptionId'], cfg['tenant']['tenantId']):
    sys.exit('Demo subscription or tenant mismatch.')
arm = 'https://management.azure.com'
fabric = 'https://api.fabric.microsoft.com'
version = '?api-version=2023-11-01'


def call(host, path, method='GET'):
    client = PipelineClient(host, policies=[BearerTokenCredentialPolicy(credential, host + '/.default')])
    response = client.send_request(HttpRequest(method, host + path, headers={'x-ms-fabric-skill': 'eventhouse-cli'}),
                                   connection_timeout=12, read_timeout=60)
    if response.status_code not in (200, 202, 204):
        sys.exit(f'Capacity request failed: HTTP {response.status_code}. Inspect status before retry.')
    return response.json() if method == 'GET' else None


ws = call(fabric, '/v1/workspaces/' + saved['id'])
cap, = [c for c in call(fabric, '/v1/capacities')['value'] if c['id'].lower() == saved['capacityId']]
if ws['displayName'] != 'FabricAppDemos' or ws['capacityId'].lower() != saved['capacityId'] or cap['sku'] != 'F64':
    sys.exit('Workspace or capacity mismatch.')
items = call(arm, f'/subscriptions/{subscription}/providers/Microsoft.Fabric/capacities' + version)
item, = [i for i in items['value'] if i['name'].lower() == cap['displayName'].lower() and i['sku']['name'] == 'F64']
action = sys.argv[1]
print('F64', item['properties']['state'], flush=True)
if action == 'status':
    sys.exit()
before, after = {'resume': ('Paused', 'Active'), 'suspend': ('Active', 'Paused')}[action]
if item['properties']['state'] != before or sys.argv[2:] != ['--yes']:
    sys.exit('Check capacity state and explicit approval first.')
call(arm, item['id'] + '/' + action + version, 'POST')
for _ in range(60):
    time.sleep(5)
    state = call(arm, item['id'] + version)['properties']['state']
    if state == after:
        print('F64', state)
        sys.exit()
sys.exit('Transition pending. Check status, do not resubmit.')
