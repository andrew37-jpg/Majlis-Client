#!/usr/bin/env python3
"""Update only client in the existing Portainer Swarm stack."""
import fcntl
import http.client
import json
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

STACK = "majlis"
SERVICE = "majlis_client"
NGINX_CONFIGS = {"majlis_nginx_https_v3"}
OVERRIDE = Path(__file__).with_name("client.json")


def run(arguments, variables=None, check=True):
    result = subprocess.run(arguments, env=dict(os.environ, **(variables or {})),
                            capture_output=True, text=True, timeout=300)
    if result.returncode and check:
        message = "Команда не выполнена: " + " ".join(arguments[:3])
        if arguments[:2] == ["docker", "pull"]:
            # Registry responses may contain signed URLs. Report only known causes.
            error = result.stderr.lower()
            for pattern, reason in (
                ("unauthorized|denied|authentication required", "registry отказал в доступе"),
                ("manifest unknown|manifest not found", "манифест образа отсутствует"),
                ("no matching manifest", "нет образа для платформы сервера"),
                ("no space left", "недостаточно места на сервере"),
                ("timeout|timed out|no such host|connection refused", "ошибка соединения"),
                ("certificate|x509", "ошибка проверки сертификата"),
            ):
                if re.search(pattern, error):
                    message += " — " + reason
                    break
        raise RuntimeError(message)
    return result.stdout if result.returncode == 0 else ""


def wait(check, message, seconds=300):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if check():
            return
        time.sleep(2)
    raise RuntimeError(message)


class PortainerUnavailable(RuntimeError):
    """The transport failed; a write may already have been accepted."""


class Portainer:
    def __init__(self, key):
        self.key = key
        self.client = urllib.request.build_opener(urllib.request.ProxyHandler({}),
            urllib.request.HTTPSHandler(context=ssl._create_unverified_context()))

    def request(self, path, body=None, method=None):
        request = urllib.request.Request("https://127.0.0.1:9443/api" + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"X-API-Key": self.key, "Content-Type": "application/json"}, method=method)
        deadline = time.monotonic() + 90
        announced = False
        while True:
            try:
                with self.client.open(request, timeout=15) as response:
                    data = response.read()
                    return json.loads(data) if data else None
            except urllib.error.HTTPError as error:
                if error.code not in (502, 503, 504):
                    raise RuntimeError("Portainer HTTP " + str(error.code)) from None
            except (OSError, urllib.error.URLError, http.client.HTTPException):
                pass
            if request.get_method() != "GET" or time.monotonic() >= deadline:
                raise PortainerUnavailable("Portainer временно недоступен: " + path.split("?")[0]) from None
            if not announced:
                print("Ожидаю восстановления соединения с Portainer.", flush=True)
                announced = True
            time.sleep(2)

    def stack(self):
        matches = [stack for stack in self.request("/stacks") if stack["Name"] == STACK]
        if len(matches) != 1:
            raise RuntimeError("Не найден единственный стек majlis.")
        stack = self.request("/stacks/" + str(matches[0]["Id"]))
        if stack["Type"] != 1 or stack["Status"] != 1:
            raise RuntimeError("Нужен активный Swarm-стек majlis: Type=" + str(stack["Type"])
                               + ", Status=" + str(stack["Status"]) + ".")
        return stack

    def update(self, stack, content, variables):
        if stack["Type"] != 1 or stack["Status"] != 1:
            raise RuntimeError("Обновление требует активный Swarm-стек.")
        try:
            self.request("/stacks/" + str(stack["Id"]) + "?endpointId=" + str(stack["EndpointId"]), {
                "StackFileContent": content,
                "Env": [{"name": name, "value": value} for name, value in variables.items()],
                "Prune": False, "RepullImageAndRedeploy": False,
            }, method="PUT")
        except PortainerUnavailable:
            print("Ответ на обновление потерян; проверяю сохранённые настройки без повторного PUT.", flush=True)

        def complete():
            current = self.request("/stacks/" + str(stack["Id"]))
            if current["Status"] not in (1, 3):
                raise RuntimeError("Portainer не завершил обновление стека: Status=" + str(current["Status"]) + ".")
            saved_variables = {item["name"]: item.get("value") or "" for item in current.get("Env") or []}
            if current["Status"] != 1 or saved_variables != variables:
                return False
            saved = self.request("/stacks/" + str(stack["Id"]) + "/file")
            return saved["StackFileContent"] == content

        wait(complete, "Portainer не подтвердил обновление.", seconds=180)


def merged_stack(content, variables):
    with tempfile.TemporaryDirectory(prefix="majlis-client-stack-") as temporary:
        previous = Path(temporary) / "previous.yaml"
        previous.write_text(content)
        project = json.loads(run(["docker", "compose", "--project-name", STACK,
                                  "-f", str(previous), "config", "--no-interpolate", "--format", "json"]))
        override = json.loads(OVERRIDE.read_text())
        for section in ("services", "networks", "volumes"):
            project.setdefault(section, {}).update(override[section])
        project.pop("name", None)
        project["version"] = "3.8"
        merged = json.dumps(project)
        candidate = Path(temporary) / "candidate.yaml"
        candidate.write_text(merged)
        # Validate with the real UI variables, but never print the expanded result.
        run(["docker", "stack", "config", "-c", str(candidate)], variables)
        return merged


