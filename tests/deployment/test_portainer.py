"""Portainer restarts must not replay writes or accept stale stack settings."""
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch
import urllib.error

spec = importlib.util.spec_from_file_location('portainer_transport', Path(__file__).resolve().parents[2] / 'deploy/deploy.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def response(value):
    return io.BytesIO(json.dumps(value).encode())


class PortainerTests(unittest.TestCase):
    def api(self):
        return module.Portainer('test-key')

    def test_get_waits_for_restart_and_temporary_http_errors(self):
        api = self.api()
        api.client = Mock()
        api.client.open.side_effect = [urllib.error.URLError(ConnectionResetError(104, 'reset')),
            urllib.error.HTTPError('https://127.0.0.1', 503, 'unavailable', {}, None), response({'Status': 1})]
        with patch.object(module.time, 'sleep') as sleep:
            self.assertEqual({'Status': 1}, api.request('/stacks/7'))
        self.assertEqual(3, api.client.open.call_count)
        self.assertEqual(2, sleep.call_count)

    def test_writes_are_never_replayed_after_connection_reset(self):
        for method in ('PUT', 'POST'):
            with self.subTest(method=method):
                api = self.api()
                api.client = Mock()
                api.client.open.side_effect = urllib.error.URLError(ConnectionResetError(104, 'reset'))
                with self.assertRaises(module.PortainerUnavailable):
                    api.request('/stacks/7', {'test': 'value'}, method=method)
                self.assertEqual(1, api.client.open.call_count)

    def test_read_wait_has_a_deadline(self):
        api = self.api()
        api.client = Mock()
        api.client.open.side_effect = ConnectionRefusedError('offline')
        with patch.object(module.time, 'monotonic', side_effect=[0, 91]), \
                self.assertRaises(module.PortainerUnavailable):
            api.request('/stacks/7')
        self.assertEqual(1, api.client.open.call_count)

    def test_access_denied_is_not_retried(self):
        api = self.api()
        api.client = Mock()
        api.client.open.side_effect = urllib.error.HTTPError('https://127.0.0.1', 403, 'denied', {}, None)
        with self.assertRaisesRegex(RuntimeError, '403'):
            api.request('/stacks/7')
        self.assertEqual(1, api.client.open.call_count)

    def test_update_with_lost_reply_checks_saved_settings_without_second_put(self):
        api = self.api()
        variables = {'API_IMAGE': 'new-digest'}
        current = {'Status': 1, 'Env': [{'name': name, 'value': value} for name, value in variables.items()]}
        api.request = Mock(side_effect=[module.PortainerUnavailable('reset'), current,
                                       {'StackFileContent': 'new-stack'}])
        api.update({'Type': 1, 'Status': 1, 'Id': 7, 'EndpointId': 3}, 'new-stack', variables)
        writes = [call for call in api.request.call_args_list if call.kwargs.get('method') == 'PUT']
        self.assertEqual(1, len(writes))

    def test_active_old_environment_does_not_confirm_update(self):
        api = self.api()
        api.request = Mock(side_effect=[None, {'Status': 1, 'Env': []},
            {'Status': 1, 'Env': [{'name': 'API_IMAGE', 'value': 'new-digest'}]}, {'StackFileContent': 'new-stack'}])
        with patch.object(module.time, 'sleep') as sleep:
            api.update({'Type': 1, 'Status': 1, 'Id': 7, 'EndpointId': 3}, 'new-stack', {'API_IMAGE': 'new-digest'})
        sleep.assert_called_once()

    def test_active_old_file_does_not_confirm_update(self):
        api = self.api()
        current = {'Status': 1, 'Env': []}
        api.request = Mock(side_effect=[None, current, {'StackFileContent': 'old-stack'},
                                       current, {'StackFileContent': 'new-stack'}])
        with patch.object(module.time, 'sleep') as sleep:
            api.update({'Type': 1, 'Status': 1, 'Id': 7, 'EndpointId': 3}, 'new-stack', {})
        sleep.assert_called_once()

    def test_error_after_lost_reply_never_replays_the_update(self):
        api = self.api()
        api.request = Mock(side_effect=[module.PortainerUnavailable('reset'), {'Status': 4}])
        with self.assertRaises(RuntimeError):
            api.update({'Type': 1, 'Status': 1, 'Id': 7, 'EndpointId': 3}, 'new-stack', {})
        self.assertEqual(2, api.request.call_count)

    def test_error_stack_is_never_updated(self):
        api = self.api()
        api.request = Mock()
        with self.assertRaises(RuntimeError):
            api.update({'Type': 1, 'Status': 4, 'Id': 7, 'EndpointId': 3}, 'new-stack', {})
        api.request.assert_not_called()


if __name__ == '__main__':
    unittest.main()
