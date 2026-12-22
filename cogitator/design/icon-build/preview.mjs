import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const GLYPH_DIR = here("../../mods/cogitator-side/icons/glyph/");
const OUT = here("../../mods/cogitator-side/preview.svg");

const C = {
  chrome: "#0c150e", ground: "#0a0f0a", raised: "#142318", selected: "#1a2e1f", border: "#2a4730", leader: "#3f6d46",
  text: "#9fe8a0", bright: "#c8f7c4", accent: "#7ef07a", muted: "#7fbd83", dim: "#70a874", amber: "#e8a93a",
};

const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const frame = (x, y, w, h, stroke, sw) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
const line = (d, stroke, extra = "") => `<path d="${d}" stroke="${stroke}" stroke-width="0.6"${extra} fill="none"/>`;
const dotted = (d) => line(d, C.leader, ' stroke-dasharray="1.2 1.2"');
const bar = (x, y, w, fill) => rect(x, y, w, 2.2, fill);
const strokeIcon = (x, y, w, h, viewBox, sw, color, body) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="square" color="${color}">${body}</svg>`;

const COG = "M11 3.8L12.38 2.31L13.72 2.63L14.27 4.58L15.23 5.18L17.22 4.78L18.12 5.83L17.42 7.73L17.85 8.78L19.69 9.62L19.8 11L18.11 12.13L17.85 13.22L18.84 15L18.12 16.17L16.09 16.09L15.23 16.82L15 18.84L13.72 19.37L12.13 18.11L11 18.2L9.62 19.69L8.28 19.37L7.73 17.42L6.77 16.82L4.78 17.22L3.88 16.17L4.58 14.27L4.15 13.22L2.31 12.38L2.2 11L3.89 9.87L4.15 8.78L3.16 7L3.88 5.83L5.91 5.91L6.77 5.18L7 3.16L8.28 2.63L9.87 3.89Z";
const cog = strokeIcon(4, 5, 15, 15, "0 0 22 22", 1.1, C.text, `<path d="${COG}"/><circle cx="11" cy="11" r="3"/><path d="M11 6V8M11 14V16M6 11H8M14 11H16"/>`);
const plus = (x, y, size, color) => strokeIcon(x, y, size, size, "0 0 12 12", 1.5, color, '<path d="M6 1.5V10.5M1.5 6H10.5"/>');

// The four status marks, each drawn at its own size.
const mark = {
  working: (x, y, color) => rect(x, y + 0.5, 2, 4, color),
  blocked: (x, y, color) => strokeIcon(x, y, 3.5, 5.7, "0 0 8 13", 1.5, color, '<path d="M4 1.5V8"/><path d="M4 11V11.5"/>'),
  done: (x, y, color) => strokeIcon(x, y, 4.2, 5, "0 0 10 12", 1.5, color, '<path d="M1.2 6.4L4 9.2L9 2.6"/>'),
  idle: (x, y, color) => rect(x, y + 1.5, 1, 1, color),
};

export function previewSvg() {
  let uses = 0;
  // Embeds a glyph file's own content; ids get a per-use suffix so repeated glyphs keep their own mask.
  const glyph = (name, x, y, size, color) => {
    const source = readFileSync(`${GLYPH_DIR}${name}.svg`, "utf8");
    const inner = source.match(/^<svg[^>]*>(.*)<\/svg>\s*$/s)?.[1];
    if (inner === undefined) throw new Error(`${name}.svg is not a single svg element`);
    uses += 1;
    const body = inner.replaceAll(`cgm-${name}`, `cgm-${name}-${uses}`);
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" color="${color}">${body}</svg>`;
  };

  const space = (top, name, active, count) => [
    active ? rect(0, top, 78, 11, C.raised) : "",
    glyph(name, 3, top + 1, 9, C.text),
    bar(15, top + 4.4, name === "holyterra" ? 26 : 22, C.text),
    count ? rect(67, top + 4.4, 7, 2.2, C.accent) : rect(70, top + 5, 4, 1, C.dim),
  ].join("");

  const agent = (top, number, tone, status, wordColor, last, selected, helper) => {
    const mid = top + 5.5;
    // One level in puts the helper's tree line under the centre of its parent's Marker, as in the sidebar.
    const indent = helper ? 9.5 : 0;
    return [
      selected ? rect(0, top, 78, 11, C.selected) : "",
      selected ? `<path d="M1 ${top + 3.5}V${top + 1}H3.5M74.5 ${top + 1}H77V${top + 3.5}M1 ${top + 7.5}V${top + 10}H3.5M74.5 ${top + 10}H77V${top + 7.5}" stroke="${C.accent}" stroke-width="0.7" fill="none"/>` : "",
      line(`M${6 + indent} ${top}V${last ? mid : top + 11}`, C.border),
      line(`M${6 + indent} ${mid}H${10 + indent}`, C.border),
      glyph(`marker${number}${helper ? "-outline" : ""}`, 11 + indent, top + 1, 9, tone),
      bar(23 + indent, top + 4.4, helper ? 17 : 24, tone),
      dotted(`M${helper ? 51.5 : 49} ${mid}H61`),
      mark[status](status === "working" ? 64.5 : status === "blocked" ? 63.5 : status === "done" ? 63 : 65, top + (status === "working" ? 3.5 : status === "blocked" ? 1 : status === "done" ? 2.4 : 3.5), tone),
      bar(68.5, top + 4.4, 6, wordColor),
    ].join("");
  };

  const sidebar = [
    cog,
    rect(23, 7, 27, 5, C.text),
    rect(23, 15.5, 21, 2.2, C.muted),
    frame(62, 6.5, 11, 11, C.border, 0.6),
    plus(64.5, 9, 6, C.text),
    line("M4 25H74", C.border),
    line("M4 27H74", C.border),
    frame(4, 31, 16, 7, C.border, 0.6),
    rect(7, 33.4, 10, 2.2, C.text),
    line("M22 34.5H64", C.leader),
    rect(67, 33.4, 7, 2.2, C.muted),

    space(41, "holyterra", true, true),
    agent(52, 1, C.bright, "working", C.accent, false, true),
    agent(63, 2, C.amber, "blocked", C.amber, false, false),
    agent(74, 3, C.dim, "idle", C.dim, true, false),
    space(85, "sacredmars", false, true),
    agent(96, 1, C.text, "done", C.muted, true, false),
    agent(107, 1, C.text, "working", C.accent, true, false, true),
    space(120, "forgeworld", false, true),
    agent(131, 1, C.dim, "idle", C.dim, true, false),

    frame(4, 150, 70, 21, C.amber, 0.7),
    strokeIcon(7, 153, 7, 7, "0 0 12 11", 1, C.amber, '<path d="M6 1.2L11 10H1Z"/><path d="M6 4.4V6.8M6 8.2V8.4"/>'),
    rect(17, 155.4, 36, 2.2, C.amber),
    rect(8, 164, 20, 2.2, C.text),
    rect(31, 164.6, 1, 1, C.dim),
    rect(35, 164, 14, 2.2, C.text),
    rect(52, 164, 6, 2.2, C.dim),
    rect(61, 164, 9, 2.2, C.text),
    line("M4 180H74", C.border),
    line("M4 182H74", C.border),
    bar(5, 189.4, 17, C.muted),
    rect(25, 190, 1, 1, C.dim),
    bar(29, 189.4, 14, C.amber),
    frame(62, 185, 11, 11, C.border, 0.6),
    strokeIcon(65, 187.5, 5, 6, "0 0 10 12", 1.5, C.text, '<path d="M7.5 1.5L3 6L7.5 10.5"/>'),
  ];

  const tab = (x, number, tone, status, active) => {
    const accent = status === "blocked" ? C.amber : C.accent;
    return [
      active ? rect(x, 0, 38, 16.4, C.selected) : "",
      active ? rect(x, 15.4, 38, 1, accent) : "",
      glyph(`marker${number}`, x + 4, 3.7, 9, tone),
      bar(x + 15, 6.9, 9, tone),
      status ? mark[status](x + 28, 5.2, tone) : "",
    ].join("");
  };

  const tabBar = [
    tab(83, 1, C.muted, "idle", false),
    tab(123, 2, C.bright, "working", true),
    tab(163, 3, C.amber, "blocked", false),
    tab(203, 4, C.muted, "done", false),
    tab(243, 5, C.muted, null, false),
    plus(284, 5.5, 6, C.text),
    bar(296, 6.9, 18, C.muted),
  ];

  const pane = [
    rect(81, 19, 237, 179, C.ground),
    frame(81, 19, 237, 179, C.accent, 0.7),
    bar(86, 23, 22, C.text),
    bar(112, 23, 64, C.dim),
    line("M81 29H318", C.border),
    bar(87, 35, 6, "#5fd35f"), bar(96, 35, 40, C.text),
    bar(87, 42, 70, "#679a6a"),
    bar(87, 49, 14, "#5fc8b8"), bar(104, 49, 52, C.text), bar(159, 49, 30, "#679a6a"),
    bar(87, 56, 96, C.text),
    bar(87, 63, 62, C.text), bar(152, 63, 18, "#d8c35a"),
    bar(87, 77, 6, "#5fd35f"), bar(96, 77, 30, C.text), bar(129, 77, 24, "#5fa8c8"),
    bar(87, 84, 120, "#679a6a"),
    bar(87, 91, 88, "#679a6a"),
    bar(87, 98, 74, C.text), bar(164, 98, 20, "#5fc8b8"),
    bar(87, 112, 6, "#5fd35f"), bar(96, 112, 22, C.text),
    rect(121, 111, 3, 4.5, C.accent),
  ];

  const frameLines = [line("M78.3 0V200", C.border), line("M79 16.7H320", C.border)];

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">',
    rect(0, 0, 320, 200, C.chrome),
    ...sidebar,
    ...frameLines,
    ...tabBar,
    ...pane,
    "</svg>",
  ].join("");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(OUT, previewSvg());
}
