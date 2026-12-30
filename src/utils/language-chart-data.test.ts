import { describe, expect, it } from 'vitest';
import {
  buildLanguageChartSlices,
  formatLanguageTooltipLabel,
} from './language-chart-data';
import type { LanguageBreakdown } from '@/types/github';

function makeLang(name: string, count: number, percentage: number, color = '#3178c6'): LanguageBreakdown {
  return { name, bytes: count, count, percentage, color };
}

describe('buildLanguageChartSlices', () => {
  it('returns an empty array when there are no detected languages', () => {
    expect(buildLanguageChartSlices([])).toEqual([]);
  });

  it('keeps up to 5 languages without adding an Other slice', () => {
    const langs = [
      makeLang('TypeScript', 5, 50),
      makeLang('Python', 2, 20),
      makeLang('Go', 1, 10),
      makeLang('Rust', 1, 10),
      makeLang('CSS', 1, 10),
    ];

    const slices = buildLanguageChartSlices(langs);
    expect(slices).toHaveLength(5);
    expect(slices.map((s) => s.name)).toEqual(['TypeScript', 'Python', 'Go', 'Rust', 'CSS']);
    expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(100);
  });

  it('aggregates languages beyond the top 5 into an Other slice with summed count and percentage', () => {
    const langs = [
      makeLang('TypeScript', 8, 40),
      makeLang('Python', 4, 20),
      makeLang('Go', 3, 15),
      makeLang('Rust', 2, 10),
      makeLang('CSS', 1, 5),
      makeLang('HTML', 1, 5),
      makeLang('Shell', 1, 5),
    ];

    const slices = buildLanguageChartSlices(langs);
    expect(slices).toHaveLength(6);
    expect(slices[5]).toEqual({
      name: 'Other',
      value: 10,
      count: 2,
      color: '#6b7280',
    });
    expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(100);
  });

  it('falls back to legacy bytes count when count is omitted', () => {
    const legacy: LanguageBreakdown[] = [
      { name: 'TypeScript', bytes: 1, percentage: 100, color: '#3178c6' },
    ];
    const [slice] = buildLanguageChartSlices(legacy);
    expect(slice.count).toBe(1);
    expect(formatLanguageTooltipLabel(slice)).toBe('TypeScript: 100% (1 repo)');
  });

  it('formats plural repo counts in tooltip labels', () => {
    expect(
      formatLanguageTooltipLabel({
        name: 'TypeScript',
        value: 40,
        count: 8,
        color: '#3178c6',
      }),
    ).toBe('TypeScript: 40% (8 repos)');
  });
  it.each([0, -1, -5])(
  'returns an empty array when maxSlices is %i',
  (maxSlices) => {
    const langs = [makeLang('TypeScript', 5, 100)];

    expect(buildLanguageChartSlices(langs, maxSlices)).toEqual([]);
  },
);
it('respects a custom maximum number of individual slices', () => {
  const langs = [
    makeLang('TypeScript', 5, 50),
    makeLang('Python', 3, 30),
    makeLang('Java', 2, 20),
  ];

  expect(buildLanguageChartSlices(langs, 1)).toEqual([
    {
      name: 'TypeScript',
      value: 50,
      count: 5,
      color: '#3178c6',
    },
    {
      name: 'Other',
      value: 50,
      count: 5,
      color: '#6b7280',
    },
  ]);
});
it.each([NaN, Infinity, -Infinity])(
  'ignores a non-finite percentage (%s) when aggregating Other',
  (percentage) => {
    const langs = [
      makeLang('TypeScript', 5, 80),
      makeLang('Python', 2, 20),
      makeLang('Java', 1, percentage),
    ];

    const slices = buildLanguageChartSlices(langs, 1);

    expect(slices).toHaveLength(2);
    expect(slices[1]).toEqual({
      name: 'Other',
      value: 20,
      count: 3,
      color: '#6b7280',
    });
  },
);
it('omits the Other slice when remaining languages have no value or count', () => {
  const langs = [
    makeLang('TypeScript', 5, 100),
    makeLang('Python', 0, 0),
  ];

  expect(buildLanguageChartSlices(langs, 1)).toEqual([
    {
      name: 'TypeScript',
      value: 100,
      count: 5,
      color: '#3178c6',
    },
  ]);
});
it('retains the Other slice when percentages are invalid but repo counts exist', () => {
  const langs = [
    makeLang('TypeScript', 5, 100),
    makeLang('Python', 2, NaN),
    makeLang('Java', 1, Infinity),
  ];

  const slices = buildLanguageChartSlices(langs, 1);

  expect(slices[1]).toEqual({
    name: 'Other',
    value: 0,
    count: 3,
    color: '#6b7280',
  });
});
it('rounds the aggregated percentage to one decimal place', () => {
  const langs = [
    makeLang('TypeScript', 5, 66.66),
    makeLang('Python', 2, 16.67),
    makeLang('Java', 2, 16.67),
  ];

  const slices = buildLanguageChartSlices(langs, 1);

  expect(slices[1].value).toBe(33.3);
});
});
