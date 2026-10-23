#!/usr/bin/env bash
set -Eeuo pipefail

: "${STAGING_HOST:?Set STAGING_HOST}"
: "${STAGING_USER:?Set STAGING_USER}"
: "${SSH_PRIVATE_KEY:?Set the SSH_PRIVATE_KEY file variable}"
: "${SSH_KNOWN_HOSTS:?Set the SSH_KNOWN_HOSTS file variable}"
: "${CLIENT_IMAGE:?Missing build image digest}"
: "${CI_PIPELINE_ID:?Missing pipeline ID}"
: "${CI_JOB_ID:?Missing job ID}"
: "${PORTAINER_API_KEY:?Set PORTAINER_API_KEY for the existing Swarm stack}"
: "${CI_COMMIT_SHA:?Missing commit SHA}"
STAGING_ROOT=${STAGING_ROOT:-/opt/majlis}
STAGING_SSH_PORT=${STAGING_SSH_PORT:-22}

# Arguments enter a remote shell. Accept only plain hostnames, paths and identifiers.
[[ "$STAGING_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
[[ "$STAGING_USER" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$STAGING_ROOT" =~ ^/[a-zA-Z0-9/_-]+$ && "$STAGING_ROOT" != / ]]
[[ "$STAGING_SSH_PORT" =~ ^[0-9]+$ ]]
[[ "$CI_PIPELINE_ID" =~ ^[1-9][0-9]*$ && "$CI_COMMIT_SHA" =~ ^[a-f0-9]{40}$ ]]
[[ "$CI_JOB_ID" =~ ^[1-9][0-9]*$ ]]
[[ "$CLIENT_IMAGE" =~ ^[a-zA-Z0-9][a-zA-Z0-9./:_-]*@sha256:[a-f0-9]{64}$ ]]

head_sha=$(git ls-remote origin refs/heads/dev | cut -f1)
if [[ "$head_sha" != "$CI_COMMIT_SHA" ]]; then
    printf '%s\n' 'Skipping deployment: dev has a newer commit.'
    exit 0
fi

umask 077
ssh_directory=$(mktemp -d)
trap 'rm -rf "$ssh_directory"' EXIT
cp "$SSH_PRIVATE_KEY" "$ssh_directory/key"
cp "$SSH_KNOWN_HOSTS" "$ssh_directory/known_hosts"
chmod 600 "$ssh_directory/key"
ssh_options=(-i "$ssh_directory/key" -p "$STAGING_SSH_PORT" -o BatchMode=yes
    -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
    -o "UserKnownHostsFile=$ssh_directory/known_hosts" -o ConnectTimeout=15
    -o ServerAliveInterval=15 -o ServerAliveCountMax=4)
destination="$STAGING_USER@$STAGING_HOST"
release="$STAGING_ROOT/releases/client-$CI_PIPELINE_ID-$CI_JOB_ID-$CI_COMMIT_SHA"

# Never overwrite an existing release, including one used by a running deployment.
ssh "${ssh_options[@]}" "$destination" "umask 077; mkdir -p '$STAGING_ROOT/releases'; mkdir '$release'"
COPYFILE_DISABLE=1 tar -czf - deploy/deploy.py deploy/client.json |
    ssh "${ssh_options[@]}" "$destination" "tar -xzf - -C '$release'"
printf '%s' "$PORTAINER_API_KEY" | ssh "${ssh_options[@]}" "$destination" \
    "python3 '$release/deploy/deploy.py' '$CLIENT_IMAGE' '$CI_PIPELINE_ID' '$STAGING_ROOT'"
