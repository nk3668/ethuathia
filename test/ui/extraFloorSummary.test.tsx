// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { runRecord } from '../../src/meta';
import { emptyRunResult, EXTRA_FLOOR_RESULT_KEY } from '../../src/sim';
import type { RunReport } from '../../src/sim';
import { RunSummaryCurrencies } from '../../src/ui/shell/RunSummaryCurrencies';
import { currencyRows, reportFromRecord } from '../../src/ui/shell/runSummaryText';

afterEach(cleanup);

it('shows the same gross extra-floor bonus and settled currency rows in the summary and Run History', () => {
  const report: RunReport = {
    result: {
      ...emptyRunResult('wipe'),
      atRisk: { renown: 1490, fragments: 6 },
      lost: { renown: 373, fragments: 2 },
      deepestDepth: 8,
      extras: {
        [EXTRA_FLOOR_RESULT_KEY]: {
          floors: [{ depth: 5, rate: 10 }, { depth: 6, rate: 20 }, { depth: 7, rate: 30 }, { depth: 8, rate: 30 }],
          bonus: { renown: 90, fragments: 1 },
        },
      },
    },
    end: { outcome: 'wipe', cause: 'The party fell.', turn: 30, depth: 8 },
  };
  const summary = render(<RunSummaryCurrencies report={report} />);
  const gross = screen.getByTestId('summary-extra-floors').textContent;
  expect(gross).toContain('Extra floors: 4');
  expect(gross).toContain('Extra-floor bonus: +90 Renown, +1 Chart Fragments (included in earned)');
  const history = reportFromRecord(runRecord(1, report.result));
  expect(currencyRows(history)).toEqual(currencyRows(report));
  summary.rerender(<RunSummaryCurrencies report={history} />);
  expect(screen.getByTestId('summary-extra-floors').textContent).toBe(gross);

  summary.rerender(<RunSummaryCurrencies report={{ ...report, result: { ...report.result, extras: {} } }} />);
  expect(screen.queryByTestId('summary-extra-floors')).toBeNull();
});
