// Runs the fast checks whenever Claude is about to finish. Exit code 2 sends Claude back to work.
// API and browser tests need a database or the whole site, so those run in GitHub Actions instead.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '../..');
const cacheFile = path.join(root, 'node_modules/.cache/claude-stop-checks');

const checks = [
  'npm run lint',
  'npm run typecheck -w @bandingduit/catalogue',
  'npm run typecheck -w @bandingduit/api',
  'npm run typecheck -w @bandingduit/web',
  'npm test -w @bandingduit/catalogue',
  'npm test -w @bandingduit/web',
];
// The AI service is written in Python. Where its tool is not installed, GitHub Actions checks it.
if (spawnSync('uv', ['--version'], { shell: true }).status === 0) checks.push('npm run check:ai');

/** Identifies the current code, so unchanged code that already passed is not checked again. */
function fingerprint() {
  const list = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  });
  const hash = createHash('sha256');
  for (const file of [...new Set(list.split('\0'))].sort()) {
    const full = path.join(root, file);
    if (!/\.(tsx?|mjs|json|py|toml)$|uv\.lock$/.test(file) || !existsSync(full)) continue;
    hash.update(file).update('\0').update(readFileSync(full)).update('\0');
  }
  return hash.digest('hex');
}

function run(command) {
  return new Promise((resolve) => {
    // The commands above are fixed text, so running them through a shell is safe.
    // Windows needs the shell to find npm.
    const child = spawn(command, { cwd: root, shell: true });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', (error) => resolve({ command, ok: false, output: error.message }));
    child.on('close', (code) => resolve({ command, ok: code === 0, output }));
  });
}

if (!existsSync(path.join(root, 'node_modules'))) {
  console.log('Checks skipped: run npm install first.');
  process.exit(0);
}

const current = fingerprint();
if (existsSync(cacheFile) && readFileSync(cacheFile, 'utf8') === current) process.exit(0);

const failed = (await Promise.all(checks.map(run))).filter((result) => !result.ok);
if (failed.length > 0) {
  for (const { command, output } of failed) {
    console.error(`FAILED: ${command}\n${output.trim().slice(-4000)}\n`);
  }
  process.exit(2);
}
mkdirSync(path.dirname(cacheFile), { recursive: true });
writeFileSync(cacheFile, current);
