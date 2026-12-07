import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, theme, run } from "herdr";
import { tone } from "./status.js";
import { tabView, labelOf } from "./tabs.js";

const UI = "mods/cogitator-tabs/icons/ui/";
const CHAMFER_SVG = "mods/cogitator-tabs/chamfer.svg";

const BAR_H = 30;
const TAB_GAP = 2;
const TAB_PAD_L = 14;
const TAB_PAD_R = 20;
const TAB_TEXT = 13;
const GLYPH_PX = 12;
const GLYPH_GAP = 8;
const SPACE_GAP = 8;
const TOP_LINE_H = 2;
const CHAMFER_PX = 9;
const NEW_BTN = 30;
const NEW_ICON = 12;
const SPACE_TEXT = 11;
const SPACE_PAD_R = 14;
const ORNAMENT_W = 40;
const ORNAMENT_H = 7;

export default class CogitatorTabs extends View {
  render() {
    const t = theme();
    const space = spaces().find((s) => s.active);
    const color = (name) => tone(name, t);

    const tabEl = (tab) => {
      const view = tabView(tab);
      const fill = view.fill && t[view.fill];
      const label = div().text_size(TAB_TEXT).whitespace_nowrap().child(view.label);
      const el = h_flex()
        .id(`tab:${tab.id}`)
        .relative().h(BAR_H).flex_none().items_center().gap(GLYPH_GAP).pl(TAB_PAD_L).pr(TAB_PAD_R).cursor_pointer()
        .text_color(color(view.textTone))
        .accessibility_label(view.ariaLabel)
        .on_click(() => run("tab.select", { id: tab.id }))
        .child(label);
      if (fill) el.bg(fill);
      else if (tab.status === "blocked") el.hover((s) => s.bg(t.raised));
      else el.hover((s) => s.bg(t.raised).text_color(t.foreground));
      if (view.glyph) el.child(svg(`${UI}${view.glyph.icon}`).size(GLYPH_PX).flex_none().text_color(color(view.glyph.tone)));
      if (tab.active) el.child(div().absolute().top(0).left(0).right(CHAMFER_PX).h(TOP_LINE_H).bg(color(view.lineTone)));
      el.child(svg(CHAMFER_SVG).absolute().top(0).right(0).size(CHAMFER_PX).text_color(t.chrome));
      return el;
    };

    const newButton = () =>
      h_flex().id("tabs:new").size(NEW_BTN).flex_none().items_center().justify_center().cursor_pointer()
        .accessibility_label("New tab")
        .on_click(() => run("tab.new", {}))
        .child(svg(`${UI}plus.svg`).size(NEW_ICON).text_color(t.muted));

    const spaceName = () =>
      h_flex().flex_none().items_center().gap(SPACE_GAP).pr(SPACE_PAD_R)
        .child(svg(`${UI}ornament-rule.svg`).w(ORNAMENT_W).h(ORNAMENT_H).flex_none().text_color(t.border))
        .child(div().text_size(SPACE_TEXT).text_color(t.muted).whitespace_nowrap().child(labelOf(space.name)));

    return h_flex().size_full().items_center().bg(t.chrome).text_color(t.foreground)
      .child(
        h_flex().min_w(0).h(BAR_H).items_center().gap(TAB_GAP).overflow_hidden()
          .children((space?.tabs ?? []).map(tabEl)),
      )
      .child(newButton())
      .child(div().flex_1())
      .children(space ? [spaceName()] : []);
  }
}
