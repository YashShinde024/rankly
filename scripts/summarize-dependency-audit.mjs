// Summarize npm audit JSON captured from the full and --omit=dev trees.
import fs from 'node:fs';
const audit = JSON.parse(fs.readFileSync('docs/dependency-audit-2026-12-21.json', 'utf8').replace(/^\uFEFF/, ''));
const production = JSON.parse(fs.readFileSync('docs/dependency-audit-production-2026-12-21.json', 'utf8').replace(/^\uFEFF/, ''));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const lines = ['# Dependency audit inventory', '', 'Captured December 21, 2026. These are npm audit findings, not completed reachability determinations. Production means present in the `--omit=dev` audit; it does not prove that a vulnerable code path is reachable. Consult the raw JSON for advisory descriptions, ranges and fix metadata. All findings remain open pending individual applicability and compatibility review.', '', '| Package and installed versions | Severity | Dependency | Tree | Advisory or flagged dependency | npm fix indication |', '| --- | --- | --- | --- | --- | --- |'];
for (const [name, v] of Object.entries(audit.vulnerabilities)) {
  const versions = [...new Set(Object.entries(lock.packages).filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`)).map(([, p]) => p.version))].join(', ');
  const via = v.via.map(x => typeof x === 'string' ? `via ${x}` : `[${x.url.split('/').pop()}](${x.url})`).join(', ');
  const fix = v.fixAvailable === true ? 'Available according to npm; version and compatibility require review' : v.fixAvailable ? `npm suggests ${v.fixAvailable.name}@${v.fixAvailable.version}${v.fixAvailable.isSemVerMajor ? ' (major change)' : ''}` : 'None reported';
  lines.push(`| ${name} ${versions} | ${v.severity} | ${v.isDirect ? 'direct' : 'transitive'} | ${production.vulnerabilities[name] ? 'production' : 'development'} | ${via} | ${fix} |`);
}
fs.writeFileSync('docs/dependency-audit-inventory.md', lines.join('\n') + '\n');
