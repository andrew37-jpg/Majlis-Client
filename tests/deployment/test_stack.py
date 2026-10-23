"""Exercise Docker's real stack merge without a running Swarm."""
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import unittest

spec = importlib.util.spec_from_file_location('client_stack',
    Path(__file__).resolve().parents[2] / 'deploy/deploy.py')
deployment = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deployment)


@unittest.skipUnless(shutil.which('docker'), 'Docker CLI is required')
class StackTests(unittest.TestCase):
    def test_repeated_client_updates_replace_the_entire_owned_service(self):
        previous = {'version': '3.8', 'services': {
            'client': {'image': 'old', 'command': ['old-entrypoint'],
                        'healthcheck': {'test': ['CMD', 'node', 'old-healthcheck']},
                        'environment': {'OLD': 'removed'}, 'networks': ['proxy']},
            'manager': {'image': 'manager:kept', 'environment': {'CUSTOM': 'kept'}, 'networks': {'proxy': None}},
            'api': {'image': 'api:kept', 'healthcheck': {'test': ['CMD', 'curl', 'http://localhost/health']}}},
            'networks': {'proxy': {'external': True, 'name': 'majlis-proxy-swarm'}}}
        variables = {'CLIENT_IMAGE': 'client:test-only'}
        content = json.dumps(previous)
        expected = json.loads(deployment.OVERRIDE.read_text())['services']['client']
        for attempt in range(3):
            content = deployment.merged_stack(content, variables)
            merged = json.loads(content)
            self.assertEqual(expected, merged['services']['client'])
            self.assertEqual(previous['services']['manager'], merged['services']['manager'])
            self.assertEqual(previous['services']['api']['healthcheck'], merged['services']['api']['healthcheck'])

    def test_client_merge_keeps_api_volumes_env_and_escaped_healthcheck(self):
        previous = {
            'version': '3.8',
            'services': {
                'api': {'image': '${API_IMAGE}', 'environment': {'PASSWORD': '${POSTGRES_PASSWORD}'},
                        'networks': ['proxy'], 'volumes': ['data:/data']},
                'db': {'image': 'postgres:18-alpine',
                       'healthcheck': {'test': ['CMD-SHELL', 'pg_isready -U "$${POSTGRES_USER}"']}}
            },
            'networks': {'proxy': {'external': True, 'name': 'majlis-proxy-swarm'}},
            'volumes': {'data': {'external': True, 'name': 'existing-data'}}
        }
        variables = {'API_IMAGE': 'api:kept', 'POSTGRES_PASSWORD': 'test-only',
                     'POSTGRES_USER': 'test-user', 'CLIENT_IMAGE': 'client:test-only'}
        merged = deployment.merged_stack(json.dumps(previous), variables)
        result = subprocess.run(['docker', 'compose', '-f', '-', 'config', '--no-interpolate', '--format', 'json'],
                                input=merged, capture_output=True, text=True, check=True)
        parsed = json.loads(result.stdout)
        self.assertEqual('${API_IMAGE}', parsed['services']['api']['image'])
        self.assertEqual('${POSTGRES_PASSWORD}', parsed['services']['api']['environment']['PASSWORD'])
        self.assertEqual('existing-data', parsed['volumes']['data']['name'])
        self.assertIn('$${POSTGRES_USER}', parsed['services']['db']['healthcheck']['test'][1])
        self.assertEqual('${CLIENT_IMAGE}', parsed['services']['client']['image'])
        self.assertNotIn('ports', parsed['services']['client'])
        self.assertEqual(['majlis-client'], parsed['services']['client']['networks']['proxy']['aliases'])


if __name__ == '__main__':
    unittest.main()
