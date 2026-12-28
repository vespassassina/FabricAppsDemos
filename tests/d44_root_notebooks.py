"""Offline tests for D44: the shared Gallery notebooks live at the workspace root.

No network and no Fabric. lake_demo.provision is extracted from the script source and run against a fake
service; depth_seed.main and history_rollout.py run with a fake provision that records the parent folder.

Run from the repository root:
    python -B -m unittest discover -s tests -p d44_root_notebooks.py -v
"""
import ast
import contextlib
import io
import importlib.util
import json
import pathlib
import sys
import tempfile
import unittest
import uuid
from types import SimpleNamespace

ROOT = pathlib.Path(__file__).resolve().parents[1]
WID = '00000000-0000-4000-8000-0000000000a1'
NB_ID = str(uuid.uuid5(uuid.NAMESPACE_DNS, 'nb'))
FOLDERS = [dict(id='f-03', displayName='03 Demo')]  # no Gallery folder


class Stop(Exception):
    pass


def named(items, name):
    return [i for i in items if i['displayName'] == name]


def part(path, value):
    return dict(path=path, value=value)


def real_provision(inventory, journal, posts, created=None):
    """Compile only the provision function of scripts/lake_demo.py with fake service globals."""
    tree = ast.parse((ROOT / 'scripts' / 'lake_demo.py').read_text(encoding='utf-8'))
    fn, = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'provision']
    g = dict(named=named, inventory=inventory, journal=journal, uuid=uuid, base='workspaces/' + WID,
             read=lambda path: dict(value=[dict(id=NB_ID, displayName='N', type='Notebook',
                                                **({'folderId': posts[-1][1]['folderId']} if 'folderId' in posts[-1][1] else {}))]),
             post=lambda path, body: posts.append((path, body)) or dict(id=NB_ID))
    exec(compile(ast.Module([fn], []), 'provision', 'exec'), g)
    return g['provision']


class Provision(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.journal = pathlib.Path(tmp.name)
        self.posts = []

    def run_provision(self, inventory, parent, create=False):
        fn = real_provision(inventory, self.journal, self.posts)
        with contextlib.redirect_stdout(io.StringIO()):
            return fn('N', 'Notebook', parent, create, type='Notebook', definition={})

    def test_create_at_root_sends_no_folder_id(self):
        self.run_provision([], None, create=True)
        (path, body), = self.posts
        self.assertNotIn('folderId', body)
        self.assertEqual(body['displayName'], 'N')

    def test_create_in_a_folder_still_sends_it(self):
        self.run_provision([], 'f-03', create=True)
        self.assertEqual(self.posts[0][1]['folderId'], 'f-03')

    def test_existing_root_notebook_with_matching_marker_is_verified(self):
        (self.journal / 'N.id').write_text(NB_ID)
        self.assertEqual(self.run_provision([dict(id=NB_ID, displayName='N', type='Notebook')], None), NB_ID)

    def test_notebook_still_in_a_folder_is_rejected_at_root(self):
        (self.journal / 'N.id').write_text(NB_ID)
        with self.assertRaisesRegex(ValueError, 'Unconfirmed item'):
            self.run_provision([dict(id=NB_ID, displayName='N', type='Notebook', folderId='gallery')], None)

    def test_root_notebook_is_rejected_when_a_folder_is_expected(self):
        (self.journal / 'N.id').write_text(NB_ID)
        with self.assertRaisesRegex(ValueError, 'Unconfirmed item'):
            self.run_provision([dict(id=NB_ID, displayName='N', type='Notebook')], 'f-03')

    def test_wrong_item_id_is_rejected_at_root(self):
        (self.journal / 'N.id').write_text(str(uuid.uuid4()))
        with self.assertRaisesRegex(ValueError, 'Unconfirmed item'):
            self.run_provision([dict(id=NB_ID, displayName='N', type='Notebook')], None)


class SharedNotebooks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.journal = pathlib.Path(tmp.name)
        self.calls = []
        self.lakes = {f'{i:02}': str(uuid.uuid5(uuid.NAMESPACE_DNS, f'lake{i}')) for i in range(1, 16)}

    def provision(self, name, kind, parent, create, **payload):
        self.calls.append((name, kind, parent, create))
        raise Stop

    def env(self, action, **extra):
        env = dict(action=action, root=ROOT, journal=self.journal, base='workspaces/' + WID,
                   read=lambda p: dict(value=[]), post=lambda p, b: {}, request=lambda p, b=None: None,
                   named=named, part=part, wid=WID, lakes=self.lakes, folders=FOLDERS, inventory=[],
                   provision=self.provision)
        env.update(extra)
        return env

    def test_depth_seed_places_notebook_at_root(self):
        spec = importlib.util.spec_from_file_location('depth_seed_d44', ROOT / 'scripts' / 'depth_seed.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with self.assertRaises(Stop), contextlib.redirect_stdout(io.StringIO()):
            module.main(self.env('depth-status', depth_codes=['03']))
        self.assertEqual(self.calls, [('Gallery_Depth_V1_03', 'Notebook', None, False)])

    def history(self, action):
        # node is not run: canned empty generator output. Only the notebook placement is under test.
        fake_subprocess = SimpleNamespace(check_output=lambda *a, **k: b'{}')
        g = dict(self.env(action), json=json, subprocess=fake_subprocess, sys=SimpleNamespace(
            argv=['lake_demo.py', action], exit=sys.exit), time=SimpleNamespace(sleep=lambda s: None), uuid=uuid,
            ids=[f'{i:02}' for i in range(2, 16)])
        code = compile((ROOT / 'scripts' / 'history_rollout.py').read_text(encoding='utf-8'), 'history_rollout', 'exec')
        with self.assertRaises(Stop), contextlib.redirect_stdout(io.StringIO()):
            exec(code, g)

    def test_history_seed_places_notebook_at_root(self):
        self.history('history-seed')
        self.assertEqual(self.calls, [('Gallery_History_V1', 'Notebook', None, True)])

    def test_history_correct_places_notebook_at_root(self):
        self.history('history-correct')
        self.assertEqual(self.calls, [('Gallery_History_V2_07', 'Notebook', None, True)])


if __name__ == '__main__':
    unittest.main()
