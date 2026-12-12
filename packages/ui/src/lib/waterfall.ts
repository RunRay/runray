/**
 * Waterfall layout (03-design.md §4.2), kept pure so it is testable and the
 * component stays a thin renderer. Input spans arrive normalizer-ordered
 * (deterministic); this module only derives visibility, concurrency lanes,
 * and the shared time scale — bar geometry is startedAt/durationMs, nothing
 * else.
 */

import type { Insight, Run, Span } from '@runray/schema';

/** Bracket segment marking consecutive siblings whose time ranges overlap. */
export type LaneMark = 'start' | 'mid' | 'end' | null;

export interface WaterfallRow {
  span: Span;
  hasChildren: boolean;
  /** This span's subtree is collapsed behind it. */
  collapsed: boolean;
  /** Number of spans hidden by the collapse (0 when expanded). */
  hiddenDescendants: number;
  lane: LaneMark;
}

export interface TimeRange {
  /** Epoch ms of the earliest span start. */
  start: number;
  /** Epoch ms of the latest span end; always > start. */
  end: number;
}

export function spanStartMs(span: Span): number {
  return Date.parse(span.startedAt);
}

export function spanEndMs(span: Span): number {
  return spanStartMs(span) + (span.durationMs ?? 0);
}

export function computeTimeRange(spans: readonly Span[]): TimeRange {
  let start = Number.POSITIVE_INFINITY;
  let end = Number.NEGATIVE_INFINITY;
  for (const span of spans) {
    start = Math.min(start, spanStartMs(span));
    end = Math.max(end, spanEndMs(span));
  }
  if (!Number.isFinite(start)) return { start: 0, end: 1 };
  // Degenerate zero-length runs still need a non-zero scale.
  return { start, end: end > start ? end : start + 1 };
}

/** Children keyed by parent id, preserving normalizer order. */
export function buildChildrenMap(
  spans: readonly Span[],
): Map<string | null, Span[]> {
  const map = new Map<string | null, Span[]>();
  for (const span of spans) {
    const list = map.get(span.parentId);
    if (list === undefined) map.set(span.parentId, [span]);
    else list.push(span);
  }
  return map;
}

/**
 * `/` filter: spans whose name matches the query, plus all their ancestors
 * so the tree stays readable. `null` = no filtering (empty query).
 */
export function matchingSpanIds(
  spans: readonly Span[],
  query: string,
): ReadonlySet<string> | null {
  const q = query.trim().toLowerCase();
  if (q === '') return null;
  const byId = new Map(spans.map((s) => [s.id, s]));
  const keep = new Set<string>();
  for (const span of spans) {
    if (!span.name.toLowerCase().includes(q)) continue;
    let cursor: Span | undefined = span;
    while (cursor !== undefined && !keep.has(cursor.id)) {
      keep.add(cursor.id);
      cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId);
    }
  }
  return keep;
}

/**
 * Depth-first flatten of the visible tree. Collapsed ids hide their whole
 * subtree behind the holder row; sibling groups whose time ranges overlap
 * get lane marks so the renderer can draw the concurrency bracket.
 * `visibleIds` (from the `/` filter) drops everything outside the set.
 */
export function flattenVisible(
  run: Pick<Run, 'spans'>,
  collapsedIds: ReadonlySet<string>,
  visibleIds?: ReadonlySet<string>,
): WaterfallRow[] {
  const childrenMap = buildChildrenMap(run.spans);
  const rows: WaterfallRow[] = [];

  const countSubtree = (id: string): number => {
    const children = childrenMap.get(id) ?? [];
    let n = children.length;
    for (const child of children) n += countSubtree(child.id);
    return n;
  };

  const visit = (siblings: readonly Span[]) => {
    const shown =
      visibleIds === undefined
        ? siblings
        : siblings.filter((s) => visibleIds.has(s.id));
    const lanes = laneMarks(shown);
    shown.forEach((span, i) => {
      const children = childrenMap.get(span.id) ?? [];
      const collapsed = collapsedIds.has(span.id) && children.length > 0;
      rows.push({
        span,
        hasChildren: children.length > 0,
        collapsed,
        hiddenDescendants: collapsed ? countSubtree(span.id) : 0,
        lane: lanes[i] ?? null,
      });
      if (!collapsed && children.length > 0) visit(children);
    });
  };

  visit(childrenMap.get(null) ?? []);
  return rows;
}

/**
 * Consecutive siblings form one concurrent group while each next span starts
 * before the group's running max end. Groups of one get no mark.
 */
