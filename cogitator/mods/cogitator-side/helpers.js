// An agent may not have reported a status yet, so its program marks it too.
const AGENT_STATUS = new Set(["working", "blocked", "idle", "done", "error"]);

const isAgent = (record) => AGENT_STATUS.has(record.status) || record.program?.agent === true;

// Returns a Map of space id to its rows in drawn order.
export function placeAgents(spaces, agents, terminals, panes) {
  const listed = new Map(agents.map((agent) => [agent.address, agent]));
  const records = new Map(
    terminals.filter((t) => typeof t?.address === "string" && t.address).map((t) => [t.address, t]),
  );
  const paneOf = new Map(panes.filter((p) => typeof p.terminal === "string").map((p) => [p.terminal, p]));
  const spaceOfTab = new Map(spaces.flatMap((space) => (space.tabs ?? []).map((tab) => [tab.id, space.id])));

  // Finished terminals still link their children upward; the seen set ends parent cycles.
  const ancestor = (address, hasRow) => {
    const seen = new Set([address]);
    let next = records.get(address)?.parent;
    while (typeof next === "string" && !seen.has(next)) {
      if (hasRow(next)) return next;
      seen.add(next);
      next = records.get(next)?.parent;
    }
    return null;
  };
  // Only a listed agent decides a space: pane-less helpers inherit it, and a kept one is shown only inside it.
  const spaceAbove = (address) => listed.get(ancestor(address, (a) => listed.has(a)))?.space;
  const isShownHelper = (address) => {
    const record = records.get(address);
    if (listed.has(address) || record?.state !== "live" || !isAgent(record)) return false;
    const space = spaceAbove(address);
    const pane = paneOf.get(address);
    return space !== undefined && (!pane || spaceOfTab.get(pane.tab) === space);
  };
  const hasRow = (address) => listed.has(address) || isShownHelper(address);

  const children = new Map();
  const nested = new Set();
  for (const [address, record] of records) {
    const agent = listed.get(address);
    if (record.state !== "live" || (agent ? agent.space !== spaceAbove(address) : !isShownHelper(address))) continue;
    const parent = ancestor(address, hasRow);
    if (parent === null) continue;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(address);
    nested.add(address);
  }

  const rows = new Map(spaces.map((space) => [space.id, []]));
  const drawn = new Set();
  const draw = (root) => {
    const space = rows.get(listed.get(root).space);
    const stack = [{ address: root, parent: null, depth: 0 }];
    while (stack.length) {
      const { address, parent, depth } = stack.pop();
      if (drawn.has(address)) continue;
      drawn.add(address);
      space?.push({
        agent: listed.get(address) ?? null,
        terminal: records.get(address) ?? null,
        pane: paneOf.get(address) ?? null,
        parent,
        depth,
      });
      for (const child of [...(children.get(address) ?? [])].reverse()) {
        stack.push({ address: child, parent: address, depth: Math.min(depth + 1, 2) });
      }
    }
  };
  for (const address of listed.keys()) if (!nested.has(address)) draw(address);
  // Agents that are each other's parent have no root among them.
  for (const address of listed.keys()) if (!drawn.has(address)) draw(address);
  return rows;
}
