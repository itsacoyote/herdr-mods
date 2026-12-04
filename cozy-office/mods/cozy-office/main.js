// Cozy office: every Herdr agent is a person in the office, placed from agents() by status.
// props().role: the office block by default, "strip" keeps the PiP window open, "pip" is that window
// overlay (pip.js).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { officeView, pipOn, setPip, appearance, lookCommand } from "./office-view.js";
import { demoModel, demoFocus } from "./demo.js";
import { bubbleText, officeState, pruneMarks, scanPlan } from "./model.js";
import { initialState, observe, takeRunnable, finish, resultFor, wakeDelay, SCAN_TIMEOUT_MS } from "./status.js";
import { ownsQueue, parseScanLine, scanArgs, foregroundOf } from "./scan.js";
import {
  pipSize, setPipSize, stepSize, dragCanvas, cornerRect, handKeys, keysFor, takeKeys, handLook, takeLook,
  pipPlace, setPipPlace, pipWindowKey, pipArea, windowBox, fitSize, clampPlace, defaultPlace, snapPlace, samePlace,
  showPlace, anchoredResize, halfOf,
  originOf, boxFor, pipBeat, pipGone, markPipOpened, pipWindowTimes, PIP_ALIVE_MS, PIP_EDGE, PIP_SETTLE_MS,
} from "./pip.js";
import { run, settings, panes, agents, terminals, focused, nextCommand, props, shared, setShared, openOverlay, closeOverlay, layout, exec, appHome, window as herdrWindow, checking } from "herdr";
import { visibleEvery } from "./guard.js";
import { shouldReopenPip } from "./pipgrace.js";

const INK_TONES = {
  light: {
    surface: "#FFF6E6", line: "#E3D2B8", rule: "#EADBC4",
    t1: "#3B2E2A", t2: "#5E4C42", t3: "#8A7868", amberInk: "#D9805F",
  },
  dark: {
    surface: "#302D40", line: "#49445E", rule: "#3A3650",
    t1: "#F1E8DA", t2: "#D8CFC2", t3: "#A9A2B8", amberInk: "#E5B54F",
  },
};
// Every INK lookup reads the theme shown now, so the legend and focus ring follow light and dark.
const INK = new Proxy({}, { get: (_target, key) => INK_TONES[appearance()][key] });
// cozy-office.<command> names the PiP answers (keys.json can bind them); the arrows are also ⌥ + arrow.
const PIP_COMMANDS = {
  pip_left: ["move", "left"], pip_right: ["move", "right"], pip_up: ["move", "up"], pip_down: ["move", "down"],
  pip_grow: ["size", 1], pip_shrink: ["size", -1], pip_size_reset: ["size", 0],
};
const PIP_GRIP = 22;
// The top grips' height: the PiP's chips start PIP_EDGE + MINI.chipTop = 11 px down the window.
const PIP_GRIP_TOP = 11;
// A window copy reopened for a grip drag that hears no pointer at all (the pointer was let go
// while the window was being swapped) ends its drag after this long.
const GRIP_QUIET_MS = 1500;
// cozy-office.<command> names that zoom and pan the scene shown: the office, or the PiP while it is on.
const LOOK_COMMANDS = new Set(["zoom_in", "zoom_out", "zoom_reset", "pan_left", "pan_right", "pan_up", "pan_down"]);
const NOTICE_KEY = "cozy-office.notice";
const NOTICE_ACT_KEY = "cozy-office.notice-act";
const FONT = "Nunito";
const FOCUS_WATCH_MS = 100;
const GUARD_WATCH_MS = 2000;
const windowShown = () => herdrWindow()?.visible !== false;
const SEEN_KEY = "pulse.seen";
// localStorage is per mod copy, so the office and its PiP copy share their marks through shared().
const SEEN_SHARED = "cozy-office.seen";
const strings = (list) => (Array.isArray(list) ? list.filter((key) => typeof key === "string") : null);
const UNDO_MS = 6000;
const NONE = "\u0000none";
// The block's height at scale 1; geometry(k) gives the legend's lengths and text sizes at another height.
export const BASE_BLOCK_H = 276;
export const BLOCK_H_MIN = 240, BLOCK_H_MAX = 420;
// Hairlines land on the half-pixel grid; a 1 px border stays 1.
const half = (value) => Math.round(value * 2) / 2;

export function geometry(k = 1) {
  const s = (value) => half(value * k);
  return {
    k, LEGEND_H: s(24), LEGEND_PAD: s(20), LEGEND_GAP: s(14), LEGEND_ITEM_GAP: s(5),
    KEYCAP_H: s(18), KEYCAP_PAD: s(4), KEYCAP_RADIUS: s(5),
    TEXT: { base: s(13), legend: s(11), keycap: s(10) },
  };
}

// The block's measured height, clamped, is the scale.
export function cardsScale(height) {
  return Math.max(BLOCK_H_MIN, Math.min(BLOCK_H_MAX, Math.round(height))) / BASE_BLOCK_H;
}

// Herdr measures a mod in on-screen px, which carry the app's zoom; geometry's lengths are
// written at zoom 1, so the measured height is divided back by it.
export function zoomOf(s = settings()) {
  const z = Number(s?.zoom);
  return z > 0 ? z : 1;
}

// The app window's size in window px; the PiP places itself against it. Window px, unlike the
// mod's logical px, do not carry the app's zoom.
function readViewport() {
  try {
    return globalThis.window?.viewport_size?.() ?? null;
  } catch {
    return null;
  }
}

function sameViewport(a, b) {
  if (!a || !b) return !a && !b;
  return a.width === b.width && a.height === b.height;
}

function clean(value) {
  if (typeof value !== "string") return null;
  const collapsed = value.trim().split(/\s+/).join(" ");
  return collapsed || null;
}

function clip(value, limit) {
  const text = clean(value);
  if (!text) return null;
  return text.length > limit ? text.slice(0, limit) : text;
}

function fold(value) {
  const decomposed = String(value ?? "").normalize("NFKD");
  return Array.from(decomposed).filter((ch) => {
    const code = ch.codePointAt(0);
    return code < 0x300 || code > 0x36f;
  }).join("").toLowerCase();
}

