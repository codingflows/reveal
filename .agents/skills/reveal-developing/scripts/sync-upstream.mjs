#!/usr/bin/env node
/**
 * Deterministic upstream & multi-machine sync script for the Reveal fork.
 *
 * Order of operations:
 * 1. Pre-flight check: verify remotes (`origin` -> codingflows/reveal, `upstream` -> openchamber/openchamber)
 *    and ensure no ongoing rebase/merge or uncommitted working tree modifications (never git stash).
 * 2. Fetch both remotes: `git fetch origin --prune` and `git fetch upstream main`.
 * 3. Fast-forward local `main` to `upstream/main` (stops if local `main` has local-only commits).
 * 4. Reconcile local `reveal` with `origin/reveal`:
 *    - If `origin/reveal` was force-pushed after an upstream rebase on another machine and local `reveal`
 *      only contains commits whose patch-ids / subjects are already in `origin/reveal`, reset `reveal` to `origin/reveal`.
 *    - If local `reveal` is strictly behind `origin/reveal`, fast-forward `reveal` to `origin/reveal`.
 *    - If local `reveal` has genuinely new unpushed commits, rebase those local commits onto `origin/reveal`.
 * 5. Check whether `main` (`upstream/main`) is already an ancestor of `reveal`:
 *    - If yes, skip rebasing onto `main` (another machine already rebased).
 *    - If no, create a unique backup branch `backup/reveal-before-rebase-<sha>` and run
 *      `git rebase --no-autostash --no-update-refs main`. On conflict, stop and report for manual/agent resolution.
 * 6. Run `bun install --frozen-lockfile` (falling back to `bun install` when lockfile changed) and `bun run build`.
 *
 * Usage:
 *   node .agents/skills/reveal-developing/scripts/sync-upstream.mjs [--no-build] [--dry-run]
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const dryRun = args.has('--dry-run');

function git(gitArgs, { allowFailure = false } = {}) {
  const result = spawnSync('git', gitArgs, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  if (result.status !== 0 && !allowFailure) {
    const detail = (result.stderr || result.stdout || '').trim();
    throw new Error(`git ${gitArgs.join(' ')} failed (exit ${result.status}): ${detail}`);
  }
  return {
    ok: result.status === 0,
    status: result.status ?? 1,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
  };
}

function runInherit(cmd, cmdArgs) {
  console.log(`\n$ ${cmd} ${cmdArgs.join(' ')}`);
  if (dryRun) return 0;
  const result = spawnSync(cmd, cmdArgs, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${cmdArgs.join(' ')} exited with code ${result.status}`);
  }
  return result.status ?? 0;
}

function parseLeftRight(range) {
  const { stdout } = git(['rev-list', '--left-right', '--count', range]);
  const [left, right] = stdout.split(/\s+/).map(Number);
  return { left: left || 0, right: right || 0 };
}

function uniqueBackupBranch(shortSha) {
  const base = `backup/reveal-before-rebase-${shortSha}`;
  if (!git(['show-ref', '--verify', '--quiet', `refs/heads/${base}`], { allowFailure: true }).ok) {
    return base;
  }
  let index = 2;
  while (git(['show-ref', '--verify', '--quiet', `refs/heads/${base}-${index}`], { allowFailure: true }).ok) {
    index += 1;
  }
  return `${base}-${index}`;
}

/**
 * Determine whether local commits on `reveal` not in `origin/reveal` are merely
 * pre-rebase copies of commits already present on `origin/reveal`.
 */
function findUniqueLocalCommits(localRef, remoteRef) {
  // `git cherry <upstream> <head>` marks equivalent commits with `-` and non-equivalent with `+`
  const cherry = git(['cherry', '-v', remoteRef, localRef]).stdout;
  if (!cherry) return [];
  const remoteSubjects = new Set(
    git(['log', '--format=%s', `${ git(['merge-base', 'main', remoteRef]).stdout }..${remoteRef}`])
      .stdout.split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  );
  const unique = [];
  for (const line of cherry.split('\n')) {
    const match = /^([+-])\s+([0-9a-f]+)\s+(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, sign, sha, subject] = match;
    if (sign === '+' && !remoteSubjects.has(subject.trim())) {
      unique.push({ sha, subject: subject.trim() });
    }
  }
  return unique;
}

function verifyPreconditions() {
  const status = git(['status', '--porcelain']).stdout;
  if (status) {
    throw new Error(
      `Working tree is not clean. Commit or handle local edits before syncing (never use git stash):\n${status}`,
    );
  }
  const originUrl = git(['remote', 'get-url', 'origin']).stdout;
  const upstreamUrl = git(['remote', 'get-url', 'upstream']).stdout;
  if (!/codingflows[/:]reveal(?:\.git)?$/i.test(originUrl)) {
    throw new Error(`Unexpected origin remote URL: ${originUrl} (expected codingflows/reveal)`);
  }
  if (!/openchamber[/:]openchamber(?:\.git)?$/i.test(upstreamUrl)) {
    throw new Error(`Unexpected upstream remote URL: ${upstreamUrl} (expected openchamber/openchamber)`);
  }
  console.log(`[ok] Remotes verified: origin=${originUrl}, upstream=${upstreamUrl}`);
}

