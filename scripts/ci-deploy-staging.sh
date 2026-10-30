#!/usr/bin/env bash
set -Eeuo pipefail

# Never deploy a pull-request merge ref or another branch, even if run manually.
if [[ "${GITHUB_REF:-}" != refs/heads/dev ]] ||
    [[ "${GITHUB_EVENT_NAME:-}" != push && "${GITHUB_EVENT_NAME:-}" != workflow_dispatch ]]; then
    printf '%s\n' 'Deployment requires a push or manual workflow run on dev.' >&2
    exit 1
fi

: "${STAGING_HOST:?Set STAGING_HOST}"
: "${STAGING_USER:?Set STAGING_USER}"
: "${SSH_PRIVATE_KEY:?Set the SSH_PRIVATE_KEY multiline secret}"
: "${SSH_KNOWN_HOSTS:?Set the SSH_KNOWN_HOSTS multiline secret}"
: "${CLIENT_IMAGE:?Missing build image digest}"
: "${GITHUB_RUN_ID:?Missing Actions run ID}"
: "${GITHUB_RUN_NUMBER:?Missing Actions run number}"
: "${GITHUB_RUN_ATTEMPT:?Missing Actions run attempt}"
: "${PORTAINER_API_KEY:?Set PORTAINER_API_KEY for the existing Swarm stack}"
: "${GITHUB_SHA:?Missing commit SHA}"
STAGING_ROOT=${STAGING_ROOT:-/opt/majlis}
STAGING_SSH_PORT=${STAGING_SSH_PORT:-22}

# Arguments enter a remote shell. Accept only plain hostnames, paths and identifiers.
if ! [[ "$STAGING_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ &&
    "$STAGING_USER" =~ ^[a-z_][a-z0-9_-]*$ &&
    "$STAGING_ROOT" =~ ^/[a-zA-Z0-9/_-]+$ && "$STAGING_ROOT" != / &&
    "$STAGING_SSH_PORT" =~ ^[0-9]+$ &&
    "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ &&
    "$GITHUB_RUN_ID" =~ ^[1-9][0-9]*$ &&
    "$GITHUB_RUN_NUMBER" =~ ^[1-9][0-9]*$ &&
    "$GITHUB_RUN_ATTEMPT" =~ ^[1-9][0-9]*$ &&
    "$CLIENT_IMAGE" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
    printf '%s\n' 'Invalid deployment host, path, run identifier or image digest.' >&2
    exit 1
fi

head_sha=$(git ls-remote origin refs/heads/dev | cut -f1)
if [[ "$head_sha" != "$GITHUB_SHA" ]]; then
    printf '%s\n' 'Skipping deployment: dev has a newer commit or is unavailable.'
    exit 0
fi

umask 077
ssh_directory=$(mktemp -d)
trap 'rm -rf "$ssh_directory"' EXIT
# Actions secrets contain the file contents, not a temporary file path.
printf '%s\n' "$SSH_PRIVATE_KEY" | tr -d '\r' > "$ssh_directory/key"
printf '%s\n' "$SSH_KNOWN_HOSTS" | tr -d '\r' > "$ssh_directory/known_hosts"
unset SSH_PRIVATE_KEY SSH_KNOWN_HOSTS
chmod 600 "$ssh_directory/key" "$ssh_directory/known_hosts"
ssh_options=(-i "$ssh_directory/key" -p "$STAGING_SSH_PORT" -o BatchMode=yes
    -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
    -o "UserKnownHostsFile=$ssh_directory/known_hosts" -o ConnectTimeout=15
    -o ServerAliveInterval=15 -o ServerAliveCountMax=4)
destination="$STAGING_USER@$STAGING_HOST"
release="$STAGING_ROOT/releases/client-gh-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$GITHUB_SHA"

# Never overwrite an existing release, including one used by a running deployment.
ssh "${ssh_options[@]}" "$destination" "umask 077; mkdir -p '$STAGING_ROOT/releases'; mkdir '$release'"
COPYFILE_DISABLE=1 tar -czf - deploy/deploy.py deploy/client.json |
    ssh "${ssh_options[@]}" "$destination" "tar -xzf - -C '$release'"
printf '%s' "$PORTAINER_API_KEY" | ssh "${ssh_options[@]}" "$destination" \
    "python3 '$release/deploy/deploy.py' '$CLIENT_IMAGE' '$GITHUB_RUN_NUMBER' '$STAGING_ROOT'"
