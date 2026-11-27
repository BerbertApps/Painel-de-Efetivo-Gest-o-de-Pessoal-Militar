// Build step: inlines the base64 webfonts and the pre-generated Natural Earth
// coastline into src/app.html, producing the single self-contained artifact.
// Run: node tools/build.mjs
import { readFileSync, writeFileSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = 'src/app.html';
const OUT = 'dashboard-militares.html';

const html = readFileSync(SRC, 'utf8');
const fonts = readFileSync('assets/fonts.css', 'utf8').trimEnd();
const land = readFileSync('assets/land-path.txt', 'utf8').trim();
// A arte da tela de acesso também entra embutida, para o arquivo continuar
// funcionando sozinho, mesmo aberto direto do disco.
const loginImg = readFileSync('assets/login-heroNew.jpg');
const loginImgUri = 'data:image/jpeg;base64,' + loginImg.toString('base64');
// Relação inicial opcional. Só entra na build quando EMBUTIR_CSV=1, para uma
// build comum — inclusive em um clone do GitHub — nunca publicar dados reais.
const csvPath = 'relacao-militares. CEMA.csv';
let csvInicial = '';
if (process.env.EMBUTIR_CSV === '1') {
  try {
    csvInicial = readFileSync(csvPath, 'utf8');
  } catch {
    console.warn(`  aviso: ${csvPath} não encontrado; nada será embutido`);
  }
}
const csvInicialJs = JSON.stringify(csvInicial);

// Each placeholder must appear exactly once, or the build would silently
// substitute into the wrong slot.
for (const token of ['/*@FONTS@*/', '__LAND_D__', '__LAND_JS__', '__LOGIN_IMG__', '__CSV_INICIAL__']) {
  const n = html.split(token).length - 1;
  if (n !== 1) throw new Error(`Expected exactly one ${token} in ${SRC}, found ${n}`);
}

let out = html.replace('/*@FONTS@*/', () => fonts);
for (const token of ['__LAND_D__', '__LAND_JS__']) out = out.replace(token, () => land);
out = out.replace('__LOGIN_IMG__', () => loginImgUri);
out = out.replace('__CSV_INICIAL__', () => csvInicialJs);

// A shipped file that still contains a placeholder is a broken build.
for (const t of ['/*@FONTS@*/', '__LAND_D__', '__LAND_JS__', '__LOGIN_IMG__', '__CSV_INICIAL__']) {
  if (out.includes(t)) throw new Error(`Placeholder ${t} survived the build`);
}

writeFileSync(OUT, out, 'utf8');

// No Vercel, o diretório de saída é "public" e o arquivo precisa se chamar
// index.html. Fora da Vercel, nada disso é criado — evita publicar acidentalmente
// uma build local que tenha EMBUTIR_CSV=1.
if (process.env.VERCEL === '1') {
  mkdirSync('public', { recursive: true });
  copyFileSync(OUT, 'public/index.html');
  console.log('  public     index.html gerado para o deploy');
}

// Parse the shipped <script> before declaring success — a stray brace only
// shows up as a blank page otherwise.
const js = out.slice(out.lastIndexOf('<script>') + 8, out.lastIndexOf('</scr' + 'ipt>'));
const tmp = join(tmpdir(), 'dashboard-militares.syntax-check.js');
writeFileSync(tmp, js, 'utf8');
try {
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
} catch (e) {
  console.error('FAIL — shipped script does not parse:\n' + e.stderr?.toString());
  process.exit(1);
}

const kb = (statSync(OUT).size / 1024).toFixed(0);
console.log(`built ${OUT}  ${kb} KB`);
console.log(`  land path  ${land.length.toLocaleString('en-US')} chars`);
console.log(`  fonts      ${(fonts.length / 1024).toFixed(0)} KB (base64, latin + latin-ext)`);
console.log(`  login img  ${(loginImg.length / 1024).toFixed(0)} KB (base64)`);
console.log(csvInicial
  ? `  csv inicial ${csvInicial.length.toLocaleString('en-US')} chars (${csvPath})`
  : '  csv inicial desligado — use EMBUTIR_CSV=1 para testes locais');
console.log(`  script     parses ✓`);

// The whole point of the build: nothing may reach the network at runtime.
const external = out.match(/(?:src|href)\s*=\s*["'](?!#|data:)[^"']+["']/gi) ?? [];
const remote = external.filter((m) => /https?:|^\s*(?:src|href)\s*=\s*["']\/\//i.test(m));
const fetches = out.match(/\b(?:fetch|XMLHttpRequest|importScripts|EventSource|WebSocket)\s*\(/g) ?? [];
if (remote.length || fetches.length) {
  console.error('\nFAIL — runtime network surface detected:');
  for (const m of [...remote, ...fetches]) console.error('  ' + m);
  process.exit(1);
}
console.log('  network    none (no external src/href, no fetch/XHR/WS) ✓');
