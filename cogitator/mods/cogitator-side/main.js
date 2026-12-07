import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, agents, terminals, machines, theme, checking, run, setAgentOrder } from "herdr";
import { sidebarTree, agentOrder, pad2 } from "./model.js";
import { ROSTER, parseSaved, assignIcons, pruneIcons } from "./assign.js";
import { STATUS, tone, blink } from "./status.js";

const GLYPH = "mods/cogitator-side/icons/glyph/";
const UI = "mods/cogitator-side/icons/ui/";
const ICONS_KEY = "icons";

export default class CogitatorSide extends View {
  init() {
    this.saved = parseSaved(localStorage.getItem(ICONS_KEY));
    this.previous = undefined;
    this.dirty = false;
  }

  syncIcons(tree) {
    const spaceList = spaces();
    const agentList = agents();
    // pruneIcons keeps these by reference as the next pass's baseline, so they must be fresh every render.
    const live = {
      spaces: new Set(spaceList.map((s) => s.id)),
      terminals: new Set(terminals().map((t) => t.address)),
      agents: new Set(agentList.map((a) => a.address)),
    };
    const assigned = assignIcons(this.saved, tree);
    const pruned = pruneIcons(assigned.saved, live, this.previous, machines());
    this.saved = pruned.saved;
    this.previous = pruned.next;
    // Stays set across checking() renders so assignments made then are written once checking ends.
    this.dirty = this.dirty || assigned.changed || pruned.changed;
    if (this.dirty && !checking()) {
      localStorage.setItem(ICONS_KEY, JSON.stringify(this.saved));
      this.dirty = false;
    }
  }

  render() {
    const t = theme();
    const tree = sidebarTree(spaces(), agents());
    this.syncIcons(tree);
    setAgentOrder(agentOrder(tree));

    const world = (id) => svg(`${GLYPH}${ROSTER.worlds[this.saved.worlds[id]]}.svg`);
    const unit = (address) => svg(`${GLYPH}${ROSTER.units[this.saved.units[address].unit]}.svg`);

    const spaceRow = ({ space, agents: members }) =>
      h_flex().id(`space:${space.id}`).h(32).px(8).gap(8).items_center().flex_none()
        .when(space.active, (el) => el.bg(t.colors.raised))
        .cursor_pointer()
        .accessibility_label(`${space.name}, ${members.length} agents`)
        .on_click(() => run("space.select", { id: space.id }))
        .child(world(space.id).size(22).flex_none().text_color(t.foreground))
        .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(space.name.toUpperCase()))
        .child(div().flex_none().text_color(t.colors.muted).child(members.length ? pad2(members.length) : "—"));

    const agentRow = (a) => {
      const status = STATUS[a.status];
      const mark = a.status === "working"
        ? blink(div(), div()).text_color(tone(status.iconTone, t))
        : svg(`${UI}${status.icon}`).size(12).flex_none().text_color(tone(status.iconTone, t));
      return h_flex().id(`agent:${a.address}`).h(30).pl(34).pr(8).gap(8).items_center().flex_none()
        .when(a.focused, (el) => el.bg(t.colors.selected))
        .cursor_pointer()
        .accessibility_label(`${a.name}, ${status.word.toLowerCase()}`)
        .on_click(() => run("agent.focus", { terminal: a.address }))
        .child(unit(a.address).size(22).flex_none().text_color(tone(status.iconTone, t)))
        .child(div().flex_1().min_w(0).truncate().text_color(tone(status.nameTone, t)).child(a.name))
        .child(mark)
        .child(div().flex_none().text_color(tone(status.wordTone, t)).child(status.word));
    };

    const root = v_flex().size_full().overflow_hidden().text_color(t.foreground).text_size(13);
    if (!tree.length) return root.child(div().p(8).text_color(t.colors.dim).child("NO SIGNAL"));
    return root.children(tree.flatMap((node) => [spaceRow(node), ...node.agents.map(agentRow)]));
  }

  async close() {
    await localStorage.flush();
  }
}
