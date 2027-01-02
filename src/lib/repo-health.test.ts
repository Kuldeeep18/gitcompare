import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildRepoHealth,
  calculateRepoHealthScore,
  formatLicenseLabel,
  formatReleaseLabel,
  normalizeLicense,
  normalizeRelease,
  normalizeTopics,
  type RepoHealth,
  type RepoHealthScoreInput,
} from './repo-health';
import { getRepoLatestRelease } from './github-api';

describe('normalizeLicense', () => {
  it('keeps key, name and SPDX id', () => {
    expect(
      normalizeLicense({ key: 'mit', name: 'MIT License', spdx_id: 'MIT' })
    ).toEqual({ key: 'mit', name: 'MIT License', spdxId: 'MIT' });
  });

  it('returns null for missing licenses', () => {
    expect(normalizeLicense(null)).toBeNull();
    expect(normalizeLicense(undefined)).toBeNull();
  });

  it('returns null for an empty license object', () => {
    expect(normalizeLicense({ key: '', name: '  ' })).toBeNull();
  });

  it('treats NOASSERTION as no SPDX id but keeps the name', () => {
    expect(
      normalizeLicense({ key: 'other', name: 'Other', spdx_id: 'NOASSERTION' })
    ).toEqual({ key: 'other', name: 'Other', spdxId: null });
  });

  it('falls back to the key when the name is missing and vice versa', () => {
    expect(normalizeLicense({ key: 'gpl-3.0' })).toEqual({
      key: 'gpl-3.0',
      name: 'gpl-3.0',
      spdxId: null,
    });
    expect(normalizeLicense({ name: 'Custom License' })).toEqual({
      key: 'custom license',
      name: 'Custom License',
      spdxId: null,
    });
  });
});

describe('normalizeTopics', () => {
  it('lowercases, trims, and de-duplicates topics while preserving order', () => {
    expect(normalizeTopics([' React ', 'ui', 'react', 'UI', 'nextjs'])).toEqual([
      'react',
      'ui',
      'nextjs',
    ]);
  });

  it('drops non-string and empty entries', () => {
    expect(normalizeTopics(['ok', '', '   ', 3, null, undefined])).toEqual(['ok']);
  });

  it('returns an empty list when topics are missing or not an array', () => {
    expect(normalizeTopics(undefined)).toEqual([]);
    expect(normalizeTopics(null)).toEqual([]);
    expect(normalizeTopics('react')).toEqual([]);
  });
});

describe('normalizeRelease', () => {
  it('maps tag, name, publish date, prerelease flag and url', () => {
    expect(
      normalizeRelease({
        tag_name: 'v1.2.3',
        name: 'Spring release',
        published_at: '2026-03-01T10:00:00Z',
        prerelease: false,
        html_url: 'https://github.com/octo/repo/releases/tag/v1.2.3',
      })
    ).toEqual({
      tag: 'v1.2.3',
      name: 'Spring release',
      publishedAt: '2026-03-01T10:00:00Z',
      prerelease: false,
      url: 'https://github.com/octo/repo/releases/tag/v1.2.3',
    });
  });

  it('falls back to created_at when published_at is missing or invalid', () => {
    expect(
      normalizeRelease({ tag_name: 'v2', created_at: '2026-01-02T00:00:00Z' })?.publishedAt
    ).toBe('2026-01-02T00:00:00Z');
    expect(
      normalizeRelease({
        tag_name: 'v2',
        published_at: 'not-a-date',
        created_at: '2026-01-02T00:00:00Z',
      })?.publishedAt
    ).toBe('2026-01-02T00:00:00Z');
  });

  it('returns null publishedAt when no valid date exists', () => {
    expect(normalizeRelease({ tag_name: 'v2', published_at: 'nope' })?.publishedAt).toBeNull();
  });

  it('returns null without a tag, for drafts, and for non-objects', () => {
    expect(normalizeRelease({ name: 'untagged' })).toBeNull();
    expect(normalizeRelease({ tag_name: '   ' })).toBeNull();
    expect(normalizeRelease({ tag_name: 'v1', draft: true })).toBeNull();
    expect(normalizeRelease(null)).toBeNull();
    expect(normalizeRelease(undefined)).toBeNull();
  });

  it('treats blank names and urls as null', () => {
    const release = normalizeRelease({ tag_name: 'v1', name: ' ', html_url: '' });
    expect(release?.name).toBeNull();
    expect(release?.url).toBeNull();
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'not-a-url',
    'ftp://example.com/release',
  ])('normalizes unsafe release URL %j to null', (html_url) => {
    expect(
      normalizeRelease({ tag_name: 'v1', html_url })?.url,
    ).toBeNull();
  });

  it.each([
    'https://github.com/example/repo/releases/tag/v1',
    'http://example.com/release',
  ])('preserves valid HTTP release URL %j', (html_url) => {
    expect(
      normalizeRelease({ tag_name: 'v1', html_url })?.url,
    ).toBe(html_url);
  });
});

