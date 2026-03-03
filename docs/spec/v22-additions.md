# V2.2 Additions (Cumulative)

## 1) Policy Gate server-side enforcement
- Enforces `denyPaths` for RepoRead/RepoWrite at runtime
- Scans unified diff `patch` to detect modified paths
- Enforces `maxPatchBytes`, `allowedBranchPattern`
- Enforces RunGraph allowed targets + timeout caps

## 2) Kubernetes executor backend functional MVP
- initContainer clones repo to /work/repo
- main container runs profile-based commands (node/python/go/java/auto)
- optional cache PVC mount at /cache with language-specific cache env vars
- waits for Job completion and fetches pod logs

## 3) CommentPR real implementation
- GitHub: issue comments endpoint
- GitLab: MR notes endpoint
- Worker posts evidence comment after PR/MR creation

## Notes
This is still a dev-friendly MVP:
- Tokens are passed as env vars; production should use Kubernetes Secrets or Workload Identity.
