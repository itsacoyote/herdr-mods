// Per-tab Markdown notes, saved to localStorage under note:<tabId>.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { spaces, machines, theme, settings, keys, run, nextCommand, checking } from "herdr";
import { noteKey, tabIdFromKey, activeTab, liveTabIds, notesToPrune } from "./notes.js";

const SAVE_DELAY_MS = 300;
const PRUNE_INTERVAL_MS = 30000;
const CLOSE_FLUSH_BUDGET_MS = 250;

const syntaxFor = (t) => ({
  heading: t.accent, strong: t.foreground, emphasis: t.foreground, list: t.accent,
  code: t.ansi2, quote: t.dim, link: t.ansi4,
});

// keys() spells modifiers in keys.json order; KeyEvent.keystroke may order them differently.
const normalizeChord = (chord) => {
  const parts = chord.split("-");
  const key = parts.pop();
  return [...parts.sort(), key].join("-");
};

const paneGoDirections = () => {
  const out = new Map();
  for (const binding of keys()) {
    const [action, direction] = binding.action.split(":");
    if (action === "pane.go" && direction) out.set(normalizeChord(binding.keys), direction);
  }
  return out;
};

export default class SessionNotes extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.tabId = activeTab(spaces())?.id ?? null;
    this.swapping = false;
    this.swapScheduled = false;
    this.rebuildScheduled = false;
    this.dirty = false;
    this.saveTask = null;
    this.previous = undefined;
    this.state = null;
    this.buildState(this.tabId == null ? "" : this.read(this.tabId));
    this.empty = this.state.value() === "";

    if (!checking()) cx.timer.every(PRUNE_INTERVAL_MS, () => this.prune());
    cx.spawn(async () => {
      for (;;) {
        if ((await nextCommand()) === "focus") this.state.focus();
      }
    });
  }

  read(id) {
    try {
      return localStorage.getItem(noteKey(id)) ?? "";
    } catch {
      return "";
    }
  }

  buildState(value, selection) {
    const t = theme();
    const syntax = syntaxFor(t);
    this.syntaxKey = Object.values(syntax).join(",");
    const state = EditorState.new({
      language: "markdown",
      value,
      line_numbers: false,
      soft_wrap: true,
      font_family: settings().font_family,
      syntax,
    });
    if (selection) state.set_selected_range(selection);
    state.on("change", (_e, cx) => this.onChange(cx));
    state.on("blur", () => this.flush());
    this.state = state;
  }

  rebuildState(value, selection) {
    const old = this.state;
    const next = value ?? old.value();
    const range = selection ?? old.selected_range();
    this.buildState(next, range);
    this.empty = next === "";
    old.release();
  }

  onChange(cx) {
    if (this.swapping || this.tabId == null) return;
    const empty = this.state.value() === "";
    this.dirty = true;
    this.saveTask?.cancel();
    const id = this.tabId;
    this.saveTask = cx.timer.after(SAVE_DELAY_MS, () => this.flushFor(id));
    if (empty !== this.empty) {
      this.empty = empty;
      cx.notify();
    }
  }

  flushFor(id) {
    if (!this.dirty) return;
    this.dirty = false;
    this.save(id, this.state.value());
  }

  flush() {
    this.saveTask?.cancel();
    this.saveTask = null;
    if (this.tabId != null) this.flushFor(this.tabId);
  }

  save(id, text) {
    if (checking() || id == null) return;
    try {
      if (text === "") localStorage.removeItem(noteKey(id));
      else localStorage.setItem(noteKey(id), text);
    } catch {
      // A failed write must not break typing; the next change retries.
    }
  }

  // One method so the undo fallback is a one-line change to `this.rebuildState(value)`.
  swapTo(id) {
    this.flush();
    this.tabId = id;
    const value = id == null ? "" : this.read(id);
    this.swapping = true;
    try {
      this.state.set_value(value);
    } finally {
      this.swapping = false;
    }
    this.empty = value === "";
  }

  prune() {
    if (checking()) return;
    try {
      const noteTabIds = [];
      for (let i = 0; i < localStorage.length; i++) {
        const id = tabIdFromKey(localStorage.key(i) ?? "");
        if (id != null) noteTabIds.push(id);
      }
      const { prune, next } = notesToPrune({
        noteTabIds,
        liveIds: liveTabIds(spaces()),
        machines: machines(),
        previous: this.previous,
      });
      for (const id of prune) {
        if (id !== this.tabId) localStorage.removeItem(noteKey(id));
      }
      this.previous = next;
    } catch {
      // Skip this pass; `previous` stays so the next pass cannot prune on stale evidence.
    }
  }

  async close(cx) {
    this.flush();
    try {
      await Promise.race([localStorage.flush(), cx.sleep(CLOSE_FLUSH_BUDGET_MS)]);
    } catch {
      // Best effort within the shutdown budget.
    }
  }

  onKeyDown(e, cx) {
    if (e.key === "escape") {
      this.handle.focus();
      cx.stop_propagation();
      return;
    }
    const direction = paneGoDirections().get(normalizeChord(e.keystroke));
    if (direction) {
      run("pane.go", { direction });
      cx.stop_propagation();
    }
  }

  render(cx) {
    const t = theme();
    const tab = activeTab(spaces());
    const activeId = tab?.id ?? null;

    if (activeId !== this.tabId && !this.swapScheduled) {
      this.swapScheduled = true;
      cx.timer.after(0, (cx) => {
        this.swapScheduled = false;
        const id = activeTab(spaces())?.id ?? null;
        if (id === this.tabId) return;
        this.swapTo(id);
        cx.notify();
      });
    }

    if (Object.values(syntaxFor(t)).join(",") !== this.syntaxKey && !this.rebuildScheduled) {
      this.rebuildScheduled = true;
      cx.timer.after(0, (cx) => {
        this.rebuildScheduled = false;
        this.rebuildState();
        cx.notify();
      });
    }

    const body = this.tabId == null
      ? div().p(12).text_color(t.dim).child("No tab")
      : v_flex().flex_1().min_h(0).relative()
        .child(Editor.new(this.state).flex_1().min_h(0))
        .when(this.empty, (el) => el.child(
          div().absolute().top(8).left(12).text_color(t.dim).child("Notes for this tab…"),
        ));

    return v_flex().id("session-notes").size_full().min_h(0).text_color(t.foreground).text_size(13)
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.onKeyDown(e, cx))
      .child(h_flex().h(32).flex_none().px(14).gap(8).items_center().text_size(12.5)
        .child(div().font_medium().child("Notes"))
        .child(div().flex_1().min_w(0).truncate().text_right().text_color(t.dim).child(tab?.name ?? "")))
      .child(body);
  }
}
