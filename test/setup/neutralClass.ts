/**
 * A Reaver with the neutral tactics build (ETH-038), for tests that need an adventurer who plays the
 * baseline exactly: the real Reaver now defaults to the Berserker role. Importing this file registers
 * the class (once per test file), and `NEUTRAL_REAVER` is its id.
 */
import { CLASS_REAVER, CLASSES, defineClass, defineTactic, NEUTRAL_PICKS, TACTICS } from '../../src/content';

export const NEUTRAL_REAVER = 'class.test_neutral';

if (!CLASSES.has(NEUTRAL_REAVER)) defineClass({ ...CLASS_REAVER, id: NEUTRAL_REAVER, name: 'Neutral', tactics: { ...NEUTRAL_PICKS } });

// The content check wants every class to have a class-only option (ETH-038): this one is the test class's own.
if (!TACTICS.has('tactic.test_neutral_role')) {
  defineTactic({
    id: 'tactic.test_neutral_role',
    name: 'Neutral role',
    description: 'A test-only class-only role: no rows, so it plays the baseline.',
    hint: 'Test only.',
    tags: [],
    axis: 'role',
    requires: { classes: [NEUTRAL_REAVER] },
  });
}
