// Legt die Stories dieses Ordners als GitHub-Issues an und nimmt sie ins
// GitHub Project "Project: PaceOn" auf (benötigt die GitHub CLI `gh`).
// Einmalig nötig für den Project-Zugriff: gh auth refresh -s project
//   node stories/import.mjs            Probelauf, ändert nichts
//   node stories/import.mjs --create   legt Labels, Meilensteine und Issues an
// Mehrfaches Ausführen ist gefahrlos: vorhandene Stories werden übersprungen.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = 'Project: PaceOn';
const create = process.argv.includes('--create');
const dir = dirname(fileURLToPath(import.meta.url));
const gh = (args, input) => execFileSync('gh', args, { cwd: dir, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const LABELS = {
  sync: '1d76db', daten: '5319e7', auswertung: '0e8a16', planung: 'fbca04', tech: '6e7781', spike: 'c5def5',
  'prio-1': 'b60205', 'prio-2': 'd93f0b', 'prio-3': 'fef2c0', 'size-S': 'ededed', 'size-M': 'd4d4d4', 'size-L': 'bdbdbd',
};

const stories = readdirSync(dir).filter((f) => /^S\d+.*\.md$/.test(f)).sort().map((file) => {
  const [head, ...rest] = readFileSync(`${dir}/${file}`, 'utf8').split('\n\n');
  const meta = Object.fromEntries(head.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  if (!meta.title || !meta.labels || !meta.milestone) throw new Error(`${file}: Kopfzeilen unvollständig`);
  return { id: file.slice(0, 3), ...meta, labels: meta.labels.split(',').map((l) => l.trim()), body: rest.join('\n\n').trim() };
});

const seen = new Set();
for (const s of stories) {
  for (const [, ref] of s.body.matchAll(/\{\{(S\d+)\}\}/g)) {
    if (!seen.has(ref)) throw new Error(`${s.id}: Verweis auf ${ref} muss auf eine frühere Story zeigen`);
  }
  seen.add(s.id);
}

const { nameWithOwner: repo, visibility } = JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner,visibility']));
console.log(`${create ? 'Import' : 'Probelauf'}: ${stories.length} Stories -> ${repo} (${visibility})\n`);

// Project vor dem ersten Schreibzugriff suchen, damit kein halber Import entsteht.
const owner = repo.split('/')[0];
let project = null;
try {
  const { projects } = JSON.parse(gh(['project', 'list', '--owner', owner, '--limit', '200', '--format', 'json']));
  const hits = projects.filter((p) => p.title.trim().toLowerCase() === PROJECT.toLowerCase());
  if (hits.length === 1) project = hits[0];
  else console.log(`! ${hits.length} offene Projects namens "${PROJECT}" bei ${owner} gefunden, erwartet: 1`);
} catch {
  console.log('! Kein Zugriff auf GitHub Projects. Bitte einmalig ausführen: gh auth refresh -s project');
}
if (project) console.log(`Project: ${project.title} (Nr. ${project.number}) ${project.url}\n`);
else if (create) {
  console.log('Abgebrochen, nichts angelegt.');
  process.exit(1);
}

// Project-Felder, die aus den Labels gefüllt werden (prio-1 -> P0, size-S -> S).
const fieldValues = (s) => ({
  Status: 'Backlog',
  Priority: { 'prio-1': 'P0', 'prio-2': 'P1', 'prio-3': 'P2' }[s.labels.find((l) => l.startsWith('prio-'))],
  Size: s.labels.find((l) => l.startsWith('size-'))?.slice(5),
});
let fields = [];
const inProject = new Set();
if (project) {
  const num = String(project.number);
  fields = JSON.parse(gh(['project', 'field-list', num, '--owner', owner, '--limit', '100', '--format', 'json'])).fields;
  const { items } = JSON.parse(gh(['project', 'item-list', num, '--owner', owner, '--limit', '5000', '--format', 'json']));
  for (const i of items) if (i.content?.url) inProject.add(i.content.url);
  const missing = new Set();
  for (const s of stories) {
    for (const [name, value] of Object.entries(fieldValues(s))) {
      if (!fields.find((f) => f.name === name)?.options?.some((o) => o.name === value)) missing.add(`${name} = ${value}`);
    }
  }
  if (missing.size) {
    console.log(`! Im Project fehlen Feldwerte: ${[...missing].join(', ')}`);
    if (create) process.exit(1);
  }
}

// Bereits enthaltene Issues bleiben unangetastet, damit eigene Änderungen erhalten bleiben.
function addToProject(s) {
  const url = `https://github.com/${repo}/issues/${numbers.get(s.id)}`;
  if (inProject.has(url)) return;
  const item = JSON.parse(gh(['project', 'item-add', String(project.number), '--owner', owner, '--url', url, '--format', 'json'])).id;
  const edits = Object.entries(fieldValues(s)).map(([name, value], i) => {
    const field = fields.find((f) => f.name === name);
    const option = field.options.find((o) => o.name === value).id;
    return `e${i}: updateProjectV2ItemFieldValue(input: {projectId: "${project.id}", itemId: "${item}", fieldId: "${field.id}", value: {singleSelectOptionId: "${option}"}}) { clientMutationId }`;
  });
  gh(['api', 'graphql', '-f', `query=mutation { ${edits.join(' ')} }`]);
}

const numbers = new Map();
for (const issue of JSON.parse(gh(['issue', 'list', '-R', repo, '--state', 'all', '--limit', '5000', '--json', 'number,body']))) {
  const id = issue.body.match(/<!-- paceon-story: (S\d+) -->/)?.[1];
  if (id) numbers.set(id, issue.number);
}
const labels = new Set(JSON.parse(gh(['label', 'list', '-R', repo, '--limit', '1000', '--json', 'name'])).map((l) => l.name));
const milestones = new Set(JSON.parse(gh(['api', `repos/${repo}/milestones?state=all&per_page=100`])).map((m) => m.title));

for (const name of new Set(stories.flatMap((s) => s.labels))) {
  if (labels.has(name)) continue;
  console.log(`+ Label ${name}`);
  if (create) gh(['label', 'create', name, '-R', repo, '--color', LABELS[name] ?? 'ededed']);
}
for (const title of new Set(stories.map((s) => s.milestone))) {
  if (milestones.has(title)) continue;
  console.log(`+ Meilenstein ${title}`);
  if (create) gh(['api', `repos/${repo}/milestones`, '-f', `title=${title}`]);
}
for (const s of stories) {
  if (numbers.has(s.id)) {
    console.log(`= ${s.id} vorhanden (#${numbers.get(s.id)})`);
    if (create) addToProject(s);
    continue;
  }
  console.log(`+ ${s.id} ${s.title} [${s.labels.join(', ')}]`);
  if (!create) continue;
  const body = `${s.body.replace(/\{\{(S\d+)\}\}/g, (_, ref) => `#${numbers.get(ref)}`)}\n\n<!-- paceon-story: ${s.id} -->\n`;
  const url = gh(['issue', 'create', '-R', repo, '--title', s.title, '--milestone', s.milestone, '--body-file', '-', ...s.labels.flatMap((l) => ['--label', l])], body).trim();
  numbers.set(s.id, Number(url.split('/').pop()));
  addToProject(s);
}
console.log(create ? '\nFertig.' : '\nNichts geändert. Zum Anlegen mit --create ausführen.');
