#!/usr/bin/env node
/**
 * ConvertXAI — Auto-Generated API & SDK Documentation Generator
 * Reads `docs/openapi.json` (OpenAPI 3.1.0) and generates:
 *   1. `docs/SDK_REFERENCE.md` — Categorized Markdown SDK + TypeScript/Python/cURL guide
 *   2. `docs/api-reference.html` — Redoc interactive API documentation portal
 *
 * Usage:
 *   node scripts/generate_api_sdk_docs.mjs
 *   node scripts/generate_api_sdk_docs.mjs --check
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const OPENAPI_PATH = path.join(ROOT_DIR, 'docs', 'openapi.json');
const SDK_MD_PATH = path.join(ROOT_DIR, 'docs', 'SDK_REFERENCE.md');
const HTML_PATH = path.join(ROOT_DIR, 'docs', 'api-reference.html');

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

function extractSchemaRef(obj) {
  if (!obj) return null;
  if (obj.$ref) return obj.$ref.split('/').pop();
  if (obj.items?.$ref) return `${obj.items.$ref.split('/').pop()}[]`;
  if (obj.type) return obj.type;
  return null;
}

function getRequestBodySchema(operation) {
  const content = operation.requestBody?.content;
  if (!content) return '-';
  const mime = Object.keys(content)[0];
  if (!mime) return '-';
  const ref = extractSchemaRef(content[mime]?.schema);
  return ref ? `\`${ref}\` (${mime})` : mime;
}

function getSuccessResponse(operation) {
  const responses = operation.responses || {};
  const okCode = ['200', '201', '202', '204'].find((c) => responses[c]);
  if (!okCode) return '-';
  const content = responses[okCode]?.content;
  if (!content) return `${okCode} No Content`;
  const mime = Object.keys(content)[0];
  const ref = extractSchemaRef(content[mime]?.schema);
  return ref ? `${okCode} (\`${ref}\`)` : `${okCode} (${mime})`;
}

function buildSdkMarkdown(spec) {
  const paths = spec.paths || {};
  const schemas = spec.components?.schemas || {};
  const grouped = new Map();
  let operationCount = 0;

  for (const [routePath, pathItem] of Object.entries(paths)) {
    for (const method of HTTP_METHODS) {
      const op = pathItem?.[method];
      if (!op) continue;
      operationCount += 1;
      const tag = op.tags?.[0] || 'General';
      if (!grouped.has(tag)) grouped.set(tag, []);
      grouped.get(tag).push({
        method: method.toUpperCase(),
        path: routePath,
        summary: (op.summary || op.operationId || routePath).replace(/\|/g, '\\|').trim(),
        secured: Boolean(op.security?.length || spec.security?.length),
        requestSchema: getRequestBodySchema(op),
        responseSchema: getSuccessResponse(op),
      });
    }
  }

  const sortedTags = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
  const lines = [
    `# ${spec.info?.title || 'ConvertXAI'} — Auto-Generated API & SDK Reference`,
    '',
    `> Generated automatically from [\`docs/openapi.json\`](./openapi.json) using \`node scripts/generate_api_sdk_docs.mjs\` (OpenAPI **${spec.openapi || '3.1.0'}** · API **v${spec.info?.version || '1.0.0'}**).`,
    '',
    `- **Total Paths:** ${Object.keys(paths).length}`,
    `- **Total Operations:** ${operationCount}`,
    `- **Component Schemas:** ${Object.keys(schemas).length}`,
    `- **Interactive Docs:** Open [\`docs/api-reference.html\`](./api-reference.html) or run \`npx @redocly/cli preview-docs docs/openapi.json\``,
    '',
    '---',
    '',
    '## Quickstart SDK Snippets',
    '',
    '### TypeScript / JavaScript (`@convertxai/shared-types` + `fetch`)',
    '',
    '```ts',
    "import type { User, ProcessingJob } from '@convertxai/shared-types';",
    '',
    "const BASE_URL = 'https://api.convertxai.com';",
    '',
    'export async function createPdfConvertJob(token: string, file: File): Promise<ProcessingJob> {',
    '  const form = new FormData();',
    '  form.append(\'file\', file);',
    '  form.append(\'operation\', \'pdf_to_word\');',
    '',
    '  const res = await fetch(`${BASE_URL}/api/v1/pdf/convert`, {',
    "    method: 'POST',",
    '    headers: { Authorization: `Bearer ${token}` },',
    '    body: form,',
    '  });',
    '  if (!res.ok) throw new Error(`HTTP ${res.status}`);',
    '  return res.json();',
    '}',
    '```',
    '',
    '### Python (`httpx`)',
    '',
    '```python',
    'import httpx',
    '',
    'with httpx.Client(base_url="https://api.convertxai.com", timeout=30.0) as client:',
    '    health = client.get("/health/ready").json()',
    '    gateway = client.get("/api/gateway/status").json()',
    '    print(health["status"], gateway["event_bus"]["published_total"])',
    '```',
    '',
    '---',
    '',
    '## API Endpoints by Domain Tag',
    '',
  ];

  for (const tag of sortedTags) {
    lines.push(`### ${tag}`, '');
    lines.push('| Method | Endpoint | Summary | Request Body | Response |');
    lines.push('|---|---|---|---|---|');
    const ops = grouped.get(tag).sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
    for (const op of ops) {
      lines.push(
        `| \`${op.method}\` | \`${op.path}\` | ${op.summary} | ${op.requestSchema} | ${op.responseSchema} |`,
      );
    }
    lines.push('');
  }

  lines.push('---', '', '## Component Schemas Summary', '');
  lines.push(`Defined in [\`openapi.json\`](./openapi.json): ${Object.keys(schemas).sort().map((s) => `\`${s}\``).join(', ')}`, '');
  return `${lines.join('\n')}\n`;
}

function buildRedocHtml(spec) {
  const title = `${spec.info?.title || 'ConvertXAI'} API Reference (v${spec.info?.version || '1.0.0'})`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" />
  <style>
    body { margin: 0; padding: 0; font-family: Inter, system-ui, sans-serif; }
    .offline-banner { display: none; padding: 24px; max-width: 720px; margin: 40px auto; border: 1px solid #cbd5e1; border-radius: 8px; }
  </style>
</head>
<body>
  <redoc spec-url="./openapi.json" theme='{"colors":{"primary":{"main":"#7c3aed"}}}'></redoc>
  <div id="offline-fallback" class="offline-banner">
    <h2>${title}</h2>
    <p>Redoc interactive viewer requires serving over HTTP(S) alongside <code>./openapi.json</code>.</p>
    <p>See the auto-generated offline SDK reference in <a href="./SDK_REFERENCE.md">SDK_REFERENCE.md</a>.</p>
  </div>
  <script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js" onerror="document.getElementById('offline-fallback').style.display='block'"></script>
</body>
</html>
`;
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const spec = JSON.parse(fs.readFileSync(OPENAPI_PATH, 'utf8'));
  const expectedMd = buildSdkMarkdown(spec);
  const expectedHtml = buildRedocHtml(spec);

  if (checkOnly) {
    const actualMd = fs.existsSync(SDK_MD_PATH) ? fs.readFileSync(SDK_MD_PATH, 'utf8') : '';
    const actualHtml = fs.existsSync(HTML_PATH) ? fs.readFileSync(HTML_PATH, 'utf8') : '';
    if (actualMd !== expectedMd || actualHtml !== expectedHtml) {
      console.error('Generated API SDK docs are out of date. Run: node scripts/generate_api_sdk_docs.mjs');
      process.exit(1);
    }
    console.log('API SDK documentation is up to date with docs/openapi.json.');
    return;
  }

  fs.writeFileSync(SDK_MD_PATH, expectedMd, 'utf8');
  fs.writeFileSync(HTML_PATH, expectedHtml, 'utf8');
  console.log(`Generated ${path.relative(ROOT_DIR, SDK_MD_PATH)} and ${path.relative(ROOT_DIR, HTML_PATH)}`);
}

main();
