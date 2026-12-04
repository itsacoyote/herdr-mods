// Stand-in for Herdr's `herdr` module: tests set `mock` and read back what the mod called.
export const mock = {
  agents: [], terminals: [], shared: {}, props: {}, execCalls: [], execImpl: null,
  visible: true, checking: false, overlays: 0, cmds: 0, home: "/home/x/.herdr",
};
export const agents = () => mock.agents;
export const terminals = () => mock.terminals;
export const spaces = () => [];
export const panes = () => [];
export const focused = () => null;
export const settings = () => ({});
export const theme = () => ({});
export const props = () => mock.props;
export const shared = (k) => mock.shared[k] ?? null;
export const setShared = (k, v) => { mock.shared[k] = v; };
export const run = () => {};
export const checking = () => mock.checking;
export const nextCommand = () => { mock.cmds++; return new Promise(() => {}); };
export const openOverlay = () => { mock.overlays++; };
export const closeOverlay = () => {};
export const layout = () => ({});
export const appHome = () => mock.home;
export const window = () => ({ visible: mock.visible });
export const exec = async (cmd, args, opts) => {
  mock.execCalls.push({ cmd, args, opts });
  return mock.execImpl(cmd, args, opts);
};
