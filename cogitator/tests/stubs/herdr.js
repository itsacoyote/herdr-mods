// Stand-in for Herdr's `herdr` module: tests set fields on `mock` and read back what the mod called.
const initial = () => ({
  spaces: [], agents: [], terminals: [], panes: [], home: null, machines: [], layout: {}, theme: {}, settings: {},
  window: { visible: true }, props: {}, checking: false,
  runCalls: [], orderCalls: [],
  clicks: {}, tooltips: {}, labels: {}, texts: [], svgs: [], fills: [], textColors: [], onSize: null, scrolls: [], hovers: {},
  roles: {}, selected: {}, positions: {}, svgBoxes: [], els: [], scrollX: [], tracked: {}, maxWidths: [], scrollTo: [],
});
export const mock = {
  ...initial(),
  reset() { Object.assign(mock, initial()); },
};

export const spaces = () => mock.spaces;
export const agents = () => mock.agents;
export const terminals = () => mock.terminals;
export const panes = () => mock.panes;
export const home = () => mock.home;
export const machines = () => mock.machines;
export const layout = () => mock.layout;
export const theme = () => mock.theme;
export const settings = () => mock.settings;
export const window = () => mock.window;
export const props = () => mock.props;
export const checking = () => mock.checking;
export const run = (name, args) => { mock.runCalls.push([name, args]); };
export const setAgentOrder = (list) => { mock.orderCalls.push(list); };
