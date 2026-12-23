import { useEffect, useRef, useState } from 'react';
import type { ChronicleEntry, EntityId } from '../../sim';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './ChronicleToast.module.css';
import { LogParts } from './LogParts';
import { LOG_PREFIX, momentLine } from './text';
import type { PartyName } from './text';
import { usePartyNames } from './usePartyNames';

export const CHRONICLE_TOAST_MS = 4000;

interface ToastItem {
  readonly entry: ChronicleEntry;
  readonly index: number;
}

/**
 * Slim non-blocking toast inside MapArea's top stack (below RunStatusPill) triggered by new
 * `simStore.chronicle` entries (ETH-223). Clicking focuses the map on the moment; hidden during
 * targeting, palettes, banners, and suppressed at `Max` speed.
 */
export function ChronicleToast() {
  const speed = useSimStore((s) => s.speed);
  const error = useSimStore((s) => s.error);
  const ended = useSimStore((s) => s.snapshot?.domains.run.end != null);
  const party = usePartyNames();

  const targeting = useUiStore((s) => s.targeting);
  const palette = useUiStore((s) => s.palette);
  const focusMap = useUiStore((s) => s.focusMap);

  const lastCountRef = useRef(useSimStore.getState().chronicle.entries.length);
  const [toast, setToast] = useState<ToastItem | null>(null);

  useEffect(() => {
    return useSimStore.subscribe((s) => {
      const entries = s.chronicle.entries;
      const count = entries.length;
      const isEnded = s.snapshot?.domains.run.end != null;
      if (count < lastCountRef.current) {
        lastCountRef.current = count;
        setToast(null);
        return;
      }
      if (s.speed === 'max' || isEnded) {
        lastCountRef.current = count;
        setToast((prev) => (prev === null ? prev : null));
        return;
      }
      if (count > lastCountRef.current) {
        const idx = count - 1;
        const latest = entries[idx];
        lastCountRef.current = count;
        if (latest !== undefined) {
          setToast({ entry: latest, index: idx });
        }
      }
    });
  }, []);

  if (toast === null || targeting !== null || palette !== null || error !== null || speed === 'max' || ended) {
    return null;
  }

  return (
    <ToastBanner
      key={toast.index}
      toast={toast}
      party={party}
      onFocus={focusMap}
      onDismiss={() => setToast(null)}
    />
  );
}

interface ToastBannerProps {
  toast: ToastItem;
  party: readonly PartyName[];
  onFocus: (focus: NonNullable<ReturnType<typeof momentLine>['highlight']>['place'] & object) => void;
  onDismiss: () => void;
}

function ToastBanner({ toast, party, onFocus, onDismiss }: ToastBannerProps) {
  const [holdTimer, setHoldTimer] = useState(false);

  useEffect(() => {
    if (holdTimer) return;
    const id = setTimeout(onDismiss, CHRONICLE_TOAST_MS);
    return () => clearTimeout(id);
  }, [holdTimer, onDismiss]);

  const nameOf = (id: EntityId) => party.find((m) => m.id === id)?.name ?? `#${id}`;
  const line = momentLine(toast.entry, toast.index, nameOf, party);
  const place = line.highlight?.place ?? null;
  const prefix = LOG_PREFIX[line.category];

  return (
    <div
      role="status"
      aria-live="polite"
      className={styles.toast}
      onMouseEnter={() => setHoldTimer(true)}
      onMouseLeave={() => setHoldTimer(false)}
      onFocus={() => setHoldTimer(true)}
      onBlur={() => setHoldTimer(false)}
    >
      <button
        type="button"
        className={styles.action}
        disabled={place === null}
        title={place === null ? line.text : `${line.text} (click to center map)`}
        onClick={() => {
          if (place !== null) onFocus(place);
          onDismiss();
        }}
      >
        <span className={styles.icon} aria-hidden="true">
          ★ {prefix}
        </span>
        <span className={styles.text}>
          <LogParts parts={line.parts} plain />
        </span>
      </button>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Dismiss highlight"
        onClick={onDismiss}
      >
        ✕
      </button>
    </div>
  );
}