export function laneMarks(siblings: readonly Span[]): LaneMark[] {
  const marks: LaneMark[] = new Array(siblings.length).fill(null);
  let groupStart = 0;
  let groupMaxEnd = Number.NEGATIVE_INFINITY;

  const closeGroup = (endExclusive: number) => {
    const size = endExclusive - groupStart;
    if (size >= 2) {
      marks[groupStart] = 'start';
      for (let j = groupStart + 1; j < endExclusive - 1; j++) marks[j] = 'mid';
      marks[endExclusive - 1] = 'end';
    }
  };

  siblings.forEach((span, i) => {
    const start = spanStartMs(span);
    if (i > 0 && start < groupMaxEnd) {
      groupMaxEnd = Math.max(groupMaxEnd, spanEndMs(span));
      return;
    }
    closeGroup(i);
    groupStart = i;
    groupMaxEnd = spanEndMs(span);
  });
  closeGroup(siblings.length);
  return marks;
}

/** Ids for the "collapse all subagents" quick action. */
export function subagentSpanIds(spans: readonly Span[]): string[] {
  return spans.filter((s) => s.kind === 'subagent').map((s) => s.id);
}

const NO_RAILS: readonly number[] = [];

/**
 * Delegation rails: for each span, the depths of the subagent spans it sits
 * inside (proper ancestors, outermost first). Bars are placed by time across
 * the full row, so without a rail per enclosing subagent the only sign of
 * nesting is the caret's indent. Each parent chain resolves on its own, so
 * the result doesn't depend on span order: the normalizer sorts by start
 * time, and a child that starts with its subagent (or before it, on a skewed
 * clock) can come first. Siblings share their parent's array, so a run
 * allocates one per subagent, not one per span.
 */
export function subagentRails(
  spans: readonly Span[],
): Map<string, readonly number[]> {
  const byId = new Map(spans.map((s) => [s.id, s]));
  const rails = new Map<string, readonly number[]>();
  const childRails = new Map<string, readonly number[]>();
  // the normalizer has broken every parent cycle, so the walk ends
  const railsOf = (span: Span): readonly number[] => {
    const known = rails.get(span.id);
    if (known !== undefined) return known;
    const parent = span.parentId === null ? undefined : byId.get(span.parentId);
    let inside = NO_RAILS;
    if (parent !== undefined) {
      const shared = childRails.get(parent.id);
      if (shared === undefined) {
        const above = railsOf(parent);
        inside = parent.kind === 'subagent' ? [...above, parent.depth] : above;
        childRails.set(parent.id, inside);
      } else {
        inside = shared;
      }
    }
    rails.set(span.id, inside);
    return inside;
  };
  for (const span of spans) railsOf(span);
  return rails;
}

/**
 * Subtree economics rollup (D3): cost/tokens/llm-call count of every span's
 * subtree, in O(n): the spans are walked down from the roots, and that walk
 * read backwards folds each span into its parent after its own subtree is
 * complete. The order the spans arrive in is not relied on. The normalizer
 * sorts by start time and then by id, so a child that starts in the same
 * millisecond as its parent can stand before it (the first model call of a
 * Codex turn does, and so do spans of the other sources), and a fold over
 * the list as it came left such a child out of every total above its
 * parent. Cost counts priced spans only (the same
 * `costSource !== 'unknown'` convention as core rollups); excluded calls
 * surface as `unpricedCalls` so badges stay honest ("Σ $4.12 · +2
 * unpriced"). Waterfall container rows (subagent, session) render these —
 * a collapsed subagent is no longer economically opaque.
 */
export interface SubtreeRollup {
  costUSD: number;
  /** llm calls excluded from the dollar figure (costSource unknown). */
  unpricedCalls: number;
  /** Full token quad (incl. reasoning) across the subtree's llm calls. */
  tokens: number;
  llmCalls: number;
}

export function subtreeRollups(
  spans: readonly Span[],
): Map<Span, SubtreeRollup> {
  const rollups = new Map<Span, SubtreeRollup>();
  // A child hangs on the first span with its parent's id. Ids are not
  // guaranteed unique across a run (an imported trace can repeat one), so
  // totals are kept per span object: two spans that share an id are two
  // rows, each counted once, and a child is counted under one of them.
  const firstById = new Map<string, Span>();
  for (const span of spans) {
    if (!firstById.has(span.id)) firstById.set(span.id, span);
  }
  // every span's own figures, and who hangs on whom
  const childrenOf = new Map<Span, Span[]>();
  const walk: Span[] = [];
  for (const span of spans) {
    if (rollups.has(span)) continue; // the same object listed twice
    const own = { costUSD: 0, unpricedCalls: 0, tokens: 0, llmCalls: 0 };
    rollups.set(span, own);
    if (span.kind === 'llm_call' && span.llm !== undefined) {
      own.llmCalls += 1;
      const t = span.llm.tokens;
      own.tokens +=
        t.input + t.output + t.cacheRead + t.cacheWrite + (t.reasoning ?? 0);
      if (span.llm.costSource === 'unknown') own.unpricedCalls += 1;
      else own.costUSD += span.llm.costUSD ?? 0;
    }
    const parent =
      span.parentId === null ? undefined : firstById.get(span.parentId);
    if (parent !== undefined && parent !== span) {
      const siblings = childrenOf.get(parent);
      if (siblings === undefined) childrenOf.set(parent, [span]);
      else siblings.push(span);
    } else walk.push(span); // a root: the walk starts here
  }
  // down from the roots: a span is reached after its parent, always
  for (let i = 0; i < walk.length; i++) {
    for (const child of childrenOf.get(walk[i] as Span) ?? []) {
      walk.push(child);
    }
  }
  // and back up: each span into its parent, its own subtree already whole
  for (let i = walk.length - 1; i >= 0; i--) {
    const span = walk[i] as Span;
    const own = rollups.get(span);
    const parent =
      span.parentId === null ? undefined : firstById.get(span.parentId);
    if (own === undefined || parent === undefined || parent === span) continue;
    const into = rollups.get(parent);
    if (into === undefined) continue;
    into.costUSD += own.costUSD;
    into.unpricedCalls += own.unpricedCalls;
    into.tokens += own.tokens;
    into.llmCalls += own.llmCalls;
  }
  // display rounding once, at the boundary
  for (const rollup of rollups.values()) {
    rollup.costUSD = Math.round(rollup.costUSD * 1e6) / 1e6;
  }
  return rollups;
}

