// Per-tab Markdown notes, saved to localStorage under note:<tabId>.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { spaces, machines, theme, settings, nextCommand, checking } from "herdr";
import { noteKey, tabIdFromKey, activeTab, liveTabIds, notesToPrune } from "./notes.js";

const SAVE_DELAY_MS = 300;
const PRUNE_INTERVAL_MS = 30000;

// Every key is set: unset ones fall back to a dark-only built-in palette.
const syntaxFor = (t) => ({
  keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3,
  number: t.ansi1, constant: t.ansi6, boolean: t.ansi6, "string.escape": t.ansi6,
  variable: t.foreground, operator: t.dim, punctuation: t.dim,
  heading: t.accent, strong: t.foreground, emphasis: t.foreground, list: t.accent,
  code: t.ansi2, quote: t.dim, link: t.ansi4,
});

const syntaxSignature = (syntax) => Object.values(syntax).join(",");

const tabById = (id) =>
  spaces().flatMap((space) => space.tabs).find((tab) => tab.id === id) ?? null;

export default class SessionNotes extends View {
  init(_props, cx) {
    this.tabId = activeTab(spaces())?.id ?? null;
    this.swapping = false;
    this.swapScheduled = false;
    this.rebuildScheduled = false;
    this.dirty = false;
    this.editorFocused = false;
    this.readFailedId = null;
    this.saveTask = null;
    this.previous = undefined;
    this.state = null;
    this.buildState(this.read(this.tabId));

    if (checking()) return;
    cx.timer.every(PRUNE_INTERVAL_MS, () => this.prune());
    cx.spawn(async (acx) => {
      for (;;) {
        const command = await nextCommand();
        try {
          if (command === "focus" && this.tabId != null) this.state.focus();
        } catch (e) {
          console.log(`session-notes: ${command} failed: ${e}`);
        }
        acx.notify();
      }
    });
  }

  read(id) {
    if (id == null) return "";
    try {
      const text = localStorage.getItem(noteKey(id)) ?? "";
      if (this.readFailedId === id) this.readFailedId = null;
      return text;
    } catch (e) {
      // Editing an unread note would overwrite the stored one, so edits are ignored for this tab.
      this.readFailedId = id;
      console.log(`session-notes: read failed for ${id}: ${e}`);
      return "";
    }
  }

  buildState(value, selection) {
    const syntax = syntaxFor(theme());
    this.syntaxKey = syntaxSignature(syntax);
    const state = EditorState.new({ language: "markdown", value, line_numbers: false, soft_wrap: true, syntax });
    if (selection) state.set_selected_range(selection);
    state.on("change", (_e, cx) => this.onChange(cx));
    state.on("focus", (_e, cx) => {
      this.editorFocused = true;
      cx.notify();
    });
    state.on("blur", (_e, cx) => {
      this.editorFocused = false;
      this.flush();
      cx.notify();
    });
    this.state = state;
    this.empty = value === "";
  }

  rebuildState(value, selection) {
    const old = this.state;
    const hadFocus = this.editorFocused;
    this.buildState(value ?? old.value(), selection ?? old.selected_range());
    old.release();
    if (hadFocus) this.state.focus();
  }

  onChange(cx) {
    if (this.swapping || this.tabId == null || this.tabId === this.readFailedId) return;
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
    if (id !== this.tabId || !this.dirty) return;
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
    } catch (e) {
      console.log(`session-notes: save failed for ${id}: ${e}`);
    }
  }

  swapTo(id) {
    this.flush();
    this.tabId = id;
    const value = this.read(id);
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
      const { prune: stale, next } = notesToPrune({
        noteTabIds,
        liveIds: liveTabIds(spaces()),
        machines: machines(),
        previous: this.previous,
      });
      for (const id of stale) {
        if (id !== this.tabId) localStorage.removeItem(noteKey(id));
      }
      this.previous = next;
    } catch (e) {
      // Start over: after an error, pruning needs two fresh matching passes.
      this.previous = undefined;
      console.log(`session-notes: prune failed: ${e}`);
    }
  }

  async close() {
    this.flush();
    try {
      await localStorage.flush();
    } catch (e) {
      console.log(`session-notes: flush on close failed: ${e}`);
    }
  }

  render(cx) {
    const t = theme();
    const s = settings();
    const activeId = activeTab(spaces())?.id ?? null;

    if (activeId !== this.tabId && !this.swapScheduled) {
      this.swapScheduled = true;
      cx.timer.after(0, (acx) => {
        this.swapScheduled = false;
        const id = activeTab(spaces())?.id ?? null;
        if (id === this.tabId) return;
        this.swapTo(id);
        acx.notify();
      });
    }

    if (syntaxSignature(syntaxFor(t)) !== this.syntaxKey && !this.rebuildScheduled) {
      this.rebuildScheduled = true;
      cx.timer.after(0, (acx) => {
        this.rebuildScheduled = false;
        this.rebuildState();
        acx.notify();
      });
    }

    const body = this.tabId == null
      ? div().px(14).py(12).text_color(t.dim).child("No tab selected")
      : v_flex().flex_1().min_h(0).relative()
        .child(Editor.new(this.state).font_family(s.font_family).text_size(s.font_size).flex_1().min_h(0))
        .when(this.empty, (el) => el.child(
          div().absolute().top(8).left(12).font_family(s.font_family).text_size(s.font_size)
            .text_color(t.dim).child("Notes for this tab…"),
        ));

    return v_flex().id("session-notes").size_full().min_h(0).overflow_hidden()
      .role("complementary").accessibility_label("Session notes").text_color(t.foreground).text_size(13)
      .on_mouse_down("left", () => {
        if (this.tabId != null && !this.editorFocused) this.state.focus();
      })
      .on_key_down((e, kcx) => {
        if (e.keystroke === "escape" && this.editorFocused) {
          this.state.blur();
          kcx.stop_propagation();
        }
      })
      .child(h_flex().h(32).flex_none().px(14).gap(8).items_center().text_size(12.5)
        .child(div().font_medium().text_color(this.editorFocused ? t.accent : t.foreground).child("Notes"))
        .child(div().flex_1().min_w(0).truncate().text_right().text_color(t.dim)
          .child(tabById(this.tabId)?.name ?? "")))
      .child(body);
  }
}
