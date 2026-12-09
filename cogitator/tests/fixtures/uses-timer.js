import { View } from "gpui-kit";

export default class UsesTimer extends View {
  render(cx) {
    cx.timer.every(1000, () => {});
  }
}
