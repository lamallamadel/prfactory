import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { SimpleGit } from "simple-git";

export async function applyPatchAndCommit(git: SimpleGit, repoDir: string, patch: string, commitMessage: string) {
  const patchFile = path.join(repoDir, `.agent_patch_${Date.now()}.diff`);
  await fs.writeFile(patchFile, patch, "utf-8");
  await git.raw(["apply", "--whitespace=fix", patchFile]);
  await git.add(".");
  await git.commit(commitMessage);
  const sha = (await git.revparse(["HEAD"])).trim();
  const hash = crypto.createHash("sha256").update(patch).digest("hex");
  return { commitSha: sha, patchSha256: hash };
}
