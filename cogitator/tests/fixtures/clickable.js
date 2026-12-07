import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { run } from "herdr";

export default class Clickable extends View {
  render() {
    return v_flex().child(
      div().id("row-1").on_click(() => run("focus", { address: "t1" })).tooltip("Focus t1").child("hello row"),
    ).child(div().id("blink").frames(["blink", " "], 530).loop("opacity", {}).accessibility_label("x"));
  }
}
