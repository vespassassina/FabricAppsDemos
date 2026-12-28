import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.pdf',
]);
const FORBIDDEN_PATHS = /(?:^|\/)(?:\.env(?:\.[^/]*)?|fabric-config\.json|bindings\.mjs|.*\.(?:pem|pfx|p12|key))$/i;

const SYNTHETIC_TEST_UUID_HEX = new Set([
  '00000000000000000000000000000000',
  '11111111111111111111111111111111',
  '11111111222243338444555555555555',
  '22222222333344448555666666666666',
  '66666666777748888999aaaaaaaaaaaa',
  'bbbbbbbbcccc4ddd8eeeffffffffffff',
]);

const SYNTHETIC_NUMBERED_UUID_RE = /^0000000[0-9a-f]-0000-4000-8000-0000000000[0-9a-f]{2}$/i;
const SYNTHETIC_REPEATED_UUID_RE = /^([1-9a-f])\1{7}-\1{4}-[1-5]\1{3}-[89ab]\1{3}-\1{12}$/i;
const REPORT_PLATFORM_RE = /^reports\/(\d{2})\/[^/]+\.Report\/\.platform$/;

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const WEBAPP_HOST_RE = /[a-z0-9-]+\.webapp\.fabricapps\.net/gi;
const SYNTHETIC_WEBAPP_RE = /^(?:fake-[a-z0-9-]+|-fake-|demo)\.webapp\.fabricapps\.net$/i;
const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z][a-z0-9.-]*\.[a-z]{2,}\b/gi;
const ALLOWED_EMAIL_RE = /@(?:example\.(?:com|org|net)|users\.noreply\.github\.com|fake-demo-\d{2}\.webapp\.fabricapps\.net)$/i;

const FORBIDDEN_PATTERNS = [
  {
    rule: 'capacity-identifier',
    re: new RegExp(`\\b${'swe' + 'f64'}\\b`, 'gi'),
    next: 'Replace live capacity names with generic SKU labels such as F64.',
  },
  {
    rule: 'tenant-domain',
    re: new RegExp(`\\b(?:[a-z0-9.-]*${'onmicro' + 'soft'}\\.com|${'mngenv' + 'mcap'}\\d*)\\b`, 'gi'),
    next: 'Remove tenant domains and UPNs or replace with (account withheld).',
  },
  {
    rule: 'jwt-token',
    re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    next: 'Remove bearer tokens and keep credentials in ignored local state or OS keychain.',
  },
  {
    rule: 'private-key',
    re: new RegExp(`-----BEGIN [A-Z0-9 ]*${'PRIVATE KEY'}-----`, 'g'),
    next: 'Delete private key material immediately and rotate any exposed key.',
  },
  {
    rule: 'secret-token',
    re: new RegExp(`(?:\\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\\b|\\bgithub_pat_[A-Za-z0-9_]{20,}\\b|${'AccountKey'}=[A-Za-z0-9+/=]{16,}|${'SharedAccessSignature'}=sr=)`, 'g'),
    next: 'Remove secret tokens or connection keys before staging.',
  },
];

