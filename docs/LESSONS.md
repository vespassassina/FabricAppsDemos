# Lessons

## 2026-12-29 | Windows WAM duplicate MSAL account entries

Long-running Azure CLI Python scripts on Windows with WAM broker enabled can
leave two MSAL account entries in cache for the same `(local_account_id, realm)`
(one canonical `{oid}.{tid}` `home_account_id` and one base64 WAM broker handle),
causing `azure.cli.core.auth.msal_credentials.UserCredential` to raise
`Found multiple accounts with the same username` (`Azure/azure-cli#20168`).
`scripts/az_auth.py` (`install_wam_account_guard`, covered by `tests/az_auth.py`
and imported by `scripts/batch_capacity.py` and `scripts/lake_demo.py`) collapses
duplicate entries in memory only when every returned entry shares the exact same
non-empty `(local_account_id, realm)` pair, preferring `{oid}.{tid}` and never
editing `~/.azure` files or guessing across distinct accounts. Also allow at
least 300 seconds when running `scripts/lake_demo.py depth-verify` across all
22 Direct Lake models.

## 2026-12-21 | Building notebook startup

For a [Fabric API run with inline installation](https://learn.microsoft.com/en-us/fabric/data-engineering/notebook-limitation#running-notebooks-via-api-or-pipeline-with-inline-pip-installs),
send `_inlineInstallationEnabled` as a top-level `parameters` entry with
type `Boolean` and value `true`, not a string. Put the parameter cell after
`%pip`, which [restarts Python automatically](https://learn.microsoft.com/en-us/fabric/data-engineering/library-management#python-inline-installation).
The generic item endpoint accepted the flag but the snapshot still showed
`MagicUsageError`. Use the [release notebook endpoint](https://learn.microsoft.com/en-us/rest/api/fabric/notebook/background-jobs/run-on-demand-notebook)
with `beta=false` and test the compiled launcher's URL and body. Verify
the first send too: the synchronous SDK needs `websocket-client`, not `websockets`.

## 2026-12-20 | Hosted connector routing

We changed Logistics to SQL before isolating the shared browser route.
Direct queries and management health do not exercise that route. Compare
the browser request with the resolved deployment API first, then verify
both a semantic query and a SQL read in the signed-in gallery.

## 2026-12-19 | Direct Lake model creation

Fabric rejected the first HR definition because JSON model import requires
`defaultPowerBIDataSourceVersion: powerBI_V3` even at compatibility 1702.
Set it explicitly. Confirm terminal failure and absence in inventory before
retrying a creation request.

## 2026-12-18 | E02 changing hierarchy paths

Suppression followed a path ID rather than a stable department. Renaming
the leaf or changing its parent exposed July ticks that revealed June's
four part-time contracts. Apply the restriction to the stable department
and resolve its path and ancestors each month. Test both changes separately.
Metadata checks must also cover actual person keys, not just the default
generator's key pattern.

## 2026-12-18 | E02 projection metadata

The projection and its test both assumed a person key began at a word
boundary. A prefix or underscore hid the key from both checks. Reject
embedded synthetic keys anywhere in labels and IDs. Test each field
with a valid hierarchy so a broken parent link cannot mask the failure.

## 2026-12-18 | E02 complementary transfer totals

Hiding the directed pairs left a four-person transfer recoverable from
department totals. With A to B = 4, A to C = 6 and C to B = 6, the zero
inbound total for A and zero outbound total for B imply that all six
arrivals at C came from A. Subtracting those six from A's ten departures
reveals four. Check every hierarchy level separating the endpoints and
adjacent opening and closing counts, even when each nonzero total passes
the threshold on its own.

## 2026-12-18 | E02 missing opening evidence

Checking only the last destination let two hires for one person inflate
the hiring total when no prior snapshot existed. Validate every movement
in reverse from the close, but leave the opening unknown. Test duplicate
hires alongside a valid hire, exit and rehire with the same final state.

## 2026-12-18 | E02 transfer dates

A transfer could match the current department immediately before an exit
but fall on the first day outside the old employment spell. The later exit
and rehire left headcount balanced, hiding the extra event. Check each
transfer against the spell's inclusive start and exclusive end, not just
the movement sequence. Pair the rejection with a valid prior-day transfer
and verify that only the new department earns rehire-day overtime.

## 2026-12-18 | E02 stable headcount

Ten people changed hours without moving, but their department also hired
five people that month. The original check looked only at the ten contracts.
Reserve a department with no movement in the change month. Replay the entire
department across both closes before claiming that FTE fell at fixed headcount.

## 2026-12-18 · F03 embedded session cleanup

The finance client assumed SDK disposal could not throw. A synthetic cleanup
exception replaced the sign-in refusal and exposed the SDK diagnostic.
Mark the client disposed before cleanup, preserve the original sign-in error
and give explicit disposal failures a safe message. Test throwing cleanup
after rejected and empty handoffs and on explicit disposal. Check that no
raw cause escapes and no subsequent read reaches the connector.
