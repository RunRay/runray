import { describe, expect, it } from 'vitest';
import type { RawSpan } from '../adapter.js';
import { durationBetween, extendContainers } from './span-time.js';

const span = (
  id: string,
  parentId: string | null,
  kind: RawSpan['kind'],
  startedAt: string,
  endedAt?: string,
): RawSpan => ({
  id,
  parentId,
  kind,
  name: id,
  status: 'ok',
  startedAt,
  ...(endedAt === undefined ? {} : { endedAt }),
  attributes: {},
  provenance: { file: 'x.jsonl' },
});

describe('durationBetween', () => {
  it('is never negative and absent without an end', () => {
    expect(
      durationBetween('2026-09-01T10:00:01Z', '2026-09-01T10:00:00Z'),
    ).toBe(0);
    expect(durationBetween('2026-09-01T10:00:00Z', undefined)).toBeUndefined();
  });
});

describe('extendContainers', () => {
  it('compares ends as instants, whatever their precision', () => {
    // as text '…:00Z' sorts after '…:00.500Z', so a string comparison left
    // the session ending before its child
    const session = span(
      's',
      null,
      'session',
      '2026-09-01T09:59:00Z',
      '2026-09-01T10:00:00Z',
    );
    const child = span(
      'a',
      's',
      'subagent',
      '2026-09-01T09:59:30Z',
      '2026-09-01T10:00:00.500Z',
    );
    extendContainers([session, child], () => false);
    expect(session.endedAt).toBe('2026-09-01T10:00:00.500Z');
    expect(session.durationMs).toBe(60_500);
  });

  it('does not move an end that is already later, in either precision', () => {
    const session = span(
      's',
      null,
      'session',
      '2026-09-01T09:59:00Z',
      '2026-09-01T10:00:01Z',
    );
    const child = span(
      'a',
      's',
      'subagent',
      '2026-09-01T09:59:30Z',
      '2026-09-01T10:00:00.500Z',
    );
    extendContainers([session, child], () => false);
    expect(session.endedAt).toBe('2026-09-01T10:00:01Z');
  });

  it('moves a start back only for the spans the predicate names', () => {
    const session = span(
      's',
      null,
      'session',
      '2026-09-01T10:00:00Z',
      '2026-09-01T10:01:00Z',
    );
    const early = span(
      'c',
      's',
      'tool_call',
      '2026-09-01T09:59:00Z',
      '2026-09-01T10:00:30Z',
    );
    extendContainers([session, early], () => false);
    expect(session.startedAt).toBe('2026-09-01T10:00:00Z');
    extendContainers([session, early], (s) => s.id === 'c');
    expect(session.startedAt).toBe('2026-09-01T09:59:00Z');
  });
});
