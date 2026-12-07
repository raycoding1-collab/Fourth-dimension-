// Prints "<ActId> <frame>" for each act's style frame (30 fps), mirroring src/timing.ts.
import fs from 'node:fs';
const n = JSON.parse(fs.readFileSync('timing/narration.json', 'utf8'));
const src = fs.readFileSync('src/timing.ts', 'utf8');
const lines = {};
for (const a of n.acts) for (const l of a.lines) lines[l.id] = l;
const c = (id) => lines[id];
for (const a of n.acts) {
	const m = src.match(new RegExp(`${a.id}: \\(c\\) => (.*),`));
	const t = Function('c', `return ${m[1]}`)(c);
	if (!process.env.AT) console.log(a.id, Math.round(t * 30));
}
