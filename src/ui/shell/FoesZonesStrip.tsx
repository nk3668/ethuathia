import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Pos } from '../../core';
import { STATUSES } from '../../content';
import { distance } from '../../sim';
import type { ActorView, EntityId, FloorId, GroundZoneView, ZoneDisposition } from '../../sim';
import { ExplainCard } from '../codex/Explain';
import { Bar, Tooltip } from '../kit';
import { actorGlyphId, glyphStyle } from '../map/glyphs';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './FoesZonesStrip.module.css';
import { contentName } from './text';
import { NARROW_QUERY, useMediaQuery } from './useMediaQuery';
import { statusLeft } from './statusLeft';

const MAX_FOES_SHOWN = 6;
const EMPTY_ACTORS: readonly ActorView[] = [];
const EMPTY_ZONES: readonly GroundZoneView[] = [];

const ZONE_ICON: Readonly<Record<ZoneDisposition, { ch: string; label: string }>> = {
  helpful: { ch: '✦', label: 'Helpful to allies' },
  foes: { ch: '▲', label: 'Affects enemies only' },
  harmful: { ch: '⚠', label: 'Harmful to party' },
};

function sortedVisibleFoes(
  actors: readonly ActorView[],
  partyIds: ReadonlySet<EntityId>,
  anchor: Pos | null,
): { actor: ActorView; dist: number | null }[] {
  return actors
    .filter((a) => a.faction !== 'party' && !partyIds.has(a.id) && a.hp > 0)
    .map((actor) => ({
      actor,
      dist: anchor === null ? null : distance(actor.pos, anchor),
    }))
    .sort((a, b) => {
      if (a.dist !== null && b.dist !== null && a.dist !== b.dist) return a.dist - b.dist;
      const fracA = a.actor.hp / Math.max(1, a.actor.maxHp);
      const fracB = b.actor.hp / Math.max(1, b.actor.maxHp);
      if (fracA !== fracB) return fracA - fracB;
      return a.actor.id - b.actor.id;
    });
}

function statusLabel(id: string): { name: string; ch: string; harmful: boolean } {
  const def = STATUSES.has(id) ? STATUSES.get(id) : undefined;
  return {
    name: def?.name ?? contentName(id),
    ch: def?.glyph.ch ?? '•',
    harmful: def?.harmful ?? false,
  };
}

/**
 * Collapsible bottom-left strip on the dungeon map showing up to 6 visible hostiles and active
 * ground zones (ETH-223). Auto-hides when neither is visible, defaults collapsed at `< 1000px`.
 */
export function FoesZonesStrip() {
  const hasContent = useSimStore((s) => {
    if (s.error !== null || s.snapshot === null) return false;
    if ((s.snapshot.domains.combat.zones?.length ?? 0) > 0) return true;
    const partyIds = new Set(s.snapshot.party.map((m) => m.id));
    return s.snapshot.floor.actors.some((a) => a.faction !== 'party' && !partyIds.has(a.id) && a.hp > 0);
  });
  if (!hasContent) return null;
  return <FoesZonesStripContent />;
}

