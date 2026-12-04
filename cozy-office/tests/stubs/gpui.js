// Stand-in for gpui-kit and gpui-base: every element call returns another chainable no-op.
const chain = () => new Proxy(function () {}, {
  get: (_target, key) => (key === Symbol.toPrimitive ? () => "" : chain()),
  apply: () => chain(),
});
export class View {}
export const div = () => chain();
export const image = () => chain();
export const v_flex = () => chain();
export const h_flex = () => chain();
