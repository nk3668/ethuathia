import { createRun, step } from '../src/sim';
import { buildHeadlessConfig, headlessParty } from './headless/config';
const specs = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=') as [string, string]));
for (const [name, spec] of Object.entries(specs)) {
  for (const range of name === 'skirmisher' ? ['tactic.front_line', 'default'] : ['default']) {
    const counts: Record<string, number> = {};
    let turns = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const options = { upgrades: ['upgrade.training_grounds'], party: headlessParty(4, 'class.outrider'), talents: spec, ...(range === 'default' ? {} : { range }) };
      const state = createRun(buildHeadlessConfig(options as never, seed), seed);
      for (let i = 0; i < 6000; i++) {
        const ev = step(state, []);
        turns++;
        let ended = false;
        for (const e of ev) {
          if (e.type === 'abilityUsed') counts[e.ability] = (counts[e.ability] ?? 0) + 1;
          if (e.type === 'runEnded') ended = true;
        }
        if (ended) break;
      }
    }
    console.log(name, range, 'steps', turns, JSON.stringify(Object.fromEntries(Object.entries(counts).filter(([k]) => k.startsWith('ability.outrider_') || k.includes('aimed') || k.includes('bandage')))));
  }
}
