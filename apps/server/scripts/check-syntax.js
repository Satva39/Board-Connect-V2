import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourceDirectory = path.resolve(scriptDirectory, '../src');
const files = [];

async function collect(directory) {
  for (const name of await readdir(directory)) {
    const filePath = path.join(directory, name);
    const fileInfo = await stat(filePath);
    if (fileInfo.isDirectory()) await collect(filePath);
    else if (filePath.endsWith('.js')) files.push(filePath);
  }
}

await collect(sourceDirectory);
for (const filePath of files) {
  const result = spawnSync(process.execPath, ['--check', filePath], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
process.stdout.write(`Syntax check passed for ${files.length} server JavaScript files.\n`);
