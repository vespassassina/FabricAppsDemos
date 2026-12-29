"""Deduplicate identical Windows WAM broker account entries for Azure CLI Python (Azure/azure-cli#20168)."""


def select_single_identity_account(accounts):
    """Return one MSAL account when all entries share the exact same non-empty (local_account_id, realm), else None."""
    if not accounts:
        return None
    if len(accounts) == 1:
        return accounts[0]
    identities = set()
    for acc in accounts:
        if not isinstance(acc, dict):
            return None
        oid = acc.get('local_account_id')
        realm = acc.get('realm')
        if not isinstance(oid, str) or not oid.strip() or not isinstance(realm, str) or not realm.strip():
            return None
        identities.add((oid, realm))
    if len(identities) != 1:
        return None
    oid, realm = next(iter(identities))
    canonical_id = f'{oid}.{realm}'
    for acc in accounts:
        if acc.get('home_account_id') == canonical_id:
            return acc
    return accounts[0]


def install_wam_account_guard():
    """Patch azure.cli.core UserCredential in memory to collapse duplicate WAM entries for one identity."""
    import azure.cli.core.auth.msal_credentials as msal_creds

    if getattr(msal_creds.UserCredential, '_wam_guard_installed', False):
        return
    orig_init = msal_creds.UserCredential.__init__

    def guarded_init(self, client_id, username, **kwargs):
        if username:
            msal_app = msal_creds.PublicClientApplication(client_id, **kwargs)
            chosen = select_single_identity_account(msal_app.get_accounts(username))
            if chosen is not None:
                self._msal_app = msal_app
                self._account = chosen
                return
        return orig_init(self, client_id, username, **kwargs)

    msal_creds.UserCredential.__init__ = guarded_init
    msal_creds.UserCredential._wam_guard_installed = True
