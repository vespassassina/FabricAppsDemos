import importlib.util
import pathlib
import sys
import types
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
_SPEC = importlib.util.spec_from_file_location('az_auth_impl', ROOT / 'scripts' / 'az_auth.py')
_MOD = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MOD)
install_wam_account_guard = _MOD.install_wam_account_guard
select_single_identity_account = _MOD.select_single_identity_account


class WamAccountGuardTests(unittest.TestCase):
    def test_collapses_duplicate_wam_entries_sharing_oid_and_realm(self):
        oid = '11111111-2222-4333-8444-555555555555'
        realm = '22222222-3333-4444-8555-666666666666'
        broker_handle = {
            'home_account_id': 'wam_opaque_handle_abc123',
            'local_account_id': oid,
            'realm': realm,
            'account_source': 'broker',
        }
        canonical = {
            'home_account_id': f'{oid}.{realm}',
            'local_account_id': oid,
            'realm': realm,
            'account_source': 'broker',
        }
        self.assertIs(select_single_identity_account([broker_handle, canonical]), canonical)

    def test_refuses_ambiguous_accounts_across_different_identities_or_tenants(self):
        first = {
            'home_account_id': '111.aaa',
            'local_account_id': '111',
            'realm': 'aaa',
        }
        other_tenant = {
            'home_account_id': '111.bbb',
            'local_account_id': '111',
            'realm': 'bbb',
        }
        other_user = {
            'home_account_id': '222.aaa',
            'local_account_id': '222',
            'realm': 'aaa',
        }
        self.assertIsNone(select_single_identity_account([first, other_tenant]))
        self.assertIsNone(select_single_identity_account([first, other_user]))

    def test_refuses_entries_missing_oid_or_realm_and_empty_lists(self):
        incomplete = [
            {'home_account_id': 'a', 'local_account_id': '111', 'realm': ''},
            {'home_account_id': 'b', 'local_account_id': '111', 'realm': ''},
        ]
        self.assertIsNone(select_single_identity_account([]))
        self.assertIsNone(select_single_identity_account(incomplete))

    def test_install_wam_account_guard_patches_user_credential_safely(self):
        oid = '11111111-2222-4333-8444-555555555555'
        realm = '22222222-3333-4444-8555-666666666666'
        accounts_box = [[
            {'home_account_id': 'wam_handle', 'local_account_id': oid, 'realm': realm},
            {'home_account_id': f'{oid}.{realm}', 'local_account_id': oid, 'realm': realm},
        ]]

        class FakeMsalApp:
            def __init__(self, client_id, **kwargs):
                self.client_id = client_id
                self.kwargs = kwargs

            def get_accounts(self, username):
                return list(accounts_box[0])

        class FakeUserCredential:
            def __init__(self, client_id, username, **kwargs):
                raise RuntimeError('ambiguous_delegate_called')

        fake_msal_creds = types.ModuleType('azure.cli.core.auth.msal_credentials')
        fake_msal_creds.PublicClientApplication = FakeMsalApp
        fake_msal_creds.UserCredential = FakeUserCredential
        fake_azure = types.ModuleType('azure')
        fake_cli = types.ModuleType('azure.cli')
        fake_core = types.ModuleType('azure.cli.core')
        fake_auth = types.ModuleType('azure.cli.core.auth')
        fake_auth.msal_credentials = fake_msal_creds

        with mock.patch.dict(sys.modules, {
            'azure': fake_azure,
            'azure.cli': fake_cli,
            'azure.cli.core': fake_core,
            'azure.cli.core.auth': fake_auth,
            'azure.cli.core.auth.msal_credentials': fake_msal_creds,
        }):
            install_wam_account_guard()
            cred = FakeUserCredential('client-1', 'user@example.com', enable_broker_on_windows=True)
            self.assertEqual(cred._account['home_account_id'], f'{oid}.{realm}')
            accounts_box[0] = [
                {'home_account_id': '111.aaa', 'local_account_id': '111', 'realm': 'aaa'},
                {'home_account_id': '222.aaa', 'local_account_id': '222', 'realm': 'aaa'},
            ]
            with self.assertRaisesRegex(RuntimeError, 'ambiguous_delegate_called'):
                FakeUserCredential('client-1', 'user@example.com')


if __name__ == '__main__':
    unittest.main()
