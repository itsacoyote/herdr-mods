import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, agents, terminals, machines, panes, home, theme, checking, run, setAgentOrder, layout, settings } from "herdr";
import { sidebarTree, agentOrder, treeStems, pad2, alerts, tabRef, counts, isNarrow, NARROW_PX, homeIcon } from "./model.js";
import { NAME_MAX } from "./name.js";
import { shout } from "./text.js";
import { ROSTER, parseSaved, assignIcons, pruneIcons } from "./assign.js";
import { STATUS, TONES, BLINK_RAIL, tone, blink, amber } from "./status.js";

const GLYPH = "mods/cogitator-side/icons/glyph/";
const UI = "mods/cogitator-side/icons/ui/";
const ICONS_KEY = "icons";
const WIDE_KEY = "wide";
const SIDEBAR_ID = "sidebar";

const AGENT_ROW_H = 30;
const AGENT_INDENT = 34;
const TREE_X = 21;
const TREE_STEP = 24;
const TREE_MID = AGENT_ROW_H / 2;
const ELBOW_W = 8;
const BRACKET = 5;
const BRACKET_INSET = 2;
const COLLAPSED_PX = 44;
const ALERT_LIST_MAX = 3;
const ALERT_BODY = 11;
const FOOTER_H = 36;
const ICON_BTN = 28;
const ICON_BTN_ICON = 12;
const RAIL_COG = 14;
const HEADER_H = 52;
const SECTION_TEXT = 11;
const NAME_TEXT = 14;
const COUNT_TEXT = 12;
const ALERT_TITLE = 12;
const RAIL_W = COLLAPSED_PX;
const RAIL_GAP_H = 8;
const RAIL_WORLD_H = 32;
const RAIL_AGENT_H = 30;
const RAIL_GLYPH = 22;
const GLYPH_CELL_W = 10;
const GLYPH_CELL_H = 14;
const MARKER_TEXT = 13;
const RAIL_HALO = 12;
const RAIL_HALO_INSET = 3;
const ORNAMENT_W = 40;
const ORNAMENT_H = 7;
const LEADER_MIN_PX = 200;
// Higher than the main rows' limit: the indent takes the room from the name.
const HELPER_LEADER_MIN_PX = 240;
const WIDE_DEFAULT_PX = 240;
const WIDE_MAX_PX = 1200;

const findNode = (node, id) => {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
};

// Only a fixed px size is a width; a weight-sized sidebar has none to restore later.
const sidebarPx = () => {
  const px = findNode(layout(), SIDEBAR_ID)?.size?.px;
  return Number.isFinite(px) ? px : null;
};

// FSI...PDI per field: untrusted names must not reorder their neighbours in a one-string tooltip.
const isolate = (text) => `\u2068${text}\u2069`;
const caps = (text) => shout(text, NAME_MAX);
const tooltipOf = (...fields) => fields.map(isolate).join(" · ");
// A helper without a pane has nothing to focus.
const clickCommand = (a) => (a.helper && !a.helper.pane ? "terminal.peek" : "agent.focus");

// Groups are joined by " · "; without a position the name joins the "TAB" group.
const fixedWord = (text) => ({ text, fixed: true });
const tabGroups = ({ position, name }) => {
  const shown = name === null ? [] : [{ text: caps(name), fixed: false }];
  if (position === null) return shown.length ? [[fixedWord("TAB"), ...shown]] : [];
  return [[fixedWord("TAB"), fixedWord(String(position))], ...(shown.length ? [shown] : [])];
};
const tabWords = (ref) => tabGroups(ref).map((group) => group.map((word) => word.text).join(" "));

// The saved value comes from storage, so it is validated before it becomes a width.
const savedWide = () => {
  const px = Number(localStorage.getItem(WIDE_KEY));
  return Number.isFinite(px) && px >= NARROW_PX ? Math.min(px, WIDE_MAX_PX) : WIDE_DEFAULT_PX;
};