/**
 * The collapsed ids that hide any of `targets` — their proper ancestors
 * present in `collapsed`. Expanding exactly these reveals the targets
 * (insight evidence, a deep-linked span) without touching unrelated
 * collapsed subtrees.
 */
export function collapsedAncestorsOf(
  spans: readonly Span[],
  targets: ReadonlySet<string>,
  collapsed: ReadonlySet<string>,
): Set<string> {
  if (targets.size === 0 || collapsed.size === 0) return new Set();
  return collapsedAbove(
    new Map(spans.map((s) => [s.id, s])),
    targets,
    collapsed,
  );
}

function collapsedAbove(
  byId: ReadonlyMap<string, Span>,
  targets: Iterable<string>,
  collapsed: ReadonlySet<string>,
): Set<string> {
  const out = new Set<string>();
  for (const id of targets) {
    let cursor = byId.get(id);
    while (cursor !== undefined && cursor.parentId !== null) {
      cursor = byId.get(cursor.parentId);
      if (cursor !== undefined && collapsed.has(cursor.id)) out.add(cursor.id);
    }
  }
  return out;
}

/** Severity order for worst-first sorting (critical > warning > info). */
export const SEVERITY_RANK: Record<Insight['severity'], number> = {
  info: 0,
  warning: 1,
  critical: 2,
};

/** Worst first: severity, then estimated waste, then id. */
function worstFirst(a: Insight, b: Insight): number {
  return (
    SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
    (b.estimatedWasteUSD ?? 0) - (a.estimatedWasteUSD ?? 0) ||
    (a.id < b.id ? -1 : 1)
  );
}

/**
 * Findings keyed by evidence span id, each list worst-first (severity, then
 * estimated waste, then id) — the waterfall's per-row finding marker and
 * the Inspector's Activity | Finding switch both read from this.
 */
export function insightsBySpan(
  insights: readonly Insight[],
): Map<string, Insight[]> {
  const map = new Map<string, Insight[]>();
  for (const insight of insights) {
    for (const id of insight.spanIds) {
      const list = map.get(id);
      if (list === undefined) map.set(id, [insight]);
      else list.push(insight);
    }
  }
  for (const list of map.values()) list.sort(worstFirst);
  return map;
}

/**
 * Findings a collapsed row hides, keyed by that row's id, worst first: the
 * ones whose evidence lies entirely among its hidden descendants. A finding
 * with any evidence elsewhere — the row itself, or a row outside — still
 * shows there, so pinning it on this row would blame the subtree for work
 * that is mostly not its own (a session-wide context bloat with one call
 * inside a subagent). The row shows a count and the worst severity, never
 * a dollar total: burned and opportunity estimates do not add up. Every
 * collapsed ancestor that hides all the evidence gets an entry; only the
 * outermost is on screen.
 */
export function hiddenFindings(
  spans: readonly Span[],
  insights: readonly Insight[],
  collapsed: ReadonlySet<string>,
): Map<string, Insight[]> {
  const out = new Map<string, Insight[]>();
  if (collapsed.size === 0 || insights.length === 0) return out;
  const byId = new Map(spans.map((s) => [s.id, s]));
  for (const insight of insights) {
    const evidence = insight.spanIds.filter((id) => byId.has(id));
    let holders: Set<string> | undefined;
    for (const id of evidence) {
      const above = collapsedAbove(byId, [id], collapsed);
      holders =
        holders === undefined
          ? above
          : new Set([...holders].filter((h) => above.has(h)));
      if (holders.size === 0) break;
    }
    for (const holder of holders ?? []) {
      const list = out.get(holder);
      if (list === undefined) out.set(holder, [insight]);
      else list.push(insight);
    }
  }
  for (const list of out.values()) list.sort(worstFirst);
  return out;
}