function main() {
  verifyPreconditions();

  console.log('[step 1/5] Fetching origin and upstream...');
  if (!dryRun) {
    git(['fetch', 'origin', '--prune']);
    git(['fetch', 'upstream', 'main']);
  }

  console.log('[step 2/5] Checking main...upstream/main...');
  const mainCounts = parseLeftRight('main...upstream/main');
  if (mainCounts.left > 0) {
    throw new Error(
      `Local 'main' has ${mainCounts.left} commit(s) not in upstream/main. Stop and inspect 'git log upstream/main..main'.`,
    );
  }
  if (mainCounts.right > 0) {
    console.log(`Fast-forwarding main by ${mainCounts.right} commit(s) from upstream/main...`);
    if (!dryRun) {
      git(['switch', 'main']);
      git(['merge', '--ff-only', 'upstream/main']);
    }
  } else {
    console.log('Local main is already up to date with upstream/main.');
  }

  console.log('[step 3/5] Switching to reveal and reconciling with origin/reveal...');
  if (!dryRun) {
    git(['switch', 'reveal']);
  }
  const revealCounts = parseLeftRight('reveal...origin/reveal');
  if (revealCounts.left === 0 && revealCounts.right === 0) {
    console.log('Local reveal matches origin/reveal.');
  } else if (revealCounts.left === 0 && revealCounts.right > 0) {
    console.log(`Fast-forwarding reveal to origin/reveal (+${revealCounts.right} commit(s))...`);
    if (!dryRun) {
      git(['merge', '--ff-only', 'origin/reveal']);
    }
  } else if (revealCounts.left > 0 && revealCounts.right === 0) {
    console.log(`Local reveal is ahead of origin/reveal by ${revealCounts.left} commit(s). Keeping local commits.`);
  } else {
    // Diverged: check if origin/reveal was force-pushed after a rebase on another machine
    const uniqueLocal = findUniqueLocalCommits('reveal', 'origin/reveal');
    const shortSha = git(['rev-parse', '--short', 'reveal']).stdout;
    const backup = uniqueBackupBranch(shortSha);
    if (!dryRun) {
      git(['branch', backup, 'reveal']);
    }
    console.log(`Created safety backup branch: ${backup}`);

    if (uniqueLocal.length === 0) {
      console.log(
        'All local reveal commits are already accounted for in origin/reveal (rebased on another machine). Resetting reveal to origin/reveal...',
      );
      if (!dryRun) {
        git(['reset', '--hard', 'origin/reveal']);
      }
    } else {
      console.log(
        `Found ${uniqueLocal.length} unique local commit(s) on reveal. Rebasing them onto origin/reveal...`,
      );
      for (const item of uniqueLocal) {
        console.log(`  + ${item.sha.slice(0, 9)} ${item.subject}`);
      }
      if (!dryRun) {
        for (const item of uniqueLocal) {
          const pick = git(['cherry-pick', item.sha], { allowFailure: true });
          if (!pick.ok) {
            throw new Error(
              `Conflict while replaying local commit ${item.sha} onto origin/reveal (backup: ${backup}). Resolve conflicts and continue.`,
            );
          }
        }
      }
    }
  }

  console.log('[step 4/5] Checking if main (upstream/main) is an ancestor of reveal...');
  const isAncestor = git(['merge-base', '--is-ancestor', 'main', 'reveal'], { allowFailure: true }).ok;
  if (isAncestor) {
    console.log('[ok] main is already an ancestor of reveal. No upstream rebase needed.');
  } else {
    const shortSha = git(['rev-parse', '--short', 'reveal']).stdout;
    const backup = uniqueBackupBranch(shortSha);
    console.log(`main is not yet an ancestor of reveal. Creating backup ${backup} and rebasing reveal onto main...`);
    if (!dryRun) {
      git(['branch', backup, 'reveal']);
      const rebase = git(['rebase', '--no-autostash', '--no-update-refs', 'main'], { allowFailure: true });
      if (!rebase.ok) {
        console.error(`\n[conflict] Rebase onto main paused due to conflicts (backup branch: ${backup}).`);
        console.error('Resolve conflicts per commit, run `git rebase --continue`, then verify `git merge-base --is-ancestor main reveal`.');
        process.exit(2);
      }
      const verified = git(['merge-base', '--is-ancestor', 'main', 'reveal'], { allowFailure: true }).ok;
      if (!verified) {
        throw new Error('Post-rebase ancestry check failed: main is not an ancestor of reveal.');
      }
    }
  }

  if (noBuild) {
    console.log('[step 5/5] Skipping install and build (--no-build).');
    return;
  }

  console.log('[step 5/5] Installing dependencies and building workspace...');
  try {
    runInherit('bun', ['install', '--frozen-lockfile']);
  } catch {
    console.log('Frozen lockfile install failed after upstream update; running `bun install`...');
    runInherit('bun', ['install']);
  }
  runInherit('bun', ['run', 'build']);
  console.log('\n[done] Upstream sync and workspace build completed.');
}

main();
