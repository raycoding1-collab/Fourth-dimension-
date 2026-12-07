// Typesets every equation in the film with TeX and writes them as SVG
// path trees (src/generated/equations.json).
//
// Why MathJax and not KaTeX: KaTeX renders HTML + web fonts, so there are
// no paths to animate stroke by stroke. MathJax's SVG output typesets the
// same TeX (true stacked fractions, real radicals, raised exponents) as
// glyph outlines, which we can draw on and light term by term.
//
// Terms are tagged in the TeX with \class{t-name}{...}; the React side
// lights up a term by name as the narrator says it.
import {mathjax} from 'mathjax-full/js/mathjax.js';
import {TeX} from 'mathjax-full/js/input/tex.js';
import {SVG} from 'mathjax-full/js/output/svg.js';
import {liteAdaptor} from 'mathjax-full/js/adaptors/liteAdaptor.js';
import {RegisterHTMLHandler} from 'mathjax-full/js/handlers/html.js';
import {AllPackages} from 'mathjax-full/js/input/tex/AllPackages.js';
import fs from 'node:fs';

const EQUATIONS = {
	// Act 5: time elapsed on the moving clock
	dilation: String.raw`\class{t-tau}{\Delta\tau} \class{t-eq}{=} \class{t-dt}{\Delta t}\,\class{t-root}{\sqrt{1 - \dfrac{v^{2}}{c^{2}}}}`,
	// Act 5: the minus-sign reveal
	pythagoras: String.raw`\class{t-a}{a^{2}} \class{t-plus}{+} \class{t-b}{b^{2}} \class{t-eq}{=} \class{t-c}{c^{2}}`,
	pythagorasFlipped: String.raw`\class{t-c}{c^{2}} \class{t-eq}{=} \class{t-a}{a^{2}} \class{t-plus}{+} \class{t-b}{b^{2}}`,
	interval: String.raw`\class{t-s}{(\Delta s)^{2}} \class{t-eq}{=} \class{t-ct}{(c\,\Delta t)^{2}} \class{t-minus}{-} \class{t-x}{(\Delta x)^{2}}`,
	arrow: String.raw`\longrightarrow`,
};

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document('', {
	InputJax: new TeX({packages: AllPackages}),
	OutputJax: new SVG({fontCache: 'none'}),
});

let leafIndex = 0;
const walk = (node, cls) => {
	const kind = adaptor.kind(node);
	if (kind === '#text' || kind === '#comment') return null;
	const attrs = {};
	for (const a of adaptor.allAttributes(node)) attrs[a.name] = a.value;
	const own = (attrs.class || '').split(/\s+/).find((c) => c.startsWith('t-'));
	const term = own ?? cls;
	const out = {tag: kind, attrs: {}, children: []};
	for (const k of ['d', 'transform', 'x', 'y', 'width', 'height', 'viewBox', 'data-c']) {
		if (attrs[k] !== undefined) out.attrs[k] = attrs[k];
	}
	if (kind === 'path' || kind === 'rect') {
		out.term = term ?? null;
		out.i = leafIndex++;
		return out;
	}
	if (own) out.term = own;
	for (const c of adaptor.childNodes(node)) {
		const w = walk(c, term);
		if (w) out.children.push(w);
	}
	return out;
};

const result = {};
for (const [id, tex] of Object.entries(EQUATIONS)) {
	leafIndex = 0;
	const container = doc.convert(tex, {display: true});
	const svg = adaptor.firstChild(container);
	const width = parseFloat(adaptor.getAttribute(svg, 'width'));
	const height = parseFloat(adaptor.getAttribute(svg, 'height'));
	const valign = parseFloat((adaptor.getAttribute(svg, 'style') || '').replace(/.*vertical-align:\s*([-\d.]+)ex.*/, '$1')) || 0;
	const tree = walk(svg, null);
	result[id] = {tex, widthEx: width, heightEx: height, valignEx: valign, viewBox: adaptor.getAttribute(svg, 'viewBox'), leaves: leafIndex, tree};
}
fs.mkdirSync('src/generated', {recursive: true});
fs.writeFileSync('src/generated/equations.json', JSON.stringify(result));
console.log(Object.entries(result).map(([k, v]) => `${k}: ${v.leaves} strokes, ${v.widthEx.toFixed(2)}ex`).join('\n'));
