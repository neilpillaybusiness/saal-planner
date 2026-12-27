import type { MapNode, Slot } from '@/store/schema';

export function toOutline(root: MapNode): string {
  const walk = (n: MapNode, depth: number): string[] => [
    `${'  '.repeat(depth)}${depth ? '- ' : ''}${n.done ? '[x] ' : ''}${n.text}`, ...n.kids.flatMap((k) => walk(k, depth + 1)),
  ];
  return walk(root, 0).join('\n');
}

/** Reads indented text, bullet lists or markdown headings. Returns undefined for blank input. */
export function fromOutline(text: string, id: () => string, fallback = 'New map'): MapNode | undefined {
  const tops: MapNode[] = []; const stack: { level: number; node: MapNode }[] = []; let heading = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const hash = /^(#{1,6})\s+/.exec(raw);
    let level: number; let line: string;
    if (hash) { heading = hash[1].length; level = heading * 1000; line = raw.slice(hash[0].length); }
    else {
      level = heading * 1000 + 1 + /^\s*/.exec(raw)![0].replace(/\t/g, '    ').length;
      line = raw.trim().replace(/^([-*+•]|\d+[.)])\s+/, '');
    }
    const done = /^\[[xX]\]\s*/.test(line);
    const node: MapNode = { id: id(), text: line.replace(/^\[[ xX]?\]\s*/, '').trim().slice(0, 200), kids: [], ...(done ? { done: 1 as const } : {}) };
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    (stack.length ? stack[stack.length - 1].node.kids : tops).push(node);
    stack.push({ level, node });
  }
  if (!tops.length) return;
  const root = tops.length === 1 ? tops[0] : { id: id(), text: fallback, kids: tops };
  root.kids.forEach((k, i) => { k.slot = ((i % 8) + 1) as Slot; });
  return root;
}
