import { View, div } from "gpui-kit";
import { theme } from "herdr";

export default class CogitatorTabs extends View {
  render() {
    const t = theme();
    return div().size_full().px(10).items_center().flex().text_color(t.foreground).child("cogitator-tabs smoke");
  }
}
