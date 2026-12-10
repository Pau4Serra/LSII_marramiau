import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(frontend, '..');
const composeArgs = ['compose', '--project-name', 'protube-e2e', '--file', 'e2e/compose.yaml'];
let exitCode = 1;

function docker(args) {
  const result = spawnSync('docker', [...composeArgs, ...args], { cwd: root, stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  return result.status ?? 1;
}

try {
  if (docker(['up', '--build', '--detach', '--wait', '--wait-timeout', '120']) !== 0) {
    throw new Error('Could not start the isolated E2E stack.');
  }
  // Compose waits for Postgres; Spring must also finish migrations and catalog import.
  const deadline = Date.now() + 120_000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://localhost:18080/api/startup/status', {
        signal: AbortSignal.timeout(3000),
      });
      ready = response.ok && (await response.json()).ready === true;
      if (ready) break;
    } catch {
      // The application may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!ready) throw new Error('Spring did not become ready within 120 seconds.');
  const result = spawnSync(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
    {
      cwd: frontend,
      stdio: 'inherit',
    }
  );
  if (result.error) console.error(result.error.message);
  exitCode = result.status ?? 1;
} catch (error) {
  console.error(error);
} finally {
  if (exitCode !== 0) docker(['logs', '--no-color']);
  const cleanup = docker(['down', '--volumes', '--remove-orphans']);
  if (cleanup !== 0) exitCode = cleanup;
}
process.exitCode = exitCode;
