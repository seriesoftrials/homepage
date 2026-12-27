import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSequence } from '../grainy/assets/serial-ribbon-sequence/sequence.js';

test('the landing ribbon and the cycle share the shape but animate independently', t => {
  const hero = createSequence({ initialProgress: 1 });
  const cycle = createSequence({ initialProgress: 1 });
  t.after(() => { hero.dispose(); cycle.dispose(); });

  const rest = hero.geometry.attributes.position.array.slice();
  cycle.update(.72);
  assert.deepEqual(hero.geometry.attributes.position.array, rest);
  assert.notDeepEqual(cycle.geometry.attributes.position.array, rest);
  cycle.update(1);
  assert.deepEqual(cycle.geometry.attributes.position.array, rest);
});

test('starting at the finished S preserves forward and backward seeks', t => {
  const direct = createSequence({ initialProgress: 1 });
  const fromStart = createSequence();
  t.after(() => { direct.dispose(); fromStart.dispose(); });

  for (const progress of [1, .73, .13, 0, .27, .86, 1]) {
    direct.update(progress);
    fromStart.update(progress);
    for (const name of ['position', 'normal']) {
      assert.deepEqual(direct.geometry.attributes[name].array, fromStart.geometry.attributes[name].array);
    }
    assert.deepEqual(direct.group.quaternion.toArray(), fromStart.group.quaternion.toArray());
  }
});
