"""Guards for updating client without replacing the API or UI settings."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location('client_deployment',
    Path(__file__).resolve().parents[2] / 'deploy/deploy.py')
deployment = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deployment)
IMAGE = 'registry.example/client@sha256:' + 'a' * 64


class DeploymentTests(unittest.TestCase):
    def test_nginx_accepts_client_routes(self):
        with patch.object(deployment, 'run', return_value=json.dumps([
                {'Spec': {'TaskTemplate': {'ContainerSpec': {'Configs': [{'ConfigName': 'majlis_nginx_https_v3'}]}}}}])):
            deployment.nginx_ready()

    def test_nginx_without_client_routes_blocks_deploy(self):
        with patch.object(deployment, 'run', return_value=json.dumps([
                {'Spec': {'TaskTemplate': {'ContainerSpec': {'Configs': [{'ConfigName': 'majlis_nginx_https_v2'}]}}}}])), \
                self.assertRaises(RuntimeError):
            deployment.nginx_ready()

    def test_mutable_image_is_rejected_before_accessing_portainer(self):
        with patch.object(deployment, 'Portainer') as api:
            with self.assertRaises(RuntimeError):
                deployment.deploy('client:latest', '1', Path('/unused'), 'test-key')
            api.assert_not_called()

    def test_old_client_pipeline_does_not_access_portainer(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / '.last-client-pipeline').write_text('100\n')
            with patch.object(deployment, 'Portainer') as api:
                deployment.deploy(IMAGE, '99', root, 'test-key')
                api.assert_not_called()

    def test_api_pipeline_marker_does_not_block_client(self):
        self.exercise('success', old_service=True, api_pipeline=999999)

    def test_success_preserves_api_and_ui_variables(self):
        self.exercise('success', old_service=True)

    def test_failed_rollout_restores_previous_stack_and_image(self):
        self.exercise('rollout', old_service=True)

    def test_failed_first_rollout_removes_only_new_client(self):
        self.exercise('rollout', old_service=False)

    def test_failed_pull_never_updates_portainer(self):
        self.exercise('pull', old_service=True)

    def test_failed_rollback_preserves_the_original_error(self):
        self.exercise('rollback', old_service=True)

    def exercise(self, stage, old_service, api_pipeline=1):
        previous = {'API_IMAGE': 'unchanged-api', 'CLIENT_DOMAIN': 'client.example.com',
                    'POSTGRES_PASSWORD': 'kept-secret', 'MANAGER_IMAGE': 'unchanged-manager'}
        if old_service:
            previous['CLIENT_IMAGE'] = 'previous-client'
        api = Mock()
        stack = {'Id': 7, 'Type': 1, 'Status': 1,
                 'Env': [{'name': name, 'value': value} for name, value in previous.items()]}
        api.stack.return_value = stack
        if stage == 'rollback':
            api.stack.side_effect = [stack, RuntimeError('stack is not active')]
        api.request.return_value = {'StackFileContent': 'previous-stack'}

        def command(arguments, **kwargs):
            if stage == 'pull' and arguments[:2] == ['docker', 'pull']:
                raise RuntimeError('pull failed')
            if arguments[:3] == ['docker', 'service', 'inspect']:
                return '[{}]' if old_service else ''
            return ''

        with tempfile.TemporaryDirectory() as temporary, \
                patch.object(deployment, 'Portainer', return_value=api), \
                patch.object(deployment, 'nginx_ready'), \
                patch.object(deployment, 'merged_stack', return_value='merged-stack') as merge, \
                patch.object(deployment, 'run', side_effect=command) as run, \
                patch.object(deployment, 'wait') as wait:
            root = Path(temporary)
            (root / '.last-swarm-pipeline').write_text(str(api_pipeline))
            (root / '.last-manager-pipeline').write_text('999999')
            if stage in ('rollout', 'rollback'):
                wait.side_effect = [RuntimeError('rollout failed'), None]
            if stage == 'success':
                deployment.deploy(IMAGE, '101', root, 'test-key')
                self.assertEqual('101\n', (root / '.last-client-pipeline').read_text())
                variables = api.update.call_args.args[2]
                for name, value in previous.items():
                    if name != 'CLIENT_IMAGE':
                        self.assertEqual(value, variables[name])
                self.assertEqual(IMAGE, variables['CLIENT_IMAGE'])
                self.assertEqual('previous-stack', merge.call_args.args[0])
            else:
                with self.assertRaises(RuntimeError) as raised:
                    deployment.deploy(IMAGE, '101', root, 'test-key')
                self.assertFalse((root / '.last-client-pipeline').exists())
                if stage == 'pull':
                    api.update.assert_not_called()
                elif stage == 'rollback':
                    self.assertIn('rollout failed', str(raised.exception))
                    self.assertIn('stack is not active', str(raised.exception))
                    self.assertEqual(1, api.update.call_count)
                else:
                    self.assertEqual(('previous-stack', previous), api.update.call_args.args[1:])
                    if not old_service:
                        run.assert_any_call(['docker', 'service', 'rm', 'majlis_client'])


if __name__ == '__main__':
    unittest.main()