def nginx_ready():
    nginx = json.loads(run(["docker", "service", "inspect", "majlis_nginx"]))[0]
    configs = nginx["Spec"]["TaskTemplate"]["ContainerSpec"].get("Configs", [])
    if not NGINX_CONFIGS.intersection(config["ConfigName"] for config in configs):
        raise RuntimeError("Сначала выполните деплой API с Nginx Config v3.")


def healthy(image):
    service = json.loads(run(["docker", "service", "inspect", SERVICE]))[0]
    state = service.get("UpdateStatus", {}).get("State")
    if state == "updating":
        return False
    if state in ("paused", "rollback_started", "rollback_paused", "rollback_completed"):
        restored = state == "rollback_completed" and service["Spec"]["TaskTemplate"]["ContainerSpec"]["Image"] == image
        if not restored:
            raise RuntimeError("Swarm отклонил обновление client.")
    ids = run(["docker", "ps", "-q", "--filter", "label=com.docker.swarm.service.name=" + SERVICE]).split()
    if not ids:
        return False
    containers = json.loads(run(["docker", "inspect", *ids]))
    desired = [container for container in containers if container["Config"]["Image"] == image]
    return bool(desired) and all(container["State"]["Running"] and
        container["State"].get("Health", {}).get("Status") == "healthy" for container in desired)


def public_ready(domain):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9.-]+", domain):
        raise RuntimeError("Некорректный CLIENT_DOMAIN.")
    # Go through local Nginx with the real TLS name. No dependency on public DNS hairpin routing.
    for path, expected in (("/health/ready", "ready"), ("/", "/_nuxt/")):
        body = run(["docker", "exec", next_nginx(), "curl", "--fail", "--silent", "--show-error",
                    "--max-time", "10", "--resolve", domain + ":443:127.0.0.1", "https://" + domain + path], check=False)
        if expected not in body:
            return False
    return True


def next_nginx():
    ids = run(["docker", "ps", "-q", "--filter", "label=com.docker.swarm.service.name=majlis_nginx"]).split()
    if len(ids) != 1:
        raise RuntimeError("Не найден единственный контейнер Nginx.")
    return ids[0]


def deploy(image, pipeline, root, key):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9./:_-]*@sha256:[a-f0-9]{64}", image):
        raise RuntimeError("Нужен образ client по sha256 digest.")
    if not pipeline.isdecimal() or int(pipeline) < 1:
        raise RuntimeError("Некорректный pipeline ID.")
    # Actions run numbers are independent of the previous CI counter.
    marker = root / ".last-client-github-run"
    if marker.exists() and int(pipeline) < int(marker.read_text().strip()):
        print("Пропуск старого pipeline client.")
        return
    api = Portainer(key)
    stack = api.stack()
    previous = {item["name"]: item.get("value") or "" for item in stack.get("Env") or []}
    content = api.request("/stacks/" + str(stack["Id"]) + "/file")["StackFileContent"]
    nginx_ready()
    variables = dict(previous, CLIENT_IMAGE=image)
    variables.setdefault("CLIENT_API_BASE_URL", "https://" + previous["CLIENT_DOMAIN"])
    merged = merged_stack(content, variables)
    run(["docker", "pull", image])
    old_service = bool(run(["docker", "service", "inspect", SERVICE], check=False))
    try:
        api.update(stack, merged, variables)
        wait(lambda: healthy(image), "Client не прошёл проверку готовности.")
        wait(lambda: public_ready(previous["CLIENT_DOMAIN"]), "Nginx не отдаёт client.", seconds=60)
    except Exception as error:
        print("Ошибка деплоя client: " + str(error), flush=True)
        print("Пробую восстановить предыдущие настройки client.", flush=True)
        try:
            api.update(api.stack(), content, previous)
            if not old_service:
                run(["docker", "service", "rm", SERVICE])
            elif previous.get("CLIENT_IMAGE"):
                wait(lambda: healthy(previous["CLIENT_IMAGE"]), "Предыдущий client не восстановлен.")
        except Exception as rollback_error:
            raise RuntimeError("Деплой client: " + str(error)
                               + " Откат не завершён: " + str(rollback_error)) from None
        raise
    temporary = marker.with_suffix(".next")
    temporary.write_text(pipeline + "\n")
    temporary.replace(marker)
    print("Client обновлён в стеке majlis. Переменные и остальные сервисы сохранены.")


def main():
    os.umask(0o077)
    try:
        if len(sys.argv) != 4:
            raise RuntimeError("Usage: deploy.py IMAGE PIPELINE_ID ROOT; Portainer API key on stdin")
        image, pipeline, directory = sys.argv[1:]
        key = sys.stdin.read().strip()
        if not key:
            raise RuntimeError("Не передан PORTAINER_API_KEY.")
        root = Path(directory)
        with (root / ".deploy.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            deploy(image, pipeline, root, key)
    except (OSError, ValueError, KeyError, RuntimeError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    main()