function shortDuration(ms) {
  const minutes = Math.max(1, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h`;
}

function agoText(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

// The tower's session name: the terminal title without leading symbols, else the tab, else the program.
function agentName(a) {
  const live = String(a.title ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (live && !/^[~/]/.test(live) && !live.includes("@") && live !== a.program?.name) return live;
  return a.tab_name && !/^\d+$/.test(a.tab_name) ? a.tab_name : a.program?.name ?? a.address;
}

// Module-level: every view copy shares it; the PiP copy is replaced on move/resize.
const store = { state: initialState(), rev: 0 };

const ADDRESS_RE = /^[A-Za-z0-9:_-]{1,64}$/;

async function scanOnce(plan) {
  try {
    const home = appHome();
    if (typeof home !== "string" || !home.startsWith("/")) return null;
    let { pid, cwd } = plan;
    if (pid === null) {
      if (!ADDRESS_RE.test(plan.address)) return null;
      const got = await exec("hc", ["get", plan.address, "--json"], { timeout: SCAN_TIMEOUT_MS });
      const foreground = got.code === 0 ? foregroundOf(got.stdout) : null;
      if (!foreground) return null;
      pid = foreground.pid;
      cwd = foreground.cwd ?? cwd;
    }
    if (plan.kind === "codex" && !cwd) return null;
    const out = await exec("sh", [`${home}/mods/cozy-office/scan.sh`, ...scanArgs({ kind: plan.kind, pid, cwd })], { timeout: SCAN_TIMEOUT_MS });
    return out.code === 0 ? parseScanLine(out.stdout) : null;
  } catch {
    return null;
  }
}

function agentItem(agent, result) {
  const sessionId = `agent:${agent.address}`;
  return {
    sessionId,
    agent,
    group: agent.status === "blocked" ? "attention" : agent.status === "working" ? "working" : "done",
    state: officeState(agent, result),
    title: clip(agentName(agent), 60) ?? agent.address,
    say: bubbleText(agent, result),
    since: agent.since,
    place: clip(agent.space_name, 40),
    terminal: agent.address,
    ackKey: `${sessionId}+${agent.seq}`,
  };
}

function keycap(label, k = 1) {
  const g = geometry(k);
  return h_flex().h(g.KEYCAP_H).min_w(g.KEYCAP_H).px(g.KEYCAP_PAD).rounded(g.KEYCAP_RADIUS).border(1).border_color(INK.line).bg(INK.surface)
    .items_center().justify_center()
    .child(div().text_size(g.TEXT.keycap).font_family(FONT).font_bold().text_color(INK.t2).child(label));
}

export default class CozyOffice extends View {
  init(_props, cx) {
    this.role = props()?.role ?? "office";
    this.demo = Boolean(props()?.demo);
    this.resumedAt = 0;
    if (this.role === "strip") {
      if (checking()) return;
      // The office shows only as the PiP window, which this copy keeps open. shared() outlives the
      // app, and a PiP turned off by an older version would leave no window, so it is turned on here.
      setPip(true, this.demo);
      // A preview picture can ask for the window's size and a person framed in it.
      if (this.demo && props()?.size) setPipSize(props().size, true);
      visibleEvery(cx, 200, () => this.ensurePip(), windowShown, {
        watchMs: GUARD_WATCH_MS,
        onResume: () => { this.resumedAt = Date.now(); },
      });
      this.ensurePip();
      return;
    }
    this.handle = cx.focus_handle();
    this.camFocus = false;
    this.stage = null;
    this.lastNoticeAct = shared(NOTICE_ACT_KEY)?.token ?? null;
    this.blockHeight = null;
    this.k = 1;
    this.geo = geometry(1);
    this.notice = null;
    this.wake = null;
    this.drawnRev = store.rev;
    this.sel = null;
    this.selIndex = 0;
    // The preview can open framed on one demo person (build-layout.py --focus <id>).
    const focus = this.demo ? demoFocus(props()?.focus) : null;
    if (focus) {
      this.sel = focus;
      this.camFocus = true;
    }
    this.cardLeft = false;
    this.doneCursor = null;
    this.query = "";
    this.replyCursor = null;
    this.noticeAction = null;
    this.showKeys = false;
    this.seen = this.loadSeen();
    // Marks kept only in this copy's localStorage move to shared() before the PiP copy can save over them.
    if (this.role !== "pip" && !this.demo) {
      if (!strings(shared(SEEN_SHARED))) setShared(SEEN_SHARED, this.seen);
    }
    if (this.role === "pip") {
      // The window copy's own state: the app window size it last saw, the place it was opened at,
      // and the place a pointer last put it (kept here until it settles, then written to shared()).
      this.vp = null;
      this.vpAt = Date.now();
      const at = props()?.at;
      this.shownAt = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { x: at.x, y: at.y } : null;
      this.seenAt = null;
      this.seenAtAt = 0;
      // A window opened for a grip drag carries the drag it must continue; a drag without the place
      // it started from keeps its rect as that place.
      const resize = props()?.resize;
      this.pipDrag = resize && typeof resize === "object" && resize.corner && resize.anchor && resize.grab && resize.canvas && resize.rect
        ? { ...resize, from: resize.from ?? { x: resize.rect.x, y: resize.rect.y } } : null;
      // A window reopened for a grip drag opens under the pointer, which sends no hover until it moves.
      this.pipHover = Boolean(this.pipDrag);
      this.dragAt = this.pipDrag ? Date.now() : null;
      this.dragHeard = false;
      const hand = takeLook("pip", this.demo);
      if (hand) this.look = hand.look;
      pipBeat(this.demo, Date.now());
    }
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (this.role === "pip") {
          // ctrl-alt-p while PiP shows: the window takes the keyboard or gives it back.
          if (command === "toggle" && this.pipShown()) {
            if (this.handle.is_focused()) this.leaveKeys();
            else this.grabKeys(cx);
            cx.notify();
          } else if (command === "focus") {
            // A window copy that is not showing hands the keyboard to the side now shown.
            if (this.pipShown()) this.grabKeys(cx);
            else handKeys(pipOn(this.demo) ? "pip" : "office", this.demo, null);
            cx.notify();
          } else if (PIP_COMMANDS[command] && this.pipShown()) {
            // The same moves and sizes as ⌥ + an arrow and −/= while PiP has the keyboard, for keys.json.
            const [kind, arg] = PIP_COMMANDS[command];
            if (kind === "move") this.pipMove(arg);
            else this.pipResize(arg);
            cx.notify();
          } else if (LOOK_COMMANDS.has(command) && this.pipShown() && lookCommand(this, command)) cx.notify();
          continue;
        }
        if ((command === "toggle" || LOOK_COMMANDS.has(command)) && pipOn(this.demo)) continue;
        if (LOOK_COMMANDS.has(command)) {
          if (lookCommand(this, command)) cx.notify();
          continue;
        }
        if (command === "focus") {
          if (this.sceneShown()) this.grabKeys(cx);
          else handKeys(pipOn(this.demo) ? "pip" : "office", this.demo, null);
          cx.notify();
        } else if (command === "toggle") {
          // Bound to ctrl-alt-p by the "layout:cozy-office" section of keys.json.
          if (this.handle.is_focused()) this.leaveKeys();
          else this.grabKeys(cx);
          cx.notify();
        }
      }
    });
    // Herdr's pane.go moves focus without notifying this view.
    visibleEvery(cx, FOCUS_WATCH_MS, (cx) => this.watchFocus(cx), windowShown, {
      watchMs: GUARD_WATCH_MS,
      onResume: (cx) => {
        this.resumedAt = Date.now();
        cx.notify();
      },
    });
  }

  // The block's measured height sets the legend's scale.
  sizeChanged(size, cx) {
    if (!(size.height > 0)) return;
    const z = zoomOf();
    const stage = { w: Math.round(size.width / z), h: Math.round(size.height / z) };
    const stageMoved = !this.stage || stage.w !== this.stage.w || stage.h !== this.stage.h;
    this.stage = stage;
    const k = cardsScale(size.height / z);
    const height = Math.round(k * BASE_BLOCK_H);
    if (height === this.blockHeight && !stageMoved) return;
    this.blockHeight = height;
    this.k = k;
    this.geo = geometry(this.k);
    cx.notify();
  }

  loadSeen() {
    const common = strings(shared(SEEN_SHARED));
    if (common) return common;
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter((key) => typeof key === "string") : [];
    } catch {
      return [];
    }
  }

  saveSeen() {
    setShared(SEEN_SHARED, this.seen);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(this.seen));
    } catch {}
  }

  pruneSeen() {
    const seen = pruneMarks(this.seen, agents());
    if (seen === this.seen) return;
    this.seen = seen;
    this.saveSeen();
  }

  buildModel(now) {
    if (this.demo) return demoModel(now);
    // Another copy may have marked sessions since this one loaded.
    this.seen = strings(shared(SEEN_SHARED)) ?? this.seen;
    this.pruneSeen();
    const seen = new Set(this.seen);
    const items = agents().map((agent) => agentItem(agent, resultFor(store.state, agent.address))).filter((item) => !(item.group === "done" && seen.has(item.ackKey)));

    const byDate = (direction) => (a, b) => {
      if (a.since == null && b.since == null) return a.sessionId < b.sessionId ? -1 : 1;
      if (a.since == null) return 1;
      if (b.since == null) return -1;
      if (a.since !== b.since) return direction * (a.since - b.since);
      return a.sessionId < b.sessionId ? -1 : 1;
    };
    return {
      attention: items.filter((item) => item.group === "attention").sort(byDate(1)),
      working: items.filter((item) => item.group === "working").sort(byDate(1)),
      done: items.filter((item) => item.group === "done").sort(byDate(-1)),
    };
  }

  flash(cx, message, action = null, ms = 4000) {
    const token = {};
    this.notice = message;
    this.noticeAction = action;
    this.noticeToken = token;
    cx.notify();
    cx.timer.after(ms, (later) => {
      if (this.noticeToken === token) {
        this.notice = null;
        this.noticeAction = null;
        later.notify();
      }
    });
  }

  undoNotice() {
    if (!this.noticeAction) return;
    this.noticeAction.run();
    this.notice = null;
    this.noticeAction = null;
  }

  matches(item, tokens) {
    if (!tokens.length) return true;
    const fields = [item.title, item.place].filter(Boolean).map(fold);
    return tokens.every((token) => fields.some((field) => field.includes(token)));
  }

  viewData(now = Date.now()) {
    const model = this.buildModel(now);
    const tokens = fold(this.query).split(/\s+/).filter(Boolean);
    const filter = (list) => (tokens.length ? list.filter((item) => this.matches(item, tokens)) : list);
    return { model, items: [...filter(model.attention), ...filter(model.working), ...filter(model.done)], now };
  }

  focusKey() {
    return `${Boolean(this.handle?.is_focused?.())}|${focused()?.terminal ?? ""}`;
  }

  watchFocus(cx) {
    this.followScene();
    if (this.role === "pip") this.pipTick(cx);
    else this.ensurePip();
    if (this.focusKey() !== this.drawnFocus) cx.notify();
    if (this.sceneShown() && store.rev !== this.drawnRev) cx.notify();
    const noticeAct = shared(NOTICE_ACT_KEY);
    if (noticeAct?.token && noticeAct.token !== this.lastNoticeAct) {
      this.lastNoticeAct = noticeAct.token;
      if (noticeAct.act === "undo") {
        this.undoNotice();
      }
      cx.notify();
    }
  }

  // While the scene doesn't have the keyboard, the selection moves to the person of the pane that just took focus.
  // A pane with no person yet stays pending, so the person is chosen once they appear.
  followFocus(data) {
    const terminal = focused()?.terminal ?? null;
    if (terminal === this.followed) return;
    if (!terminal || this.handle?.is_focused()) {
      this.followed = null;
      return;
    }
    const item = data.items.find((row) => row.terminal === terminal);
    if (!item) return;
    this.followed = terminal;
    this.sel = item.sessionId;
  }

  selectedItem(data) {
    const rows = data.items;
    if (this.sel === NONE) return null;
    // A person dismissed or filtered out by the search hands the selection to whoever takes their place;
    // one whose session ended on its own leaves nothing selected, so no other session looks like the one closing.
    const kept = rows.find((item) => item.sessionId === this.sel);
    if (kept || !(this.sel == null || this.cardLeft || this.query)) return kept ?? null;
    return rows[Math.min(this.selIndex, rows.length - 1)] ?? null;
  }

  markSeen(item, cx) {
    if (!item?.ackKey || item.group !== "done") return false;
    if (this.seen.includes(item.ackKey)) return false;
    this.seen = [...this.seen, item.ackKey];
    this.saveSeen();
    const key = item.ackKey;
    if (cx) this.flash(cx, "Marked as seen", { label: "Undo", run: () => {
      this.seen = this.seen.filter((candidate) => candidate !== key);
      this.saveSeen();
    } }, UNDO_MS);
    return true;
  }

  acknowledge(item, cx) {
    if (!item) return;
    if (item.group === "done" && this.markSeen(item, cx) && item.sessionId === this.sel) this.cardLeft = true;
  }

  // Space: the session that has waited longest for a reply, cycling on repeat.
  // Shift+Space: every Done session, oldest first, cycling on repeat; ⌫ takes one out of the cycle.
  jump(kind, data, cx) {
    let target = null;
    if (kind === "reply") {
      const candidates = data.model.attention;
      if (candidates.length) {
        const at = candidates.findIndex((item) => item.sessionId === this.replyCursor);
        target = at < 0 ? candidates[0] : candidates[(at + 1) % candidates.length];
        this.replyCursor = target.sessionId;
      }
    } else {
      const candidates = [...data.model.done].reverse();
      if (candidates.length) {
        const at = candidates.findIndex((item) => item.sessionId === this.doneCursor);
        target = at < 0 ? candidates[0] : candidates[(at + 1) % candidates.length];
        this.doneCursor = target.sessionId;
      }
    }
    if (!target) {
      this.flash(cx, kind === "reply" ? "No session is waiting for a reply — check back later" : "No finished session — finish a turn first");
      return;
    }
    this.goTo(target, cx);
    this.sel = target.sessionId;
  }

  goTo(item, cx) {
    if (!item) return;
    // The person chose to leave the scene, so the catch does not pull the keyboard back.
    this.keysWanted = false;
    this.backPane = null;
    if (item.agent) run("pane.focus", { pane: item.agent.pane });
  }

  key(event, cx) {
    const modifiers = event.modifiers ?? {};
    const alt = Boolean(modifiers.alt);
    const shift = Boolean(modifiers.shift);
    const command = Boolean(modifiers.platform);
    const control = Boolean(modifiers.control);
    const key = event.key;
    const data = this.viewData();
    const items = data.items;
    const selected = this.selectedItem(data);
    if (selected && this.sel !== selected.sessionId) this.sel = selected.sessionId;
    const index = items.findIndex((item) => item.sessionId === selected?.sessionId);

    const choose = (next) => {
      if (!items.length) return;
      const target = items[Math.max(0, Math.min(items.length - 1, next))];
      this.sel = target.sessionId;
      this.camFocus = true;
    };

    const plain = !command && !control && !alt;
    const searching = Boolean(this.query);
    let handled = true;
    if (key === "p" && control && alt && !command) {
      // ctrl-alt-p while the scene has the keyboard: the keys.json binding alone does not hand it back,
      // so the scene does it itself, like Esc's last step.
      this.leaveKeys();
    } else if (key === "escape" && this.camFocus && !searching) {
      this.camFocus = false;
    } else if (key === "escape") {
      if (searching) this.query = "";
      else if (this.sel !== NONE && selected) this.sel = NONE;
      else {
        this.leaveKeys();
        handled = false;
      }
    } else if (key === "backspace" && plain) {
      if (searching) this.query = [...this.query].slice(0, -1).join("");
      else if (!event.is_held) this.acknowledge(selected, cx);
    } else if (key === "backspace" && searching && command && !control && !alt) {
      this.query = "";
    } else if (key === "backspace" && searching && alt && !command && !control) {
      this.query = this.query.replace(/\S*\s*$/, "");
    } else if (key === "left" && alt) choose(0);
    else if (key === "right" && alt) choose(items.length - 1);
    else if (key === "left") choose(index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length);
    else if (key === "right") choose(index < 0 ? 0 : (index + 1) % items.length);
    else if (key === "enter") {
      if (!command && !shift) this.goTo(selected, cx);
      else handled = false;
    } else if (key === "space" && plain && !searching) {
      this.jump(shift ? "done" : "reply", data, cx);
      this.camFocus = true;
    } else if ((key === "?" || (key === "/" && shift)) && !searching) {
      this.showKeys = !this.showKeys;
    } else if (key === "tab") {
      handled = false;
    } else if (key === "z" && command && !shift && !control && !alt) {
      // The Undo button lives in the tab bar, out of the scene's keyboard reach, so ⌘Z stands in for it.
      if (this.noticeAction) this.undoNotice();
      else handled = false;
    } else if (event.key_char && event.key_char.length === 1 && plain) {
      const ch = event.key_char;
      if (searching || ch.trim()) {
        this.query += ch;
      } else handled = false;
    } else {
      handled = false;
    }

    if (handled) {
      cx.stop_propagation();
      cx.notify();
    }
  }

  // The tab bar draws the notice. Only the copy whose scene is on screen writes, so a hidden copy never clears the shown one's notice.
  publishNotice() {
    if (!this.sceneShown()) {
      this.publishedNotice = undefined;
      return;
    }
    const value = this.notice
      ? { tone: "note", text: this.notice, action: this.noticeAction?.label ?? null }
      : null;
    const text = JSON.stringify(value);
    if (text === this.publishedNotice) return;
    this.publishedNotice = text;
    setShared(NOTICE_KEY, value);
  }

  timeText(item, now) {
    if (item.since == null) return "";
    return item.group === "done" ? agoText(now - item.since) : shortDuration(now - item.since);
  }

  legend() {
    const g = this.geo ?? geometry(1);
    const item = (keys, label) => h_flex().flex_none().gap(g.LEGEND_ITEM_GAP).items_center()
      .child(keycap(keys, g.k))
      .child(div().text_size(g.TEXT.legend).font_family(FONT).font_semibold().text_color(INK.t3).child(label));
    return h_flex().absolute().left(0).right(0).bottom(0).h(g.LEGEND_H).px(g.LEGEND_PAD).gap(g.LEGEND_GAP).items_center()
      .bg(INK.surface).border_t(1).border_color(INK.rule).rounded_bl(12).rounded_br(12).overflow_hidden()
      .child(item("←→", "Select"))
      .child(item("↩", "Go to"))
      .child(item("⌫", "Dismiss"))
      .child(item("⌘Z", "Undo"))
      .child(item("Space", "Go to waiting"))
      .child(item("⇧Space", "Go to done"))
      .child(item("Esc", "Back"))
      .child(item("?", "Keys"));
  }

  // ---- the PiP window ----

  /** True for the window copy while PiP is on: the one that draws. */
  pipShown() { return this.role === "pip" && pipOn(this.demo); }

  // The office and the strip open the window when PiP is on and no window copy is alive.
  ensurePip(now = Date.now()) {
    if (this.role === "pip") return;
    if (checking() || !pipOn(this.demo)) return;
    if (!shouldReopenPip({ ...pipWindowTimes(this.demo), resumedAt: this.resumedAt, now, aliveMs: PIP_ALIVE_MS, watchMs: GUARD_WATCH_MS })) return;
    this.openPip(now);
  }

  // Opens the window at the place the home gives at the app window's size now; the first time, the
  // home is the terminal area's bottom-right corner at that size. A window at generation `gen` has
  // its own overlay key, so a move can open a new one.
  openPip(now = Date.now()) {
    const z = zoomOf();
    const viewport = readViewport();
    const tree = layout();
    const area = pipArea(viewport, tree, z);
    const drawn = fitSize(pipSize(this.demo), area ?? windowBox(viewport), z);
    let home = pipPlace(this.demo);
    if (!home) {
      home = {
        ...defaultPlace(drawn, area, z), gen: 0,
        vw: viewport?.width ?? null, vh: viewport?.height ?? null,
      };
      setPipPlace(home, this.demo);
    }
    const at = showPlace(home, viewport, tree, drawn, z);
    this.openPipWindow({ ...at, gen: home.gen }, now);
  }

  // The window overlay itself: the one spec openPip, movePip and a grip's reopen hand Herdr. A
  // window opened for a grip drag is handed the drag to go on with.
  openPipWindow(place, now = Date.now(), resize = null) {
    markPipOpened(this.demo, now);
    const extra = { role: "pip", at: { x: place.x, y: place.y } };
    if (resize) extra.resize = resize;
    if (this.demo) extra.demo = true;
    if (this.demo && props()?.focus) extra.focus = props().focus;
    openOverlay({
      mod: "cozy-office",
      kind: "window",
      key: pipWindowKey(place.gen ?? 0, this.demo),
      frame: "none",
      at: { x: place.x, y: place.y },
      props: extra,
    });
  }

  // A window copy's tick: it beats so the office and the strip leave the window alone, writes the
  // home a pointer dragged it to once the pointer settles, and opens itself again where the home
  // gives at the app window's size now (the home itself is never overwritten by a size change).
  // With PiP off it hands the keyboard to the office and closes, in that order.
  pipTick(cx, now = Date.now()) {
    if (this.closing) return;
    pipBeat(this.demo, now);
    if (!pipOn(this.demo)) {
      this.followScene();
      this.closing = true;
      pipGone(this.demo);
      closeOverlay(props().overlay);
      return;
    }
    const viewport = readViewport();
    const z = zoomOf();
    const drawn = this.pipDrawn();
    // The pointer resting somewhere else than this window was opened means the user dragged it;
    // a pointer merely passing over a window held inside shows the place it was opened at.
    if (!this.pipDrag && this.seenAt && now - this.seenAtAt >= PIP_SETTLE_MS && !samePlace(this.seenAt, this.shownAt)) {
      setPipPlace({
        ...clampPlace(this.seenAt, drawn, windowBox(viewport), z),
        gen: pipPlace(this.demo)?.gen ?? 0, vw: viewport?.width ?? null, vh: viewport?.height ?? null,
      }, this.demo);
      this.shownAt = this.seenAt;
    }
    if (!sameViewport(this.vp, viewport)) {
      this.vp = viewport;
      this.vpAt = now;
      cx.notify();
    }
    if (this.pipDrag) {
      // A drag in progress holds the home as it was; one whose pointer was let go before the
      // window it reopened could hear it ends here.
      if (!this.dragHeard && this.dragAt !== null && now - this.dragAt >= GRIP_QUIET_MS) this.pipPointerUp(cx);
      return;
    }
    if (now - this.vpAt < PIP_SETTLE_MS || now - this.seenAtAt < PIP_SETTLE_MS) return;
    const want = showPlace(pipPlace(this.demo), viewport, layout(), drawn, z);
    if (want && !samePlace(want, this.pipHere())) this.reopenPip(want, now);
  }

  /** The size the window draws at (logical px), shrunk to the terminal area when that is smaller;
   *  the size a grip drag has reached while one is going. */
  pipDrawn() {
    if (this.pipDrag) return { w: this.pipDrag.rect.w, h: this.pipDrag.rect.h };
    const z = zoomOf();
    const viewport = readViewport();
    return fitSize(pipSize(this.demo), pipArea(viewport, layout(), z) ?? windowBox(viewport), z);
  }

  /** The place this copy shows: where a grip drag has got to, else the pointer's place while it
   *  settles, else the place it was opened at, else where the home gives at the app window's size now. */
  pipHere() {
    if (this.pipDrag) return { x: this.pipDrag.rect.x, y: this.pipDrag.rect.y };
    const place = this.seenAt ?? this.shownAt;
    if (place) return { x: place.x, y: place.y };
    const z = zoomOf();
    const viewport = readViewport();
    const at = showPlace(pipPlace(this.demo), viewport, layout(), this.pipDrawn(), z);
    return at ?? defaultPlace(this.pipDrawn(), pipArea(viewport, layout(), z), z);
  }

  // A press on the window remembers where it put the window's top-left, as long as that point is
  // over the app window at all; the tick writes it once the pointer has settled.
  sawPointer(event, now = Date.now()) {
    const origin = originOf(event);
    if (!origin) return;
    const drawn = this.pipDrawn();
    const z = zoomOf();
    const viewport = readViewport();
    if (viewport) {
      const over = origin.x > -drawn.w * z && origin.y > -drawn.h * z && origin.x < viewport.width && origin.y < viewport.height;
      if (!over) return;
    }
    if (samePlace(this.seenAt, origin)) return;
    this.seenAt = origin;
    this.seenAtAt = now;
  }

  // Writes the new home, hands the keyboard and the look on, opens the window at `at` under the
  // home's new generation (carrying `resize`, a grip drag, to it) and closes this one: a copy that
  // closes its own overlay stops after the synchronous lines, so only the return follows. A copy
  // already closing does none of it.
  reopenAt(home, at, now = Date.now(), resize = null) {
    if (this.closing) return false;
    setPipPlace(home, this.demo);
    this.passKeys("pip");
    handLook("pip", this.look, this.demo);
    this.openPipWindow({ ...at, gen: home.gen }, now, resize);
    this.closing = true;
    closeOverlay(props().overlay);
    return true;
  }

  // A place the keys or a drag put the window at: the home is that place, at the app window's size
  // now, under the next generation.
  movePip(next, now = Date.now()) {
    const viewport = readViewport();
    return this.reopenAt({
      x: next.x, y: next.y, gen: (pipPlace(this.demo)?.gen ?? 0) + 1,
      vw: viewport?.width ?? null, vh: viewport?.height ?? null,
    }, next, now);
  }

  // The app window's size moves the place the home gives: the home keeps its x, y and size, and
  // only the generation goes on, so the same home gives its place again at the old size.
  reopenPip(at, now = Date.now()) {
    const home = pipPlace(this.demo);
    if (!home) return false;
    return this.reopenAt({ x: home.x, y: home.y, gen: home.gen + 1, vw: home.vw, vh: home.vh }, at, now);
  }

  /** True while this copy's scene is the one on screen: the office while PiP is off, else the shown PiP. */
  sceneShown() { return this.role === "pip" ? this.pipShown() : !pipOn(this.demo); }

  // Takes the keyboard and remembers the pane it came from, so leaveKeys can hand it back.
  grabKeys(cx) {
    if (this.handle?.is_focused?.()) return;
    this.backPane = panes().find((p) => p.focused)?.pane ?? null;
    this.handle.focus();
    cx?.notify?.();
  }

  // The pane to give the keyboard back to: the one it came from while that pane is still open, else
  // the one focused now, else none.
  returnPane() {
    const live = panes();
    return live.some((p) => p.pane === this.backPane) ? this.backPane : live.find((p) => p.focused)?.pane ?? null;
  }

  // Hands the keyboard to `to` when this copy holds it, or when a hand-off addressed to this copy is
  // still on its way (two moves in a row reach the second copy before it has caught the first).
  passKeys(to, held = Boolean(this.handle?.is_focused?.())) {
    const pending = takeKeys(this.role === "pip" ? "pip" : "office", this.demo);
    if (!held && !pending) return false;
    handKeys(to, this.demo, pending?.back ?? this.returnPane());
    this.heldKeys = false;
    return true;
  }

  // ctrl-alt-p, Esc's last step and the toggle command: the keyboard goes back to the pane it came
  // from, or to the focused one when that pane is gone; the visit is over either way.
  leaveKeys() {
    this.keysWanted = false;
    const pane = this.returnPane();
    this.backPane = null;
    if (pane) run("pane.focus", { pane });
    else run("pane.go", { direction: this.role === "pip" ? "up" : "down" });
  }

  // The keyboard follows the scene even where no view code runs for the switch (a pip command another
  // copy answered): a copy that held the keyboard while it showed hands it to whoever shows now. A copy off screen forgets what it published, so the copy
  // that shows again writes its own value, the shared notice included.
  followScene() {
    const shown = this.sceneShown();
    if (!shown) this.publishedNotice = undefined;
    const me = this.role === "pip" ? "pip" : "office";
    const side = pipOn(this.demo) ? "pip" : "office";
    if (shown) this.heldKeys = Boolean(this.handle?.is_focused?.());
    else if (this.wasShown && this.heldKeys) this.passKeys(side, true);
    // A hand-off to a copy that went away before catching it is not lost: that copy forwards it.
    else if (keysFor(me, this.demo) && side !== me) this.passKeys(side, false);
    this.wasShown = shown;
  }

  // A copy handed the keyboard ("office" or its spot) takes it once it is drawn: focus cannot change
  // during render, so a timer does it, and takeKeys lets only the first timer act.
  catchKeys(me, cx) {
    if (checking() || !keysFor(me, this.demo) || this.catching) return;
    this.catching = true;
    cx.timer.after(50, (cx) => {
      this.catching = false;
      const hand = takeKeys(me, this.demo);
      if (!hand) return;
      if (hand.back) this.backPane = hand.back;
      this.handle.focus();
      // Hiding the office block (or showing it again) can move the keyboard after this first focus
      // and nothing reports it, so the same copy asks once more shortly after.
      this.keysWanted = true;
      cx.timer.after(250, (cx) => {
        if (this.keysWanted && this.sceneShown() && !this.handle.is_focused()) {
          this.handle.focus();
          cx.notify();
        }
        this.keysWanted = false;
      });
      cx.notify();
    });
  }

  // The PiP: the office at the size kept in shared(), drawn through the same steps as the office,
  // with a grip at each corner and the accent ring and keys line while it has the keyboard. The
  // root does not stop presses: Herdr drags the window by them, and the pointer's place is written
  // down for the tick to keep. While a grip is dragged the root is the drag's canvas — a box that
  // reaches the side the grip drags towards — and the window is drawn inside it at the size the
  // drag has reached, so the pointer stays over the window and the events keep coming.
  pipView(cx) {
    if (!this.pipShown()) return div();
    const data = this.sceneData();
    this.catchKeys("pip", cx);
    this.publishNotice();
    const drag = this.pipDrag;
    const z = zoomOf();
    const drawn = this.pipDrawn();
    const rect = drag ? drag.rect : { x: 0, y: 0, w: drawn.w, h: drawn.h };
    const canvas = drag ? drag.canvas : null;
    const focused = this.handle.is_focused();
    return div().id("cozy-office-pip").relative().w(canvas ? canvas.w / z : drawn.w).h(canvas ? canvas.h / z : drawn.h)
      .when(!drag, (el) => el.rounded(10).overflow_hidden().bg(INK.line))
      .when(drag, (el) => (drag.corner === "tl" || drag.corner === "br" ? el.cursor_nwse_resize() : el.cursor_nesw_resize()))
      .when(!drag, (el) => el.cursor_move())
      .track_focus(this.handle)
      .on_key_down((event, cx) => this.pipKey(event, cx))
      .on_mouse_down("left", (event, cx) => this.pipPress(event, cx))
      .on_mouse_move((event, cx) => { if (!this.pipDrag) this.sawPointer(event); this.pipPointerMove(event.position, cx); })
      .on_mouse_up("left", (_event, cx) => this.pipPointerUp(cx))
      .on_hover((hovered, cx) => {
        if (this.pipHover !== hovered) { this.pipHover = hovered; cx.notify(); }
        if (!hovered) this.pipPointerUp(cx);
      })
      .child(div().id("o-pip-body").absolute().left(canvas ? (rect.x - canvas.x) / z : 0).top(canvas ? (rect.y - canvas.y) / z : 0)
        .w(rect.w).h(rect.h).rounded(10).overflow_hidden().bg(INK.line)
        .child(div().id("o-pip-scene").absolute().left(PIP_EDGE).top(PIP_EDGE).right(PIP_EDGE).bottom(PIP_EDGE).rounded(6).overflow_hidden()
          .on_size_change((box, cx) => this.sizeChanged(box, cx))
          .child(officeView(this, data.items, data.now, { mini: true })))
        .child(this.pipGrip("tl"))
        .child(this.pipGrip("tr"))
        .child(this.pipGrip("bl"))
        .child(this.pipGrip("br"))
        .when(this.showKeys, (el) => el.child(this.legend()))
        .when(focused && !this.showKeys, (el) => el.child(this.pipKeysLine()))
        .when(focused, (el) => el.child(this.focusRing()))
        .when(Boolean(drag), (el) => el.child(this.pipSizeLabel(rect))));
  }

  // A press on the window takes the keyboard. Pressing while a grip is dragged (the release went
  // to the window the drag reopened) ends that drag there rather than dragging on.
  pipPress(event, cx) {
    if (this.pipDrag) {
      this.pipPointerUp(cx);
      return;
    }
    this.sawPointer(event);
    this.grabKeys(cx);
  }

  // The size a grip has reached, in the middle of the window while it is dragged.
  pipSizeLabel(rect) {
    return div().id("o-pip-size").absolute().left(0).top(0).right(0).bottom(0).flex().items_center().justify_center()
      .child(div().px(8).h(22).flex().items_center().rounded(11).bg(INK.surface).border(1).border_color(INK.line)
        .child(div().text_size(11).font_family(FONT).font_bold().text_color(INK.t2).child(`${rect.w} × ${rect.h}`)));
  }

  // The keys that are the PiP's own; every other key is the office's, through key().
  pipKey(event, cx) {
    const modifiers = event.modifiers ?? {};
    const alt = Boolean(modifiers.alt);
    const shift = Boolean(modifiers.shift);
    const command = Boolean(modifiers.platform);
    const control = Boolean(modifiers.control);
    const key = event.key;
    const plain = !alt && !control && !command;
    const arrow = key === "left" || key === "right" || key === "up" || key === "down";
    const edge = alt && !control && !command && !shift && arrow;
    // While a search is typed these are its characters, so the size keys stand aside.
    const sized = plain && !this.query && (key === "-" || key === "=" || key === "+" || key === "0");
    // A grip drag ends on the first key the PiP would act on, and that key does nothing.
    if (this.pipDrag && (edge || sized)) {
      cx.stop_propagation();
      this.pipPointerUp(cx);
      cx.notify();
      return;
    }
    if (edge) this.pipMove(key);
    else if (sized) this.pipResize(key === "-" ? -1 : key === "0" ? 0 : 1);
    else {
      this.key(event, cx);
      return;
    }
    cx.stop_propagation();
    cx.notify();
  }

  // ⌥ + an arrow (or a bound pip_<dir>): the window snaps to that edge of the terminal area,
  // keeping the other axis. Already there, it stays and nothing is handed over.
  pipMove(dir) {
    if (this.closing) return false;
    const z = zoomOf();
    const viewport = readViewport();
    const area = pipArea(viewport, layout(), z) ?? windowBox(viewport);
    const cur = this.pipHere();
    const next = snapPlace(cur, dir, this.pipDrawn(), area, z);
    if (samePlace(cur, next)) return false;
    this.movePip(next);
    return true;
  }

  // −/=/0: grows, shrinks or resets the size holding the window's near edges (its top-left in the
  // window's left and top halves), then moves it if the new size no longer fits where it sits.
  pipResize(dir) {
    if (this.closing) return false;
    const z = zoomOf();
    const viewport = readViewport();
    const area = pipArea(viewport, layout(), z);
    const win = windowBox(viewport);
    const before = this.pipDrawn();
    const here = this.pipHere();
    const half = halfOf(here, before, viewport, z);
    setPipSize(stepSize(pipSize(this.demo), dir), this.demo);
    const after = this.pipDrawn();
    const moved = anchoredResize(here, before, after, half, z);
    const next = clampPlace(moved, after, boxFor(moved, area, win), z);
    if (!samePlace(next, here)) this.movePip(next);
  }

  // One corner's grip: a 22 px press square at the corner, holding a thin L that points at it and shows
  // only while the pointer is over the window or a grip drags. The top two are flat (22 × PIP_GRIP_TOP,
  // a 16 × 9 handle) so they stay above the band's chips, which start 11 px down the window. The two corners on the main diagonal share a cursor, and the press
  // stops before Herdr, which would otherwise drag the window by it.
  pipGrip(corner) {
    const left = corner === "tl" || corner === "bl";
    const top = corner === "tl" || corner === "tr";
    const across = (el, off) => (left ? el.left(off) : el.right(off));
    const down = (el, off) => (top ? el.top(off) : el.bottom(off));
    const at = (el, x, y = x) => down(across(el, x), y);
    const handle = at(div().absolute().w(16).h(top ? 9 : 16), 3, top ? 1 : 3)
      .child(at(div().absolute().w(10).h(2).rounded(1).bg(INK.t3), 0))
      .child(at(div().absolute().w(2).h(top ? 7 : 10).rounded(1).bg(INK.t3), 0));
    const grip = at(div().id(`o-pip-grip-${corner}`).absolute().w(PIP_GRIP).h(top ? PIP_GRIP_TOP : PIP_GRIP), 0)
      .tooltip("Drag to resize (− / = with the keyboard)")
      .on_mouse_down("left", (event, cx) => {
        cx.stop_propagation();
        this.pipGripDown(corner, event, cx);
      })
      .when(this.pipHover || Boolean(this.pipDrag), (el) => el.child(handle));
    return corner === "tl" || corner === "br" ? grip.cursor_nwse_resize() : grip.cursor_nesw_resize();
  }

  // A press on a corner grip: the opposite corner is held and the size follows the pointer from
  // there. A corner with room only inside the window keeps the window and changes its size; a
  // corner that reaches past it opens the window again as the drag's canvas, which the pointer
  // stays over. A new press while a drag is going only ends that drag.
  pipGripDown(corner, event, cx) {
    if (this.closing) return;
    if (this.pipDrag) {
      this.pipPointerUp(cx);
      return;
    }
    const z = zoomOf();
    const viewport = readViewport();
    const here = this.pipHere();
    const drawn = this.pipDrawn();
    // The drag's rect keeps x·y in window px and w·h in logical px, the size the rest reads; the
    // canvas, the held corner and the grabbed point are window px, the size the pointer reports.
    const rect = { x: here.x, y: here.y, w: drawn.w, h: drawn.h };
    const size = { x: here.x, y: here.y, w: Math.round(drawn.w * z), h: Math.round(drawn.h * z) };
    const box = boxFor(here, pipArea(viewport, layout(), z), windowBox(viewport));
    const canvas = dragCanvas(size, corner, box);
    const left = corner === "tl" || corner === "bl";
    const top = corner === "tl" || corner === "tr";
    const point = { x: left ? size.x : size.x + size.w, y: top ? size.y : size.y + size.h };
    const drag = {
      corner, from: { x: here.x, y: here.y },
      anchor: { x: left ? size.x + size.w : size.x, y: top ? size.y + size.h : size.y },
      grab: { x: (event.position?.x ?? point.x) - point.x, y: (event.position?.y ?? point.y) - point.y },
      canvas, rect,
    };
    this.pipDrag = drag;
    this.dragAt = Date.now();
    this.dragHeard = true;
    if (samePlace(canvas, rect)) {
      cx.notify();
      return;
    }
    const home = pipPlace(this.demo);
    this.reopenAt({
      x: home?.x ?? canvas.x, y: home?.y ?? canvas.y, gen: (home?.gen ?? 0) + 1,
      vw: home?.vw ?? null, vh: home?.vh ?? null,
    }, { x: canvas.x, y: canvas.y }, Date.now(), drag);
  }

  // A move over the canvas while a grip is dragged: the window's rect follows the pointer between
  // the least and largest sizes and inside the canvas.
  pipPointerMove(position, cx) {
    if (this.closing) return;
    const drag = this.pipDrag;
    if (!drag || !position) return;
    this.dragHeard = true;
    const next = cornerRect(drag, position, zoomOf());
    if (next.w === drag.rect.w && next.h === drag.rect.h && samePlace(next, drag.rect)) return;
    drag.rect = next;
    cx.notify();
  }

  // Letting go, or the pointer leaving, ends a grip drag where it got to: the size is kept, and a
  // window whose top-left moved is moved there through movePip, so the home is that place. The
  // comparison is against both the place this copy opened at and the place the drag started from: a
  // left or top corner reopened the window at the canvas's top-left, so a drag that grows back to
  // that point still moved the window from where it was.
  pipPointerUp(cx) {
    if (this.closing) return;
    const drag = this.pipDrag;
    if (!drag) return;
    this.pipDrag = null;
    this.dragAt = null;
    this.dragHeard = false;
    setPipSize({ w: drag.rect.w, h: drag.rect.h }, this.demo);
    if (!samePlace(drag.rect, this.shownAt) || !samePlace(drag.rect, drag.from ?? drag.rect)) {
      this.movePip({ x: drag.rect.x, y: drag.rect.y });
    }
    cx.notify();
  }

  // One line of the keys the PiP adds to the office's, at the bottom centre and clear of the
  // corner grips.
  pipKeysLine() {
    return div().id("o-pip-keys").absolute().left(PIP_GRIP + 2).right(PIP_GRIP + 2).bottom(6).h(20).flex().justify_center()
      .child(div().max_w_full().h(20).px(8).flex().items_center().rounded(10).bg(INK.surface).border(1).border_color(INK.line)
        .child(div().min_w(0).truncate().text_size(11).font_family(FONT).font_bold().text_color(INK.t2)
          .child("⌥←→↑↓ Edge · −/= Size · P Office · ? Keys · Esc")));
  }

  // ---- the band's search and the strip copy ----

  /** What the band shows besides the state counts: the search. */
  bandParts() {
    return {
      query: this.query,
      searching: Boolean(this.handle?.is_focused?.()),
    };
  }

  focusSearch(cx) {
    this.grabKeys(cx);
    cx.notify();
  }

  // The strip's copy only keeps the PiP window open; it draws nothing in the tab strip.
  strip() {
    return div();
  }

  // The steps the office and the PiP both draw through: their own geometry, data and selection, so
  // the two scenes cannot drift.
  sceneData() {
    this.geo = geometry(this.k ?? 1);
    const data = this.viewData();
    this.drawnFocus = this.focusKey();
    this.followFocus(data);
    const selected = this.selectedItem(data);
    if (selected) {
      this.sel = selected.sessionId;
      this.selIndex = Math.max(0, data.items.indexOf(selected));
      this.cardLeft = false;
    }
    return data;
  }

  pumpQueue(cx) {
    if (checking() || !ownsQueue({ role: this.role, demo: this.demo, sceneShown: this.sceneShown() })) return;
    const list = agents();
    const terms = terminals();
    const plans = new Map();
    for (const agent of list) {
      const plan = scanPlan(agent, terms);
      if (plan) plans.set(agent.address, plan);
    }
    const now = Date.now();
    store.state = observe(store.state, list.filter((agent) => plans.has(agent.address)), now);

    const { state, scan } = takeRunnable(store.state, { visible: windowShown(), now });
    store.state = state;
    if (scan) {
      const plan = plans.get(scan.address);
      cx.timer.after(0, (acx) => acx.spawn(async (scx) => {
        const result = await scanOnce(plan);
        store.state = finish(store.state, scan, result).state;
        store.rev += 1;
        scx.notify();
      }));
    }

    const delay = wakeDelay(store.state, now);
    if (delay === null) {
      this.wake?.task.cancel();
      this.wake = null;
    } else if (!this.wake || now + delay < this.wake.at) {
      this.wake?.task.cancel();
      this.wake = {
        at: now + delay,
        task: cx.timer.after(delay, (later) => {
          this.wake = null;
          later.notify();
        }),
      };
    }
  }

  render(cx) {
    this.drawnRev = store.rev;
    this.pumpQueue(cx);
    if (this.role === "pip") return this.pipView(cx);
    if (this.role === "strip") return this.strip();
    const data = this.sceneData();
    const g = this.geo;
    const focused = this.handle.is_focused();
    this.catchKeys("office", cx);
    this.publishNotice();
    return v_flex().id("cozy-office").relative().size_full().min_h(0).rounded(12).bg(INK.surface).text_color(INK.t1)
      .font_family(FONT).text_size(g.TEXT.base)
      .track_focus(this.handle)
      .on_key_down((event, cx) => this.key(event, cx))
      .on_size_change((size, cx) => this.sizeChanged(size, cx))
      .child(v_flex().flex_1().min_h(0).rounded(12).overflow_hidden()
        .child(officeView(this, data.items, data.now)))
      .when(this.showKeys, (el) => el.child(this.legend()))
      .when(focused, (el) => el.child(this.focusRing()));
  }

  // A click picks the person and frames them; a click on the one already framed opens their terminal.
  // In the PiP the click also brings the keyboard there.
  clickPerson(item, cx) {
    if (!item) return;
    if (this.role === "pip") this.grabKeys(cx);
    if (this.camFocus && this.sel === item.sessionId) this.goTo(item, cx);
    else {
      this.sel = item.sessionId;
      this.camFocus = true;
    }
    cx.notify();
  }

  officeJump(kind, cx) {
    this.jump(kind, this.viewData(), cx);
    this.camFocus = true;
    cx.notify();
  }

  // While the scene has the keyboard, a 2 px accent ring lies along its 12 px edge, the way a focused
  // work pane's frame turns amber. Drawn last so it paints over the scene.
  focusRing() {
    return div().id("office-focus-ring").absolute().left(0).top(0).right(0).bottom(0)
      .rounded(12).border(2).border_color(INK.amberInk);
  }
}