describe('buildRepoHealth', () => {
  const repo = {
    license: { key: 'apache-2.0', name: 'Apache License 2.0', spdx_id: 'Apache-2.0' },
    topics: ['cli', 'go'],
    archived: false,
    fork: true,
    default_branch: 'main',
  };

  it('combines repository fields with the latest release', () => {
    const health = buildRepoHealth(repo, { tag_name: 'v3.0.0', published_at: '2026-05-05T00:00:00Z' }, 'found');
    expect(health).toEqual({
      license: { key: 'apache-2.0', name: 'Apache License 2.0', spdxId: 'Apache-2.0' },
      topics: ['cli', 'go'],
      archived: false,
      fork: true,
      defaultBranch: 'main',
      latestRelease: {
        tag: 'v3.0.0',
        name: null,
        publishedAt: '2026-05-05T00:00:00Z',
        prerelease: false,
        url: null,
      },
      releaseStatus: 'found',
    });
  });

  it('reports none when the repository has zero releases', () => {
    const health = buildRepoHealth(repo, null, 'none');
    expect(health.latestRelease).toBeNull();
    expect(health.releaseStatus).toBe('none');
  });

  it('reports unavailable when the release lookup failed', () => {
    const health = buildRepoHealth(repo, null, 'unavailable');
    expect(health.releaseStatus).toBe('unavailable');
  });

  it('does not mark a release as found when the payload is unusable', () => {
    const health = buildRepoHealth(repo, { tag_name: '' }, 'found');
    expect(health.latestRelease).toBeNull();
    expect(health.releaseStatus).toBe('none');
  });

  it('defaults missing archived/fork flags to false and branch to unknown', () => {
    const health = buildRepoHealth({}, null);
    expect(health.archived).toBe(false);
    expect(health.fork).toBe(false);
    expect(health.defaultBranch).toBe('unknown');
    expect(health.license).toBeNull();
    expect(health.topics).toEqual([]);
    expect(health.releaseStatus).toBe('none');
  });

  it('only treats literal true as archived or fork', () => {
    const health = buildRepoHealth({ archived: 'yes', fork: 1, default_branch: '  ' }, null);
    expect(health.archived).toBe(false);
    expect(health.fork).toBe(false);
    expect(health.defaultBranch).toBe('unknown');
  });

  it('keeps archived true', () => {
    expect(buildRepoHealth({ archived: true }, null).archived).toBe(true);
  });
});

describe('labels', () => {
  it('prefers the SPDX id for licenses', () => {
    expect(formatLicenseLabel({ key: 'mit', name: 'MIT License', spdxId: 'MIT' })).toBe('MIT');
    expect(formatLicenseLabel({ key: 'other', name: 'Other', spdxId: null })).toBe('Other');
    expect(formatLicenseLabel(null)).toBe('No license');
  });

  it('labels releases, pre-releases, missing releases and failures distinctly', () => {
    const base = {
      tag: 'v1.0.0',
      name: null,
      publishedAt: null,
      prerelease: false,
      url: null,
    };
    expect(formatReleaseLabel({ latestRelease: base, releaseStatus: 'found' })).toBe('v1.0.0');
    expect(
      formatReleaseLabel({ latestRelease: { ...base, prerelease: true }, releaseStatus: 'found' })
    ).toBe('v1.0.0 (pre-release)');
    expect(formatReleaseLabel({ latestRelease: null, releaseStatus: 'none' })).toBe('No releases');
    expect(formatReleaseLabel({ latestRelease: null, releaseStatus: 'unavailable' })).toBe('Unavailable');
  });
});

