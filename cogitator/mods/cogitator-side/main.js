// Throwaway live diagnostics; the real sidebar replaces this file.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { machines, spaces, terminals, agents, theme, checking } from "herdr";

const GLYPHS = ["trooper", "marine", "techpriest", "servoskull", "commissar", "inquisitor", "sister", "brute",
  "hive", "forge", "death", "ice", "ocean", "desert", "gasgiant", "tomb"];
const STATUS = ["working", "orders", "done", "idle"];
const ICONS = "mods/cogitator-side/icons";

export default class CogitatorSide extends View {
  render() {
    const t = theme();
    const colors = t.colors ?? {};
    const amber = colors.blocked ?? "#e8a93a";
    const dim = colors.dim ?? t.foreground;

    const row = (color) => h_flex().gap(4).flex_wrap().children(
      GLYPHS.map((g) => svg(`${ICONS}/glyph/${g}.svg`).size(22).flex_none().text_color(color)),
    );

    const terminalAddresses = terminals().map((x) => x.address);
    const agentAddresses = agents().map((a) => a.address);
    const machineLines = machines().map((m) => {
      const prefix = m.name ? `${m.name}/` : "";
      const mine = (list) => list.filter((a) => (m.name ? a.startsWith(prefix) : !a.includes("/")));
      return `${m.name ?? "local"} [${m.layout}] T: ${mine(terminalAddresses).join(" ") || "-"} A: ${mine(agentAddresses).join(" ") || "-"}`;
    });
    const missing = agentAddresses.filter((a) => !terminalAddresses.includes(a));

    if (!checking()) {
      const n = String(spaces().length);
      if (localStorage.getItem("probe") !== n) localStorage.setItem("probe", n);
    }

    return v_flex().size_full().overflow_hidden().gap(6).p(8).text_color(t.foreground).text_size(11)
      .child(row(t.foreground))
      .child(row(dim))
      .child(row(amber))
      .child(h_flex().gap(4).children(STATUS.map((s) => svg(`${ICONS}/ui/status-${s}.svg`).size(22).flex_none().text_color(t.foreground))))
      .child(div().font_family("Cinzel").font_weight(700).text_size(18).child("HERDR"))
      .child(div().child("Share Tech Mono 0123 [wght]"))
      .child(h_flex().gap(8).items_center()
        .child(div().w(6).h(12).flex_none().font_family("JetBrains Mono").child(div().frames(["▌", " "], 530)))
        .child(div().w(6).h(12).flex_none().child(
          svg(`${ICONS}/ui/status-working.svg`).size(12).text_color(t.foreground).loop("opacity", { from: 0, to: 1, period: 1060 }),
        ))
        .child(div().text_color(dim).child("A hard step? B fade?")))
      .children(machineLines.map((line) => div().child(line)))
      .child(div().text_color(amber).child(`agents missing from terminals: ${missing.join(" ") || "none"}`));
  }
}
