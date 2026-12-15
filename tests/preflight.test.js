import test from 'node:test';import assert from 'node:assert/strict';import {inspect} from '../scripts/preflight.mjs';
test('lokale Importziele, Lockfile und Migrationsreferenzen konsistent',()=>{const r=inspect();assert.deepEqual(r.errors,[]);assert.ok(r.migrations>=47);assert.ok(r.imports>0)});