export function templateLogicalId(code) {
  const hash = createHash('sha1')
    .update(Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex'))
    .update(`https://github.com/vespassassina/FabricAppsDemos/reports/${code}`)
    .digest();
  hash[6] = (hash[6] & 15) | 80;
  hash[8] = (hash[8] & 63) | 128;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function isAllowedUuid(normalizedPath, candidate) {
  const lower = candidate.toLowerCase();
  const reportMatch = REPORT_PLATFORM_RE.exec(normalizedPath);
  if (reportMatch) return lower === templateLogicalId(reportMatch[1]);
  if (normalizedPath.startsWith('tests/')) {
    return (
      SYNTHETIC_TEST_UUID_HEX.has(lower.replace(/-/g, '')) ||
      SYNTHETIC_NUMBERED_UUID_RE.test(lower) ||
      SYNTHETIC_REPEATED_UUID_RE.test(lower)
    );
  }
  return false;
}

export function scanContent(relPath, content) {
  const normalizedPath = relPath.replace(/\\/g, '/');
  const findings = [];

  if (FORBIDDEN_PATHS.test(normalizedPath)) {
    findings.push({
      file: normalizedPath,
      rule: 'forbidden-path',
      match: normalizedPath,
      next: 'Remove local configuration, bindings or key files from the repository.',
    });
  }

  for (const match of content.matchAll(UUID_RE)) {
    const value = match[0];
    if (!isAllowedUuid(normalizedPath, value)) {
      findings.push({
        file: normalizedPath,
        rule: 'non-synthetic-uuid',
        match: value,
        next: 'Replace live workspace, tenant or item GUIDs with withheld markers in docs or synthetic 0000000x-... fixtures in tests.',
      });
    }
  }

  for (const match of content.matchAll(WEBAPP_HOST_RE)) {
    const host = match[0];
    const allowedInTests = normalizedPath.startsWith('tests/') && SYNTHETIC_WEBAPP_RE.test(host);
    if (!allowedInTests) {
      findings.push({
        file: normalizedPath,
        rule: 'live-webapp-host',
        match: host,
        next: 'Replace live .webapp.fabricapps.net hostnames with (hosted URL withheld) in docs or fake-* fixtures in tests.',
      });
    }
  }

  for (const match of content.matchAll(EMAIL_RE)) {
    const email = match[0];
    if (!ALLOWED_EMAIL_RE.test(email)) {
      findings.push({
        file: normalizedPath,
        rule: 'non-synthetic-email',
        match: email,
        next: 'Remove tenant or personal email addresses or use @example.com in synthetic fixtures.',
      });
    }
  }

  for (const { rule, re, next } of FORBIDDEN_PATTERNS) {
    re.lastIndex = 0;
    for (const match of content.matchAll(re)) {
      findings.push({ file: normalizedPath, rule, match: match[0], next });
    }
  }

  return findings;
}

export function listCandidateFiles(repoRoot) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], { cwd: repoRoot, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
  return [...new Set([...tracked, ...untracked])].sort();
}

export function scanRepository(repoRoot) {
  const files = listCandidateFiles(repoRoot);
  const findings = [];

  for (const relPath of files) {
    const normalizedPath = relPath.replace(/\\/g, '/');
    if (FORBIDDEN_PATHS.test(normalizedPath)) {
      findings.push({
        file: normalizedPath,
        rule: 'forbidden-path',
        match: normalizedPath,
        next: 'Remove local configuration, bindings or key files from the repository.',
      });
      continue;
    }
    const ext = extname(normalizedPath).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) continue;

    const absPath = resolve(repoRoot, relPath);
    let stat;
    try {
      stat = statSync(absPath);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (stat.size > MAX_TEXT_BYTES) {
      findings.push({
        file: normalizedPath,
        rule: 'oversized-text-file',
        match: `${stat.size} bytes`,
        next: `Keep tracked text files at or below ${MAX_TEXT_BYTES} bytes before scanning.`,
      });
      continue;
    }

    const content = readFileSync(absPath, 'utf8');
    findings.push(...scanContent(normalizedPath, content));
  }

  return { checkedFiles: files.length, findings };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const repoRoot = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const { checkedFiles, findings } = scanRepository(repoRoot);
  if (findings.length > 0) {
    console.error(`Sanitization gate failed (${findings.length} finding(s) across ${checkedFiles} files):`);
    for (const f of findings.slice(0, 25)) {
      console.error(`  [${f.rule}] ${f.file}: ${f.match} -> ${f.next}`);
    }
    process.exit(1);
  }
  console.log(`Sanitization gate passed: ${checkedFiles} files clean (zero private GUIDs, hosts, capacities, tenant UPNs or secrets).`);
}
