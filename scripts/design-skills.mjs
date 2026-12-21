import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../.agents/skills/', import.meta.url));
const sources = [
  ['GoogleChrome', 'modern-web-guidance', 'f86bda736bdb4cf7391e097b74adb0c2c8b700d0'],
  ['heydamir', 'unslop', '7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd'],
  ['erkamyaman', 'unslop-anything', '790064ca595e1218de6bcbed9c3d6da56bf666f4'],
];

function verify(directory, name) {
  const manifest = readFileSync(join(directory, 'SKILL.md'), 'utf8');
  if (!manifest.split(/\r?\n/).includes('name: ' + name)) {
    throw new Error('Manifiesto incorrecto en ' + directory);
  }
}

function install(owner, name, revision) {
  const target = join(root, name);
  if (existsSync(target)) {
    verify(target, name);
    console.log('Se conserva la instalación local de ' + name);
    return;
  }

  // Preparar fuera del destino para poder reintentar una descarga interrumpida.
  const work = mkdtempSync(join(root, '.install-'));
  try {
    const archive = join(work, 'source.tar.gz');
    const staged = join(work, 'skill');
    mkdirSync(staged);
    const url = 'https://codeload.github.com/' + owner + '/' + name + '/tar.gz/' + revision;
    execFileSync('curl', ['-fsSL', '--retry', '2', '--output', archive, url]);
    const prefix = name + '-' + revision + '/';
    const extract = ['-xzf', archive, '-C', staged, '--strip-components'];
    execFileSync('tar', [...extract, '3', prefix + 'skills/' + name]);
    execFileSync('tar', [...extract, '1', prefix + 'LICENSE']);
    verify(staged, name);
    renameSync(staged, target);
    console.log('Instalada ' + name + ' ' + revision);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

mkdirSync(root, { recursive: true });
for (const [owner, name, revision] of sources) install(owner, name, revision);
const impeccable = join(root, 'impeccable');
if (existsSync(impeccable)) {
  verify(impeccable, 'impeccable');
  console.log('Motor de Impeccable ' + readFileSync(join(impeccable, 'scripts/VERSION'), 'utf8').trim());
} else {
  console.log('Instala Impeccable para tu agente con pnpm dlx impeccable@4.5.1 install --scope=project');
}