describe('getRepoLatestRelease', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function mockFetch(response: Response) {
    const fn = vi.fn<(...args: unknown[]) => Promise<Response>>(async () => response);
    globalThis.fetch = fn as unknown as typeof fetch;
    return fn;
  }

  it('returns the release when GitHub responds 200', async () => {
    const fn = mockFetch(
      new Response(JSON.stringify({ tag_name: 'v9.9.9' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const result = await getRepoLatestRelease('octo cat', 're/po');
    expect(result.status).toBe('found');
    expect(result.release?.tag_name).toBe('v9.9.9');
    const url = String(fn.mock.calls[0][0]);
    expect(url).toBe('https://api.github.com/repos/octo%20cat/re%2Fpo/releases/latest');
  });

  it('maps 404 (no published releases) to none', async () => {
    mockFetch(new Response('{}', { status: 404 }));
    await expect(getRepoLatestRelease('octo', 'repo')).resolves.toEqual({
      release: null,
      status: 'none',
    });
  });

  it('rethrows rate limits so the route can answer 429', async () => {
    mockFetch(
      new Response('{}', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798000000' },
      })
    );
    await expect(getRepoLatestRelease('octo', 'repo')).rejects.toThrow(/Rate limited/);
  });

  it('reports other upstream failures as unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch(new Response('{}', { status: 502, statusText: 'Bad Gateway' }));
    await expect(getRepoLatestRelease('octo', 'repo')).resolves.toEqual({
      release: null,
      status: 'unavailable',
    });
  });
});

describe('calculateRepoHealthScore', () => {
  const NOW = Date.parse('2026-06-01T00:00:00Z');
  const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

  const healthy = buildRepoHealth(
    { license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' }, topics: ['a', 'b', 'c'] },
    { tag_name: 'v1.0.0', published_at: daysAgo(10) }
  );
  const empty = buildRepoHealth({}, null);
  const full: RepoHealthScoreInput = {
    health: healthy,
    description: 'A useful library',
    homepage: 'https://example.com',
    pushedAt: daysAgo(5),
    stars: 10_000,
    forks: 1_000,
    contributors: 50,
  };
  const score = (overrides: Partial<RepoHealthScoreInput> = {}, health: Partial<RepoHealth> = {}) =>
    calculateRepoHealthScore({ ...full, ...overrides, health: { ...healthy, ...health } }, NOW);

  it('gives full marks to a healthy repository', () => {
    expect(score()).toEqual({ overall: 100, documentation: 100, maintenance: 100, community: 100, activity: 100 });
  });

  it('gives zero when every signal is missing', () => {
    expect(calculateRepoHealthScore({ health: empty }, NOW)).toEqual({
      overall: 0,
      documentation: 0,
      maintenance: 0,
      community: 0,
      activity: 0,
    });
  });

  it('is deterministic for the same inputs', () => {
    const input = { pushedAt: daysAgo(200), stars: 321 };
    expect(score(input)).toEqual(score(input));
  });

  it('weights each documentation signal', () => {
    const docs = (input: Partial<RepoHealthScoreInput>) =>
      calculateRepoHealthScore({ health: empty, ...input }, NOW).documentation;
    expect(docs({ description: 'Docs' })).toBe(40);
    expect(docs({ description: '   ' })).toBe(0);
    expect(docs({ health: { ...empty, license: healthy.license } })).toBe(25);
    expect(docs({ homepage: 'https://example.com' })).toBe(20);
    expect(docs({ homepage: 'javascript:alert(1)' })).toBe(0);
    expect(docs({ health: { ...empty, topics: ['a'] } })).toBe(5);
    expect(docs({ health: { ...empty, topics: ['a', 'b', 'c', 'd'] } })).toBe(15);
  });

  it('decays activity with time since the last push', () => {
    expect(score({ pushedAt: daysAgo(30) }).activity).toBe(100);
    expect(score({ pushedAt: daysAgo(197.5) }).activity).toBe(50);
    expect(score({ pushedAt: daysAgo(365) }).activity).toBe(0);
    expect(score({ pushedAt: daysAgo(-3) }).activity).toBe(100);
    expect(score({ pushedAt: 'not a date' }).activity).toBe(0);
    expect(score({ pushedAt: null }).activity).toBe(0);
  });

  it('scores maintenance from archive status, pushes and releases', () => {
    expect(score({}, { archived: true }).maintenance).toBe(0);
    expect(score({}, { latestRelease: null, releaseStatus: 'none' }).maintenance).toBe(50);
    expect(score({}, { latestRelease: null, releaseStatus: 'unavailable' }).maintenance).toBe(100);
    expect(score({ pushedAt: daysAgo(800) }).maintenance).toBe(50);
    const oldRelease = { ...healthy.latestRelease!, publishedAt: daysAgo(800) };
    expect(score({}, { latestRelease: oldRelease }).maintenance).toBe(50);
  });

  it('scales community on a log curve and ignores invalid counts', () => {
    const community = (input: Partial<RepoHealthScoreInput>) =>
      calculateRepoHealthScore({ health: empty, ...input }, NOW).community;
    expect(community({ stars: 10_000 })).toBe(40);
    expect(community({ forks: 1_000 })).toBe(20);
    expect(community({ contributors: 50 })).toBe(40);
    expect(community({ stars: 99 })).toBe(20);
    expect(community({ stars: 5_000_000 })).toBe(40);
    expect(community({ stars: -5, forks: Number.NaN, contributors: null })).toBe(0);
  });

  it('combines the areas into a weighted overall score', () => {
    expect(score({}, { archived: true }).overall).toBe(70);
    expect(score({ stars: 0, forks: 0, contributors: 0 }).overall).toBe(80);
  });
});