function FoesZonesStripContent() {
  const narrow = useMediaQuery(NARROW_QUERY);
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const expanded = expandedOverride ?? !narrow;
  const [hovered, setHovered] = useState<{ kind: 'foe' | 'zone'; id: number } | null>(null);

  const selected = useUiStore((s) => s.selected);
  const targeting = useUiStore((s) => s.targeting);
  const focusMap = useUiStore((s) => s.focusMap);
  const moveTargetCursor = useUiStore((s) => s.moveTargetCursor);
  const setMapHighlight = useUiStore((s) => s.setMapHighlight);

  const { floorId, actors, zones, partyIdsKey, anchorX, anchorY } = useSimStore(
    useShallow((s) => {
      const snap = s.snapshot;
      if (snap === null) {
        return {
          floorId: '' as FloorId,
          actors: EMPTY_ACTORS,
          zones: EMPTY_ZONES,
          partyIdsKey: '',
          anchorX: null as number | null,
          anchorY: null as number | null,
        };
      }
      const living = snap.party.filter((m) => m.alive && m.floor === snap.floor.id);
      const anchor = living.find((m) => m.id === selected) ?? living[0];
      return {
        floorId: snap.floor.id,
        actors: snap.floor.actors,
        zones: snap.domains.combat.zones ?? EMPTY_ZONES,
        partyIdsKey: snap.party.map((m) => m.id).join(','),
        anchorX: anchor?.pos.x ?? null,
        anchorY: anchor?.pos.y ?? null,
      };
    }),
  );

  const foes = useMemo(() => {
    const partySet = new Set<EntityId>(partyIdsKey === '' ? [] : partyIdsKey.split(',').map(Number));
    const anchor = anchorX === null || anchorY === null ? null : { x: anchorX, y: anchorY };
    return sortedVisibleFoes(actors, partySet, anchor);
  }, [actors, partyIdsKey, anchorX, anchorY]);

  const shownFoes = useMemo(() => foes.slice(0, MAX_FOES_SHOWN), [foes]);

  useEffect(() => {
    if (!expanded || hovered === null) {
      setMapHighlight(null);
      return;
    }
    if (hovered.kind === 'foe') {
      const match = shownFoes.find((f) => f.actor.id === hovered.id);
      setMapHighlight(match === undefined ? null : [match.actor.pos]);
    } else {
      const match = zones.find((z) => z.id === hovered.id);
      setMapHighlight(match === undefined ? null : match.tiles);
    }
  }, [expanded, hovered, shownFoes, zones, setMapHighlight]);

  useEffect(() => () => setMapHighlight(null), [setMapHighlight]);

  const overflowFoes = foes.length - shownFoes.length;
  const summaryParts: string[] = [];
  if (foes.length > 0) summaryParts.push(`${foes.length} ${foes.length === 1 ? 'foe' : 'foes'}`);
  if (zones.length > 0) summaryParts.push(`${zones.length} ${zones.length === 1 ? 'zone' : 'zones'}`);
  const summaryLabel = summaryParts.join(' · ');

  const onFoeClick = (actor: ActorView) => {
    const activeTargeting = useUiStore.getState().targeting;
    if (activeTargeting !== null && (activeTargeting.mode === 'enemy' || activeTargeting.mode === 'tile')) {
      if (activeTargeting.floor === floorId) moveTargetCursor(actor.pos);
    } else {
      focusMap({ floor: floorId, pos: actor.pos });
    }
  };

  return (
    <section className={styles.strip} aria-label="Foes in sight and active ground zones">
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={expanded}
        onClick={() => setExpandedOverride(!expanded)}
      >
        <span>
          <span aria-hidden="true">⚔ </span>
          {summaryLabel}
        </span>
        <span className={styles.toggleMeta} aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
      </button>

      {expanded && (
        <>
          {shownFoes.length > 0 && (
            <ul className={styles.foes} aria-label="Foes in sight">
              {shownFoes.map(({ actor, dist }) => {
                const glyph = glyphStyle(actorGlyphId(actor, null));
                const statuses = actor.statuses ?? [];
                const shownStatuses = statuses.slice(0, 2);
                const extraStatuses = statuses.length - shownStatuses.length;
                const actionHint =
                  targeting !== null && (targeting.mode === 'enemy' || targeting.mode === 'tile')
                    ? 'Click to snap targeting cursor here.'
                    : 'Click to center map on this foe.';

                return (
                  <li key={actor.id}>
                    <Tooltip
                      placement="right"
                      content={
                        <>
                          <ExplainCard id={actor.def} heading />
                          <div>
                            HP: {actor.hp}/{actor.maxHp}
                            {actor.maxMp !== undefined && <> · MP: {actor.mp}/{actor.maxMp}</>}
                            {dist !== null && <> · {dist} {dist === 1 ? 'tile' : 'tiles'} away</>}
                          </div>
                          {statuses.length > 0 && (
                            <ul className={styles.tooltipStatuses}>
                              {statuses.map((st, idx) => {
                                const info = statusLabel(st.status);
                                return (
                                  <li key={`${st.status}-${idx}`}>
                                    {info.ch} {info.name} ({statusLeft(st.status, st.remaining, 't')})
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          <div className={styles.dist}>{actionHint}</div>
                        </>
                      }
                    >
                      <button
                        type="button"
                        className={styles.foeBtn}
                        onMouseEnter={() => setHovered({ kind: 'foe', id: actor.id })}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered({ kind: 'foe', id: actor.id })}
                        onBlur={() => setHovered(null)}
                        onClick={() => onFoeClick(actor)}
                      >
                        <span className={styles.glyph} style={{ color: glyph.color }} aria-hidden="true">
                          {glyph.ch}
                        </span>
                        <span className={styles.foeName}>{actor.name}</span>
                        <span className={styles.foeBarWrap}>
                          <Bar
                            label="HP"
                            tone="danger"
                            value={actor.hp}
                            max={actor.maxHp}
                            showValue={false}
                            ariaLabel={`${actor.name} HP`}
                            className={styles.foeBar}
                          />
                        </span>
                        <span className={styles.foeHp}>
                          {actor.hp}/{actor.maxHp}
                        </span>
                      </button>
                    </Tooltip>
                    {(dist !== null || shownStatuses.length > 0) && (
                      <div className={styles.foeMeta}>
                        {dist !== null && <span className={styles.dist}>{dist}t</span>}
                        {shownStatuses.map((st, idx) => {
                          const info = statusLabel(st.status);
                          return (
                            <span key={`${st.status}-${idx}`} className={styles.statusTag} data-harmful={info.harmful || undefined}>
                              <span aria-hidden="true">{info.ch}</span>
                              {info.name} {statusLeft(st.status, st.remaining, 't')}
                            </span>
                          );
                        })}
                        {extraStatuses > 0 && <span className={styles.more}>+{extraStatuses}</span>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {overflowFoes > 0 && <p className={styles.more}>+{overflowFoes} more in sight</p>}

          {zones.length > 0 && (
            <ul className={styles.zones} aria-label="Active ground zones">
              {zones.map((z) => {
                const icon = ZONE_ICON[z.disposition];
                return (
                  <li key={z.id}>
                    <Tooltip
                      placement="right"
                      content={
                        <>
                          <strong>{z.name}</strong> ({z.turnsLeft} {z.turnsLeft === 1 ? 'turn' : 'turns'} left)
                          <br />
                          {icon.label}. {z.summary}
                        </>
                      }
                    >
                      <button
                        type="button"
                        className={styles.zoneBtn}
                        data-disposition={z.disposition}
                        onMouseEnter={() => setHovered({ kind: 'zone', id: z.id })}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered({ kind: 'zone', id: z.id })}
                        onBlur={() => setHovered(null)}
                        onClick={() => focusMap({ floor: floorId, pos: z.pos })}
                      >
                        <span aria-hidden="true">{icon.ch}</span>
                        <span>{z.name}</span>
                        <span className={styles.zoneTurns}>{z.turnsLeft}t</span>
                      </button>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
