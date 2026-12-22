import { View, div, svg } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, agents, panes, theme, run } from "herdr";
import { tone } from "./status.js";
import { tabView, tabName, labelOf } from "./tabs.js";

const UI = "mods/cogitator-tabs/icons/ui/";
const GLYPH = "mods/cogitator-tabs/icons/glyph/";
const CHAMFER_SVG = "mods/cogitator-tabs/chamfer.svg";

const BAR_H = 30;
// The bar's 1 px bottom border takes one of its 30 px.
const CONTENT_H = BAR_H - 1;
const BAR_PAD_L = 8;
const TAB_GAP = 2;
const TAB_PAD_L = 14;
const TAB_PAD_R = 20;
const MARKER_PX = 16;
const MARKER_TEXT = 11;
const NAME_TEXT = 11;
const GLYPH_CELL_W = 10;
const GLYPH_CELL_H = 14;
const GLYPH_GAP = 9;
const SPACE_GAP = 8;
const ACTIVE_LINE_H = 2;
const CHAMFER_PX = 9;
const NEW_BTN = 30;
const NEW_ICON = 12;
const SPACE_TEXT = 11;
const SPACE_PAD_R = 14;
const ORNAMENT_W = 40;
const ORNAMENT_H = 7;

export default class CogitatorTabs extends View {
  init() {
    this.scroll = ScrollHandle.new();
    this.activeId = undefined;
  }

  render() {
    const t = theme();
    const space = spaces().find((s) => s.active);
    const color = (name) => tone(name, t);

    const agentList = agents();
    const paneList = panes();
    const tabs = space?.tabs ?? [];
    const activeIndex = tabs.findIndex((tab) => tab.active);
    const activeId = tabs[activeIndex]?.id;
    if (activeId !== this.activeId) {
      this.activeId = activeId;
      if (activeIndex >= 0) this.scroll.scroll_to_item(activeIndex);
    }

    const glyphCell = ({ icon, size: [w, h], tone }) =>
      h_flex().w(GLYPH_CELL_W).h(GLYPH_CELL_H).flex_none().items_center().justify_center()
        .child(svg(`${UI}${icon}`).w(w).h(h).flex_none().text_color(color(tone)));

    const markerCell = (marker) =>
      h_flex().w(MARKER_PX).h(MARKER_PX).flex_none().items_center().justify_center().overflow_hidden()
        .when(Boolean(marker?.file), (el) => el.child(svg(`${GLYPH}${marker.file}.svg`).size(MARKER_PX).flex_none()))
        .when(Boolean(marker?.text), (el) => el.child(div().text_size(MARKER_TEXT).whitespace_nowrap().child(marker.text)));

    const tabEl = (tab, i) => {
      const view = tabView(tab, tabName(tab, agentList, paneList));
      const fill = view.fill && t[view.fill];
      return h_flex()
        .id(`tab:${tab.id}`)
        .role("tab").aria_selected(tab.active).set_position(i + 1, tabs.length)
        .relative().h(CONTENT_H).flex_none().items_center().gap(GLYPH_GAP).pl(TAB_PAD_L).pr(TAB_PAD_R).cursor_pointer()
        .text_color(color(view.textTone))
        .when(Boolean(view.tooltip), (el) => el.tooltip(view.tooltip))
        .accessibility_label(view.ariaLabel)
        .on_click(() => run("tab.select", { id: tab.id }))
        .when(Boolean(fill), (el) => el.bg(fill))
        .when(!fill && tab.status === "blocked", (el) => el.hover((s) => s.bg(t.raised)))
        .when(!fill && tab.status !== "blocked", (el) => el.hover((s) => s.bg(t.raised).text_color(t.foreground)))
        .child(markerCell(view.marker))
        .when(Boolean(view.name), (el) => el.child(div().text_size(NAME_TEXT).whitespace_nowrap().child(view.name)))
        .when(Boolean(view.glyph), (el) => el.child(glyphCell(view.glyph)))
        .when(tab.active, (el) => el.child(div().absolute().bottom(0).left(0).right(0).h(ACTIVE_LINE_H).bg(color(view.lineTone))))
        .child(svg(CHAMFER_SVG).absolute().top(0).right(0).size(CHAMFER_PX).text_color(t.chrome));
    };

    const newButton = () =>
      h_flex().id("tabs:new").role("button").w(NEW_BTN).h(CONTENT_H).flex_none().items_center().justify_center().cursor_pointer()
        .hover((s) => s.bg(t.raised))
        .tooltip("New tab")
        .accessibility_label("New tab")
        .on_click(() => run("tab.new", {}))
        .child(svg(`${UI}plus.svg`).size(NEW_ICON).text_color(t.muted));

    const spaceName = () =>
      h_flex().flex_none().items_center().gap(SPACE_GAP).pr(SPACE_PAD_R)
        .child(svg(`${UI}ornament-rule.svg`).w(ORNAMENT_W).h(ORNAMENT_H).flex_none().text_color(t.border))
        .child(div().text_size(SPACE_TEXT).text_color(t.muted).whitespace_nowrap().child(labelOf(space.name)));

    return h_flex().size_full().pl(BAR_PAD_L).items_center().bg(t.chrome).text_color(t.foreground).border_b_1().border_color(t.border)
      .child(
        h_flex().id("tab-scroll").role("tab_list").accessibility_label("Tabs").min_w(0).h(CONTENT_H).items_center().gap(TAB_GAP)
          .overflow_x_scroll().track_scroll(this.scroll)
          .on_size_change((_size, cx) => {
            if (activeIndex < 0) return;
            this.scroll.scroll_to_item(activeIndex);
            cx.notify();
          })
          .children(tabs.map(tabEl)),
      )
      .child(newButton())
      .child(div().flex_1())
      .children(space ? [spaceName()] : []);
  }
}
