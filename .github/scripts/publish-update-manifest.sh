#!/usr/bin/env bash
set -euo pipefail

TAG_NAME="${1:?Usage: publish-update-manifest.sh <tag_name> [official|beta]}"
CHANNEL="${2:-official}"
REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
BRANCH="update-manifests"
QUARK_URL="${QUARK_UPDATE_URL:-}"

JQ_RELEASE_FILTER='
{
  tag_name: (.tag_name // ""),
  name: (.name // ""),
  body: (.body // ""),
  html_url: (.html_url // ""),
  published_at: (.published_at // .created_at // ""),
  prerelease: (.prerelease // false),
  draft: (.draft // false),
  quark_url: $quark,
  assets: [
    (.assets // [])[]
    | select((.name // "") | endswith(".apk"))
    | {
        name: (.name // ""),
        size: (.size // 0),
        browser_download_url: (.browser_download_url // ""),
        digest: (.digest // "")
      }
  ]
}
'

fetch_tag_manifest() {
  local tag="$1"
  local attempt=1
  while [[ $attempt -le 5 ]]; do
    local payload
    if payload="$(gh api "repos/${REPO}/releases/tags/${tag}" 2>/dev/null)"; then
      local filtered
      filtered="$(jq --arg quark "$QUARK_URL" "$JQ_RELEASE_FILTER" <<<"$payload")"
      if [[ "$(jq '.assets | length' <<<"$filtered")" -gt 0 ]]; then
        printf '%s\n' "$filtered"
        return 0
      fi
    fi
    sleep 2
    attempt=$((attempt + 1))
  done
  echo "Failed to fetch release for tag ${tag}" >&2
  return 1
}

WORKTREE_DIR="$(mktemp -d)"
cleanup() {
  git worktree remove --force "$WORKTREE_DIR" >/dev/null 2>&1 || true
  rm -rf "$WORKTREE_DIR" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
  git fetch origin "${BRANCH}:${BRANCH}" --depth=1
  git worktree add "$WORKTREE_DIR" "$BRANCH"
else
  git worktree add --orphan -b "$BRANCH" "$WORKTREE_DIR"
fi

fetch_tag_manifest "$TAG_NAME" > "${WORKTREE_DIR}/${CHANNEL}.json"

git -C "$WORKTREE_DIR" config user.name "github-actions[bot]"
git -C "$WORKTREE_DIR" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$WORKTREE_DIR" add -A

if git -C "$WORKTREE_DIR" diff --cached --quiet; then
  echo "Update manifest for ${CHANNEL} (${TAG_NAME}) is unchanged; skipping push."
  exit 0
fi

git -C "$WORKTREE_DIR" commit -m "chore(update-manifests): publish ${CHANNEL} ${TAG_NAME}"
git -C "$WORKTREE_DIR" push origin "HEAD:${BRANCH}"
echo "Published ${CHANNEL}.json for ${TAG_NAME} to ${BRANCH}."
