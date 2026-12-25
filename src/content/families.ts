/**
 * Monster families (ETH-042): the kinds of creature that live together, such as vermin or
 * mossfolk. Every monster def names one in `family`. A family is a Codex group and a spawn-weight
 * key: a dungeon or stratum ecology can list a family's key (its id without the `family.` prefix,
 * e.g. `vermin`) in `allowTags`, `denyTags` and `tagWeights`, exactly like a monster tag, because
 * the spawn code reads a monster's family as one more tag (`ecologyTagsOf` in `src/sim/combat`).
 * For that reason a family key may never equal a monster tag (`monsterTagProblems`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import type { MonsterDef } from './monsters';
import { defShape, glyphSchema } from './schema';
import type { Glyph } from './schema';

export interface FamilyDef extends Def {
  /** The Codex group heading for the family's monsters, e.g. `Vermin`. */
  readonly plural: string;
  /** A sample glyph for the Codex list. */
  readonly glyph: Glyph;
}

export const FAMILIES = new Registry<FamilyDef>('family');

export const FAMILY_KIND: ContentKind<FamilyDef> = {
  registry: FAMILIES,
  schema: z.strictObject({
    ...defShape('family'),
    plural: z.string().min(1, 'must not be empty'),
    glyph: glyphSchema,
  }),
};

/** Registers a family and returns it. Its shape is checked by `validateContent`. */
export function defineFamily(def: FamilyDef): FamilyDef {
  return FAMILIES.register(def);
}

/** The spawn-weight key of a family: its id without the `family.` prefix (`family.tunnel_beasts` gives `tunnel_beasts`). */
export function familyKey(id: string): string {
  return id.startsWith('family.') ? id.slice('family.'.length) : id;
}

/** The spawn-weight key of a single monster: its id without the `monster.` prefix (`monster.moss_tender` gives `moss_tender`), so an ecology can name one monster (ETH-235). */
export function monsterKey(id: string): string {
  return id.startsWith('monster.') ? id.slice('monster.'.length) : id;
}

/**
 * The tags an ecology or a template reads on a def: its own, plus its family key ("vermin") and its
 * own monster key ("moss_tender"), so a family or one monster can be allowed, denied, weighted or
 * fitted like a tag (ETH-042, ETH-235). A monster's own key in `tagWeights` replaces the product
 * of its other weights (`monsterWeightAt`), so one monster can be set apart from its family.
 */
export function ecologyTagsOf(def: Pick<MonsterDef, 'id' | 'tags' | 'family'>): readonly string[] {
  return [...def.tags, familyKey(def.family), monsterKey(def.id)];
}

/** True if an ecology's tag lists let `def` live under it. Weights and Danger are the caller's to check. */
export function ecologyAdmits(
  def: Pick<MonsterDef, 'id' | 'tags' | 'family'>,
  ecology?: { readonly allowTags?: readonly string[]; readonly denyTags?: readonly string[] },
): boolean {
  if (ecology === undefined) return true;
  const tags = ecologyTagsOf(def);
  if (ecology.allowTags !== undefined && !ecology.allowTags.some((t) => tags.includes(t))) return false;
  return ecology.denyTags === undefined || !ecology.denyTags.some((t) => tags.includes(t));
}

/** Problem lines for a monster whose `tags` hold a family key, which would make a tag weight ambiguous. */
export function monsterTagProblems(tags: readonly string[]): string[] {
  const keys = FAMILIES.all().map((f) => familyKey(f.id));
  return tags.filter((t) => keys.includes(t)).map((t) => `tag "${t}" is also a family key; rename the tag`);
}

export const FAMILY_VERMIN = defineFamily({
  id: 'family.vermin',
  name: 'Vermin',
  plural: 'Vermin',
  description: 'Rats, badgers, mites and bats that moved into the workings once the miners left. They are many, hungry and not subtle.',
  hint: 'Small, hungry things that nest wherever the lamplight gives out.',
  tags: ['family'],
  glyph: { ch: 'r', color: '#b8a48c' },
});

export const FAMILY_MOSSFOLK = defineFamily({
  id: 'family.mossfolk',
  name: 'Mossfolk',
  plural: 'Mossfolk',
  description: 'Knee-high folk of the damp upper tunnels, bearded with living moss. They crowd together and the old ones tend the young.',
  hint: 'Crowds of damp little folk with green beards.',
  tags: ['family'],
  glyph: { ch: 'g', color: '#7fae5a' },
});

