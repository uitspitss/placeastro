import { describe, expect, it } from 'vitest';
import {
  type Migration,
  assertAscending,
  assertNoTableDrop,
  pendingMigrations,
  readMigrations,
} from './migrations.ts';

const migration = (tag: string, createdAt: number, sql = ''): Migration => ({
  tag,
  createdAt,
  hash: `hash-${tag}`,
  sql,
});
const applied = ({ hash, createdAt }: Migration) => ({ hash, createdAt });

const a = migration('0000_a', 10);
const b = migration('0001_b', 20);
const c = migration('0002_c', 30);

describe('assertAscending', () => {
  it('リポジトリのマイグレーションは生成時刻の昇順に並んでいる', () => {
    const migrations = readMigrations();
    expect(migrations.length).toBeGreaterThan(0);
    expect(() => assertAscending(migrations)).not.toThrow();
  });

  it.each([
    ['前より古い', 15],
    ['前と同じ', 20],
  ])('生成時刻が%sマイグレーションを拒む', (_, createdAt) => {
    expect(() =>
      assertAscending([a, b, migration('0002_c', createdAt)]),
    ).toThrow('0002_c');
  });
});

describe('pendingMigrations', () => {
  it('本番に記録のないものだけを返す', () => {
    expect(pendingMigrations([a, b, c], [applied(a)])).toEqual([b, c]);
  });

  it('すべて適用済みなら空を返す', () => {
    expect(pendingMigrations([a, b], [a, b].map(applied))).toEqual([]);
  });

  it('適用済みのものより前に未適用のものがあれば拒む', () => {
    expect(() => pendingMigrations([a, b, c], [a, c].map(applied))).toThrow(
      '0001_b',
    );
  });

  it('適用した後に中身が変わっていれば拒む', () => {
    expect(() =>
      pendingMigrations([a, b], [applied(a), { hash: 'old', createdAt: 20 }]),
    ).toThrow('0001_b');
  });

  it('リポジトリにないものが本番に適用されていれば拒む', () => {
    expect(() => pendingMigrations([a], [a, b].map(applied))).toThrow(
      'hash-0001_b',
    );
  });
});

describe('assertNoTableDrop', () => {
  it.each(['DROP TABLE `users`;', 'drop  table users;', 'DROP\nTABLE users;'])(
    '%j を含むマイグレーションを拒む',
    (sql) => {
      expect(() =>
        assertNoTableDrop([a, migration('0001_b', 20, sql)]),
      ).toThrow('0001_b');
    },
  );

  it('テーブルを消さないマイグレーションは通す', () => {
    expect(() =>
      assertNoTableDrop([
        migration('0000_a', 10, 'CREATE TABLE a (id text);'),
        migration('0001_b', 20, 'DROP INDEX a_idx;'),
      ]),
    ).not.toThrow();
  });
});