export default class CogitatorSide extends View {
  init() {
    this.previous = undefined;
    this.width = undefined;
  }

  // Measured width when a size event has arrived; the layout tree's fixed px before that.
  currentWidth() {
    return this.width ?? sidebarPx();
  }

  syncIcons(tree, spaceList) {
    // Read every render: other windows showing this mod share the stored value.
    const stored = parseSaved(localStorage.getItem(ICONS_KEY));
    // pruneIcons keeps these by reference as the next pass's baseline, so they must be fresh every render.
    const live = { spaces: new Set(spaceList.map((s) => s.id)) };
    const assigned = assignIcons(stored, tree);
    const pruned = pruneIcons(assigned.saved, live, this.previous, machines());
    this.previous = pruned.next;
    if ((assigned.changed || pruned.changed) && !checking()) {
      localStorage.setItem(ICONS_KEY, JSON.stringify(pruned.saved));
    }
    return pruned.saved;
  }

  render() {
    const t = theme();
    const spaceList = spaces();
    const agentList = agents();
    const livePanes = panes();
    const tree = sidebarTree(spaceList, agentList, terminals(), livePanes);
    const saved = this.syncIcons(tree, spaceList);
    setAgentOrder(agentOrder(tree));

    const rawSpaces = new Map(spaceList.map((s) => [s.id, s]));
    const homeFolder = home();
    const world = (id) => svg(`${GLYPH}${homeIcon(rawSpaces.get(id), livePanes, homeFolder) ?? ROSTER.worlds[saved.worlds[id]]}.svg`);

    const agentCount = (n) => (n === 0 ? "no agents" : n === 1 ? "1 agent" : `${n} agents`);

    // aria_selected is documented for list options, not buttons, so the state is also spoken in the label.
    const spaceLabel = (space, members) => `${space.name}, ${agentCount(members.length)}${space.active ? ", active" : ""}`;
    const agentLabel = (a) =>
      `${a.name}, ${STATUS[a.status].word.toLowerCase()}${a.helper ? `, helper of ${a.helper.parent}` : ""}${a.position ? `, tab ${a.position}` : ""}${a.focused ? ", focused" : ""}`;

    const agentTooltip = (a, spaceName) =>
      tooltipOf(caps(a.name), STATUS[a.status].word, ...(a.helper ? [`HELPER OF ${caps(a.helper.parent)}`] : []), caps(spaceName), ...tabWords(tabRef(a.position, a.tabName, a.tabNamed)));

    const measured = this.currentWidth();
    const narrow = measured != null && isNarrow(measured);
    const hoverRaised = (el) => el.hover((s) => s.bg(t.raised));

    const small = (el, color) => el.flex_none().text_size(10).text_color(color);
    const pressable = (el, id, label, action) =>
      el.id(id).role("button").cursor_pointer().accessibility_label(label).on_click(() => action());
    const iconButton = (id, label, icon, [iconW, iconH], action) =>
      hoverRaised(pressable(h_flex().size(ICON_BTN).flex_none().items_center().justify_center().border_1().border_color(t.border), id, label, action))
        .tooltip(label)
        .child(svg(`${UI}${icon}`).w(iconW).h(iconH).flex_none().text_color(t.muted));
    const warn = amber(t);

    const header = () =>
      h_flex().h(HEADER_H).px(14).gap(10).items_center().flex_none()
        .child(svg(`${UI}cog-mark.svg`).size(22).flex_none().text_color(t.muted))
        .child(
          v_flex().flex_1().min_w(0)
            .child(div().font_family("Cinzel").font_weight(700).text_size(19).text_color(TONES.bright).child("HERDR"))
            .child(small(div(), t.muted).child("COGITATOR · M.42")),
        )
        .child(iconButton("header:new-space", "New space", "plus.svg", [ICON_BTN_ICON, ICON_BTN_ICON], () => run("space.new", {})));

    const line = () => div().h(1).bg(t.border);
    const doubleRule = () => v_flex().mx(10).flex_none().child(line()).child(div().h(2)).child(line());

    const sectionRow = () =>
      h_flex().h(40).px(12).gap(10).items_center().flex_none()
        .child(div().flex_none().text_size(SECTION_TEXT).text_color(t.foreground).pl(8).pr(6).py(3).border_1().border_color(t.border).child("SPACES"))
        .child(line().flex_1())
        .child(div().flex_none().text_size(SECTION_TEXT).text_color(t.muted).child(pad2(spaceList.length)));

    const spaceRow = ({ space, agents: members }) =>
      pressable(h_flex().h(32).px(12).gap(10).items_center().flex_none(), `space:${space.id}`, spaceLabel(space, members), () => run("space.select", { id: space.id }))
        .aria_selected(space.active)
        .when(space.active, (el) => el.bg(t.raised))
        .when(!space.active, hoverRaised)
        .child(world(space.id).size(22).flex_none().text_color(t.foreground))
        .child(
          // Separate children: untrusted titles must not affect each other's text direction.
          h_flex().flex_1().min_w(0).gap(6).items_center()
            .child(div().min_w(0).truncate().text_size(NAME_TEXT).text_color(t.foreground).child(caps(space.name)))
            .when(space.machine, (el) => el.child(small(div(), t.muted).min_w(0).truncate().child(space.machine))),
        )
        .child(div().flex_none().text_size(COUNT_TEXT).text_color(t.muted).child(members.length ? pad2(members.length) : "—"));

    const bracket = (top, left) => {
      const el = div().absolute().w(BRACKET).h(BRACKET).border_color(t.accent);
      const vertical = top ? el.top(BRACKET_INSET).border_t_1() : el.bottom(BRACKET_INSET).border_b_1();
      return left ? vertical.left(BRACKET_INSET).border_l_1() : vertical.right(BRACKET_INSET).border_r_1();
    };
    const brackets = () => [true, false].flatMap((top) => [true, false].map((left) => bracket(top, left)));

    const emptyCell = (size) => div().size(size).flex_none();

    const markerCell = (numeral, color, size, outline) => {
      if (!numeral) return emptyCell(size);
      if (numeral.file) return svg(`${GLYPH}${numeral.file}${outline ? "-outline" : ""}.svg`).size(size).flex_none().text_color(color);
      return div().size(size).flex_none().flex().items_center().justify_center().overflow_hidden()
        .text_size(MARKER_TEXT).text_color(color).child(numeral.text);
    };

    const glyphCell = (glyph) =>
      h_flex().w(GLYPH_CELL_W).h(GLYPH_CELL_H).flex_none().items_center().justify_center().child(glyph);

    const agentRow = (a, stems, spaceName) => {
      const depth = a.helper?.depth ?? 0;
      const compact = measured != null && measured < (depth ? HELPER_LEADER_MIN_PX : LEADER_MIN_PX);
      const treeX = (level) => TREE_X + level * TREE_STEP;
      const treeLine = (level, height) => div().absolute().left(treeX(level)).top(0).w(1).h(height).bg(t.border);
      const status = STATUS[a.status];
      const iconColor = tone(status.iconTone, t);
      const mark = glyphCell(
        a.status === "working"
          ? blink(div(), div()).text_color(t.accent)
          : svg(`${UI}${status.icon}`).w(status.size[0]).h(status.size[1]).flex_none().text_color(iconColor),
      );
      return pressable(h_flex().relative().h(AGENT_ROW_H).pl(AGENT_INDENT + depth * TREE_STEP).pr(12).gap(8).items_center().flex_none(), `agent:${a.address}`, agentLabel(a), () => run(clickCommand(a), { terminal: a.address }))
        .aria_selected(a.focused)
        .when(a.focused, (el) => el.bg(t.selected))
        .when(!a.focused, hoverRaised)
        // A deep helper's name can be cut to almost nothing in a narrow wide sidebar.
        .when(a.helper !== null, (el) => el.tooltip(agentTooltip(a, spaceName)))
        .children(stems.slice(0, depth).flatMap((open, level) => (open ? [treeLine(level, AGENT_ROW_H)] : [])))
        .child(treeLine(depth, stems[depth] ? AGENT_ROW_H : TREE_MID))
        .child(div().absolute().left(treeX(depth)).top(TREE_MID).w(ELBOW_W).h(1).bg(t.border))
        .when(a.focused, (el) => el.children(brackets()))
        .child(markerCell(a.numeral, iconColor, 22, a.helper !== null))
        .child(div().min_w(0).truncate().text_size(NAME_TEXT).text_color(tone(status.nameTone, t)).child(caps(a.name)))
        .when(!compact, (el) => el.child(div().flex_1().min_w(8).h(1).border_t_1().border_dashed().border_color(TONES.leader)))
        .when(compact, (el) => el.child(div().flex_1()))
        .child(mark)
        .when(!compact, (el) => el.child(div().flex_none().text_size(12).text_color(tone(status.wordTone, t)).child(status.short)));
    };

    const alertField = (text, color) => div().text_size(ALERT_BODY).text_color(color).min_w(0).truncate().child(text);
    const tabFields = (ref) =>
      tabGroups(ref)
        .flatMap((group, i) => (i ? [fixedWord("·"), ...group] : group))
        .map((word) => (word.fixed ? alertField(word.text, t.muted).flex_none() : alertField(word.text, t.muted)));
    // Separate children: untrusted names must not affect each other's text direction.
    const alertLine = ({ name, space: spaceName, tab, named, position }) =>
      h_flex().gap(6).items_center().min_w(0)
        .child(alertField(caps(name), warn))
        .child(alertField("·", t.muted).flex_none())
        .child(alertField(caps(spaceName), t.muted))
        .children(tabFields(tabRef(position, tab, named)));

    const alertBox = (list) => {
      const asCount = list.length > ALERT_LIST_MAX;
      const label = asCount
        ? `${list.length} AGENTS AWAITING ORDERS`
        : list.map(({ name, space: spaceName, tab, named, position }) => [`${caps(name)} · ${caps(spaceName)}`, tabWords(tabRef(position, tab, named)).join(" · ")].join(" ").trim()).join(". ");
      return v_flex().id("alert").role("status").accessibility_label(`AWAITING ORDERS. ${label}`).mx(10).mb(12).px(11).pt(9).pb(10).gap(6).flex_none().border_1().border_color(warn)
        .child(
          h_flex().gap(8).items_center()
            .child(svg(`${UI}alert-triangle.svg`).w(12).h(11).flex_none().text_color(warn))
            .child(div().flex_none().text_size(ALERT_TITLE).text_color(warn).child("AWAITING ORDERS")),
        )
        .children(asCount ? [alertField(label, warn)] : list.map(alertLine));
    };

    const footer = ({ working, orders }) =>
      h_flex().h(FOOTER_H).px(14).gap(6).items_center().flex_none()
        .child(small(div(), t.muted).child(`${working} WORKING`))
        .child(small(div(), t.muted).child("·"))
        .child(small(div(), orders ? warn : t.muted).child(`${orders} ORDERS`))
        .child(div().flex_1())
        .child(
          iconButton("footer:collapse", "Collapse sidebar", "chevron-left.svg", [10, 12], () => {
            const px = this.currentWidth();
            if (px !== null) localStorage.setItem(WIDE_KEY, String(px));
            run("layout.resize", { id: SIDEBAR_ID, px: COLLAPSED_PX });
          }),
        );

    const railMark = (status, color) => {
      const { railMark: file, railSize } = STATUS[status];
      const glyph = status === "working"
        ? blink(div(), div(), BLINK_RAIL).text_color(t.accent)
        : file && svg(`${UI}${file}`).w(railSize[0]).h(railSize[1]).flex_none().text_color(color);
      if (!glyph) return null;
      return div().absolute().top(RAIL_HALO_INSET).right(RAIL_HALO_INSET).size(RAIL_HALO).flex_none()
        .flex().items_center().justify_center().bg(t.chrome).child(glyph);
    };

    const railWorld = ({ space, agents: members }) =>
      pressable(h_flex().relative().w_full().h(RAIL_WORLD_H).flex_none().items_center().justify_center(), `space:${space.id}`, spaceLabel(space, members), () => run("space.select", { id: space.id }))
        .aria_selected(space.active)
        .when(space.active, (el) => el.bg(t.raised))
        .when(!space.active, hoverRaised)
        .tooltip(tooltipOf(caps(space.name), STATUS[space.status].word))
        .child(world(space.id).size(RAIL_GLYPH).flex_none().text_color(t.foreground));

    const railAgent = (a, spaceName) => {
      const color = tone(STATUS[a.status].iconTone, t);
      const mark = railMark(a.status, color);
      return pressable(h_flex().relative().w_full().h(RAIL_AGENT_H).flex_none().items_center().justify_center(), `agent:${a.address}`, agentLabel(a), () => run(clickCommand(a), { terminal: a.address }))
        .aria_selected(a.focused)
        .when(a.focused, (el) => el.bg(t.selected).children(brackets()))
        .when(!a.focused, hoverRaised)
        .tooltip(agentTooltip(a, spaceName))
        .child(markerCell(a.numeral, color, RAIL_GLYPH, a.helper !== null))
        .when(mark !== null, (el) => el.child(mark));
    };

    const ornament = () =>
      v_flex().w_full().h(RAIL_GAP_H).flex_none().items_center().justify_center()
        .child(svg(`${UI}ornament-rule.svg`).w(ORNAMENT_W).h(ORNAMENT_H).flex_none().text_color(t.border));

    const rail = () =>
      v_flex().w(RAIL_W).size_full().overflow_hidden().text_color(t.foreground)
        .child(
          h_flex().w_full().h(HEADER_H).flex_none().items_center().justify_center()
            .child(iconButton("rail:expand", "Expand sidebar", "cog-mark.svg", [RAIL_COG, RAIL_COG], () => run("layout.resize", { id: SIDEBAR_ID, px: savedWide() }))),
        )
        .child(doubleRule())
        .child(
          v_flex().id("rail-rows").flex_1().min_h(0).overflow_y_scroll().children(
            tree.flatMap((node, i) => [
              ...(i > 0 ? [ornament()] : []),
              railWorld(node),
              ...node.agents.map((a) => railAgent(a, node.space.name)),
            ]),
          ),
        );

    const wide = () => {
      const rows = tree.length
        ? tree.flatMap((node) => {
          const stems = treeStems(node.agents);
          return [spaceRow(node), ...node.agents.map((a, i) => agentRow(a, stems[i], node.space.name))];
        })
        : [div().p(8).text_color(t.dim).child("NO SIGNAL")];
      const blockedList = alerts(tree);
      return v_flex().size_full().overflow_hidden().text_color(t.foreground).text_size(13)
        .child(header()).child(doubleRule()).child(sectionRow())
        .child(v_flex().id("rows").flex_1().min_h(0).overflow_y_scroll().children(rows))
        .when(blockedList.length > 0, (el) => el.child(alertBox(blockedList)))
        .child(doubleRule())
        .child(footer(counts(tree)));
    };

    return div().id("root").size_full().on_size_change((size, cx) => {
      const width = Math.round(size.width / (settings().zoom || 1));
      if (width === this.width) return;
      this.width = width;
      cx.notify();
    }).child(narrow ? rail() : wide());
  }

  async close() {
    await localStorage.flush();
  }
}