export const FAMILY_FUNGI = defineFamily({
  id: 'family.fungi',
  name: 'Fungi',
  plural: 'Fungi',
  description: 'Toadstools and shelf-fungi that drift or stand in the wet dark. Some of them have learned to defend themselves.',
  hint: 'Pale caps glowing in damp corners.',
  tags: ['family'],
  glyph: { ch: 'F', color: '#e6c85c' },
});

export const FAMILY_BOGKIN = defineFamily({
  id: 'family.bogkin',
  name: 'Bogkin',
  plural: 'Bogkin',
  description: 'Amphibians of the sumps and tarns that spit and croak from across a chamber and keep away from anyone who closes in.',
  hint: 'Wet croaks and splashes from standing water.',
  tags: ['family'],
  glyph: { ch: 't', color: '#8fa34a' },
});

export const FAMILY_DELVERS = defineFamily({
  id: 'family.delvers',
  name: 'Delvers',
  plural: 'Delvers',
  description: 'What is left of the mine crews: organized small folk who fight in warbands, each with a job to do.',
  hint: 'A low hum and the tramp of a crew still working a shift.',
  tags: ['family'],
  glyph: { ch: 'H', color: '#c298d9' },
});

export const FAMILY_CONSTRUCTS = defineFamily({
  id: 'family.constructs',
  name: 'Constructs',
  plural: 'Constructs',
  description: 'Machines and timber frames of the old mine, still following orders nobody remembers giving. Nothing living about them to poison or frighten.',
  hint: 'Riveted plate and creaking gears in the deep galleries.',
  tags: ['family'],
  glyph: { ch: 'C', color: '#b59461' },
});

export const FAMILY_TUNNEL_BEASTS = defineFamily({
  id: 'family.tunnel_beasts',
  name: 'Tunnel beasts',
  plural: 'Tunnel beasts',
  description: 'Hunters bred by the dark of the galleries: long-limbed, quick and quiet, built for running prey down in the narrow ways.',
  hint: 'Soft pads and a hiss in the narrow ways.',
  tags: ['family'],
  glyph: { ch: 'd', color: '#8a9bb0' },
});

export const FAMILY_RESTLESS_DEAD = defineFamily({
  id: 'family.restless_dead',
  name: 'Restless dead',
  plural: 'Restless dead',
  description: 'The dead of the mine who would not lie still: watchmen, singers and wisps of burial-mist, patient and hard to frighten.',
  hint: 'Cold air and the creak of dry joints from the deepest halls.',
  tags: ['family'],
  glyph: { ch: 'U', color: '#a8b6c2' },
});

export const FAMILY_GIANTS = defineFamily({
  id: 'family.giants',
  name: 'Giants',
  plural: 'Giants',
  description: 'Hulking things of stone and muscle that live in the deepest halls. Slow to move, slow to fall and heavy of hand.',
  hint: 'Slow footsteps that shake dust from the vaulting.',
  tags: ['family'],
  glyph: { ch: 'B', color: '#c7714f' },
});

export const FAMILY_FLOODBORN = defineFamily({
  id: 'family.floodborn',
  name: 'Floodborn',
  plural: 'Floodborn',
  description: 'Things of the standing water that were never anything else, and feed on whatever wades. Water does not slow them.',
  hint: 'A ripple against the current where nothing should be swimming.',
  tags: ['family'],
  glyph: { ch: 'ζ', color: '#6aa7b5' },
});

/** The Salt Catacombs' preserved dead (ETH-140). They endure rather than rise, so they never chant. */
export const FAMILY_SALTBOUND = defineFamily({
  id: 'family.saltbound',
  name: 'Saltbound',
  plural: 'Saltbound',
  description: 'The dead of the catacombs, cured in brine and crusted white. They were never raised, only kept, and they endure where other dead would fall.',
  hint: 'A dry rasp of salt on stone from the long aisles.',
  tags: ['family'],
  glyph: { ch: 'Z', color: '#d8d4c4' },
});

/** The Salt Catacombs' living keepers (ETH-140). */
export const FAMILY_SEXTONS = defineFamily({
  id: 'family.sextons',
  name: 'Sextons',
  plural: 'Sextons',
  description: 'Living tomb-keepers of a forgotten rite, who still walk the aisles with spades and smoking censers and take every visitor for a trespasser.',
  hint: 'The chink of a censer chain and a smell of old incense.',
  tags: ['family'],
  glyph: { ch: 'a', color: '#c9b46a' },
});

/** The Petrified Grove's wood-folk (ETH-251): slow, armored, heavy. */
export const FAMILY_ROOTKIN = defineFamily({
  id: 'family.rootkin',
  name: 'Rootkin',
  plural: 'Rootkin',
  description: 'Stone-hearted wood-folk of the Grove: slow, armored and heavy, grown from trunks the dark turned to stone and never stopped feeding.',
  hint: 'A creak of wood that is too heavy to be wood.',
  tags: ['family'],
  glyph: { ch: 'Y', color: '#8a7a5c' },
});

/** The Petrified Grove's drinkers (ETH-251): small things that feed on living and dead wood alike. */
export const FAMILY_SAPFEEDERS = defineFamily({
  id: 'family.sapfeeders',
  name: 'Sapfeeders',
  plural: 'Sapfeeders',
  description: 'Small things that drink from living and dead wood alike. Alone they are nothing; the Grove is thick with them.',
  hint: 'A fine golden haze that drifts against the air.',
  tags: ['family'],
  glyph: { ch: 'μ', color: '#d4c060' },
});

/** The Black Fathoms' deep-water beasts (ETH-252): all swimmers. */
export const FAMILY_FATHOMKIN = defineFamily({
  id: 'family.fathomkin',
  name: 'Fathomkin',
  plural: 'Fathomkin',
  description: 'Beasts of the black water that never saw a shore: armored, quick or all mouth, at home where the party can only wade.',
  hint: 'A clack of shell and a wake with nothing in front of it.',
  tags: ['family'],
  glyph: { ch: 'Q', color: '#8fa3ad' },
});

/** The Black Fathoms' ritualists (ETH-252): living, amphibious keepers of the lake. All swimmers. */
export const FAMILY_TIDEWRIGHTS = defineFamily({
  id: 'family.tidewrights',
  name: 'Tidewrights',
  plural: 'Tidewrights',
  description: 'Living, amphibious keepers of the lake, who fish it with bone-tipped poles and sing it still. They swim as easily as they walk.',
  hint: 'A low chant that comes from under the water.',
  tags: ['family'],
  glyph: { ch: 'Ψ', color: '#c9b27a' },
});

/** The Hollow Court's zealots (ETH-253): living, in layered armor, held to a vow. */
export const FAMILY_SWORN = defineFamily({
  id: 'family.sworn',
  name: 'Sworn',
  plural: 'Sworn',
  description: 'Living zealots of the order that sealed the Underfold, in layered armor and held to a vow that outlasted the order itself.',
  hint: 'A clash of plate and a murmured vow.',
  tags: ['family'],
  glyph: { ch: 'Π', color: '#b8b3a0' },
});

/** The Hollow Court's shadows (ETH-253): creatures of the dark the order was sealed against. */
export const FAMILY_UMBRAL = defineFamily({
  id: 'family.umbral',
  name: 'Umbral',
  plural: 'Umbral',
  description: 'Shapes of the dark that live where light has been taken, and that hunt whoever carries a little of it.',
  hint: 'A lantern guttering for no reason.',
  tags: ['family'],
  glyph: { ch: 'i', color: '#6a5f8a' },
});

/** The Chandlery's walking wax (ETH-414). */
export const FAMILY_WICKFOLK = defineFamily({
  id: 'family.wickfolk',
  name: 'Wickfolk',
  plural: 'Wickfolk',
  description: 'Shapes of old candle wax that have got up and walked, each with a wick still alight. They crowd, coat one another and pinch out other people’s light.',
  hint: 'A smell of hot wax, and small flames that move when nobody carries them.',
  tags: ['family'],
  glyph: { ch: 'γ', color: '#f0dc9a' },
});

/** The Rime Larders' keepers and their stock (ETH-415). */
export const FAMILY_LARDERKIN = defineFamily({
  id: 'family.larderkin',
  name: 'Larderkin',
  plural: 'Larderkin',
  description: 'The porters, wives, hounds and hanging stock of cold stores that never closed. They drag, chill and salt, and keep count of what is taken.',
  hint: 'Frost on the hooks, and something among the meat that moves.',
  tags: ['family'],
  glyph: { ch: 'ξ', color: '#9fc4d8' },
});

/** The Pale Orchard's moths and their keepers (ETH-416). */
export const FAMILY_DUSKWINGS = defineFamily({
  id: 'family.duskwings',
  name: 'Duskwings',
  plural: 'Duskwings',
  description: 'The moths of an orchard that fruits without light, and what tends it for them. They blind, bind and hatch more of their own.',
  hint: 'A fine grey dust on the fruit, and a soft beating of wings.',
  tags: ['family'],
  glyph: { ch: 'ν', color: '#cfc8b8' },
});
