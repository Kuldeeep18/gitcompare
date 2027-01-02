import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RepoHealth } from '@/lib/repo-health';
import {
  resolveRepoHealth,
  RepoHealthBadges,
  RepoHealthComparison,
} from './repo-health';

describe('resolveRepoHealth', () => {
  it('returns sensible defaults when health metadata is missing', () => {
    expect(resolveRepoHealth({ name: 'repo' })).toEqual({
      license: null,
      topics: [],
      archived: false,
      fork: false,
      defaultBranch: 'unknown',
      latestRelease: null,
      releaseStatus: 'unavailable',
    });
  });

  it('resolves health from raw GitHub repository fields', () => {
    expect(
      resolveRepoHealth({
        name: 'repo',
        license: {
          key: 'mit',
          name: 'MIT License',
          spdx_id: 'MIT',
        },
        topics: ['typescript', 'react'],
        archived: true,
        fork: true,
        default_branch: 'main',
      }),
    ).toEqual({
      license: {
        key: 'mit',
        name: 'MIT License',
        spdxId: 'MIT',
      },
      topics: ['typescript', 'react'],
      archived: true,
      fork: true,
      defaultBranch: 'main',
      latestRelease: null,
      releaseStatus: 'unavailable',
    });
  });

  it('prefers grouped health data over conflicting raw fields', () => {
    const health = resolveRepoHealth({
      name: 'repo',
      topics: ['typescript'],
      archived: false,
      fork: false,
      default_branch: 'main',
    });

    expect(
      resolveRepoHealth({
        name: 'repo',
        health,
        topics: ['python'],
        archived: true,
        fork: true,
        default_branch: 'master',
        license: {
          key: 'mit',
          name: 'MIT License',
          spdx_id: 'MIT',
        },
      }),
    ).toEqual(health);
  });

  it('falls back to raw fields when grouped health is null', () => {
    expect(
      resolveRepoHealth({
        name: 'repo',
        health: null,
        archived: true,
        default_branch: 'develop',
      }),
    ).toMatchObject({
      archived: true,
      defaultBranch: 'develop',
    });
  });

  it('uses the license key when the license name is missing', () => {
    const health = resolveRepoHealth({
      name: 'repo',
      license: {
        key: 'mit',
        name: null,
        spdx_id: 'MIT',
      },
    });

    expect(health.license).toEqual({
      key: 'mit',
      name: 'mit',
      spdxId: 'MIT',
    });
  });

  it('uses the license name when the license key is missing', () => {
    const health = resolveRepoHealth({
      name: 'repo',
      license: {
        name: 'Custom License',
      },
    });

    expect(health.license).toEqual({
      key: 'Custom License',
      name: 'Custom License',
      spdxId: null,
    });
  });

  it.each(['NOASSERTION', null, undefined, ''])(
    'normalizes an unavailable SPDX identifier (%j) to null',
    (spdx_id) => {
      const health = resolveRepoHealth({
        name: 'repo',
        license: {
          key: 'other',
          name: 'Other License',
          spdx_id,
        },
      });

      expect(health.license?.spdxId).toBeNull();
    },
  );

  it.each([null, undefined, {}])(
    'returns no license for missing license metadata: %j',
    (license) => {
      const health = resolveRepoHealth({
        name: 'repo',
        license,
      });

      expect(health.license).toBeNull();
    },
  );

  it('uses unknown when the default branch is empty', () => {
    const health = resolveRepoHealth({
      name: 'repo',
      default_branch: '',
    });

    expect(health.defaultBranch).toBe('unknown');
  });

  it('preserves explicitly false archived and fork flags', () => {
    const health = resolveRepoHealth({
      name: 'repo',
      archived: false,
      fork: false,
    });

    expect(health.archived).toBe(false);
    expect(health.fork).toBe(false);
  });
});
function makeHealth(overrides: Partial<RepoHealth> = {}): RepoHealth {
  return {
    license: null,
    topics: [],
    archived: false,
    fork: false,
    defaultBranch: 'main',
    latestRelease: null,
    releaseStatus: 'unavailable',
    ...overrides,
  };
}

const release = {
  tag: 'v2.0.0',
  name: 'Version 2',
  publishedAt: '2024-06-01T00:00:00Z',
  prerelease: false,
  url: 'https://github.com/octo/repo/releases/tag/v2.0.0',
};
describe('resolveRepoHealth cached metadata', () => {
  it.each([null, undefined, 'typescript', {}])(
    'normalizes malformed raw topics (%j) to an empty array',
    (topics) => {
      const health = resolveRepoHealth({
        name: 'repo',
        topics: topics as unknown as string[],
      });

      expect(health.topics).toEqual([]);
    },
  );

  it.each([null, undefined, 'typescript', {}])(
    'normalizes malformed grouped topics (%j) to an empty array',
    (topics) => {
      const health = resolveRepoHealth({ name: 'repo' });

      expect(
        resolveRepoHealth({
          name: 'repo',
          health: {
            ...health,
            topics: topics as unknown as string[],
          },
        }),
      ).toEqual({
        ...health,
        topics: [],
      });
    },
  );

  it('preserves grouped release metadata', () => {
    const health: RepoHealth = {
      license: null,
      topics: ['typescript'],
      archived: false,
      fork: false,
      defaultBranch: 'main',
      latestRelease: {
        tag: 'v2.0.0',
        name: 'Version 2',
        publishedAt: '2024-06-01T00:00:00Z',
        prerelease: false,
        url: 'https://github.com/octo/repo/releases/tag/v2.0.0',
      },
      releaseStatus: 'found',
    };

    expect(
      resolveRepoHealth({ name: 'repo', health }),
    ).toEqual(health);
  });
});
describe('RepoHealthBadges', () => {
  const render = (health: RepoHealth) =>
    renderToStaticMarkup(createElement(RepoHealthBadges, { health }));

  it('renders default health badges for an active source repository', () => {
    const html = render(makeHealth());

    expect(html).toContain('aria-label="Repository health badges"');
    expect(html).toContain('No license');
    expect(html).toContain('Active</li>');
    expect(html).toContain('main</li>');
    expect(html).toContain('Unavailable</li>');
    expect(html).not.toContain('Fork</li>');
    expect(html).not.toContain('Archived</li>');
  });

  it('renders the SPDX identifier and full license name', () => {
    const html = render(
      makeHealth({
        license: {
          key: 'mit',
          name: 'MIT License',
          spdxId: 'MIT',
        },
      }),
    );

    expect(html).toContain('title="MIT License"');
    expect(html).toContain('MIT</li>');
  });

  it('uses the license name when the SPDX identifier is missing', () => {
    const html = render(
      makeHealth({
        license: {
          key: 'custom',
          name: 'Custom License',
          spdxId: null,
        },
      }),
    );

    expect(html).toContain('Custom License</li>');
  });

  it('renders the archived status instead of active', () => {
    const html = render(makeHealth({ archived: true }));

    expect(html).toContain('Archived</li>');
    expect(html).not.toContain('Active</li>');
  });

  it('renders a fork badge for forked repositories', () => {
    const html = render(makeHealth({ fork: true }));

    expect(html).toContain('Fork</li>');
  });

  it('renders a custom default branch', () => {
    const html = render(makeHealth({ defaultBranch: 'develop' }));

    expect(html).toContain('develop</li>');
  });

  it('renders the latest release tag', () => {
    const html = render(
      makeHealth({
        latestRelease: release,
        releaseStatus: 'found',
      }),
    );

    expect(html).toContain('v2.0.0</li>');
    expect(html).toContain('title="Published ');
  });

  it('identifies prereleases in the release badge', () => {
    const html = render(
      makeHealth({
        latestRelease: {
          ...release,
          tag: 'v2.0.0-beta',
          prerelease: true,
        },
        releaseStatus: 'found',
      }),
    );

    expect(html).toContain('v2.0.0-beta (pre-release)</li>');
  });

  it('distinguishes repositories with no releases from unavailable release data', () => {
    const noReleases = render(
      makeHealth({ releaseStatus: 'none' }),
    );

    const unavailable = render(
      makeHealth({ releaseStatus: 'unavailable' }),
    );

    expect(noReleases).toContain('No releases</li>');
    expect(noReleases).not.toContain('Unavailable</li>');
    expect(unavailable).toContain('Unavailable</li>');
    expect(unavailable).not.toContain('No releases</li>');
  });
});
describe('RepoHealthComparison', () => {
  const render = (props: Parameters<typeof RepoHealthComparison>[0]) =>
    renderToStaticMarkup(
      createElement(RepoHealthComparison, props),
    );

  it('renders an accessible comparison table with both repository names', () => {
    const html = render({
      repoA: { name: 'frontend' },
      repoB: { name: 'backend' },
    });

    expect(html).toContain('aria-labelledby="repo-health-heading"');
    expect(html).toContain('id="repo-health-heading"');
    expect(html).toContain('Repository Health Comparison');
    expect(html).toContain('<table');
    expect(html).toMatch(/<th\b[^>]*>frontend<\/th>/);
    expect(html).toMatch(/<th\b[^>]*>backend<\/th>/);
    expect(html.match(/scope="col"/g)).toHaveLength(3);
    expect(html.match(/scope="row"/g)).toHaveLength(6);
  });

  it('renders the health score breakdown for both repositories', () => {
    const recent = new Date().toISOString();
    const html = render({
      repoA: {
        name: 'frontend',
        description: 'UI',
        homepage: 'https://example.com',
        pushed_at: recent,
        stargazers_count: 20000,
        forks_count: 2000,
        contributorCount: 80,
        health: makeHealth({
          license: { key: 'mit', name: 'MIT License', spdxId: 'MIT' },
          topics: ['a', 'b', 'c'],
          latestRelease: { ...release, publishedAt: recent },
          releaseStatus: 'found',
        }),
      },
      repoB: { name: 'backend' },
    });

    expect(html).toContain('aria-label="Repository health scores"');
    for (const label of ['Overall', 'Maintenance', 'Activity', 'Documentation', 'Community']) {
      expect(html).toContain(`>${label}</dt>`);
    }
    expect(html.match(/>100<\/span>/g)).toHaveLength(5);
    expect(html.match(/>0<\/span>/g)).toHaveLength(5);
  });

  it('renders all six repository health signals', () => {
    const html = render({
      repoA: { name: 'frontend' },
      repoB: { name: 'backend' },
    });

    for (const label of [
      'License',
      'Status',
      'Repository type',
      'Default branch',
      'Latest release',
      'Topics',
    ]) {
      expect(html).toContain(`${label}</span>`);
    }
  });

  it('renders contrasting health metadata for both repositories', () => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({
          license: {
            key: 'mit',
            name: 'MIT License',
            spdxId: 'MIT',
          },
          defaultBranch: 'develop',
          topics: ['typescript'],
        }),
      },
      repoB: {
        name: 'backend',
        archived: true,
        fork: true,
        default_branch: 'master',
        topics: ['python'],
      },
    });

    expect(html).toContain('MIT</span>');
    expect(html).toContain('No license</span>');
    expect(html).toContain('Active</span>');
    expect(html).toContain('Archived (read-only)');
    expect(html).toContain('Source repository');
    expect(html).toContain('Fork</span>');
    expect(html).toContain('develop</code>');
    expect(html).toContain('master</code>');
    expect(html).toContain('typescript</span>');
    expect(html).toContain('python</span>');
  });

  it('renders empty topic states for repositories without topics', () => {
    const html = render({
      repoA: { name: 'frontend' },
      repoB: { name: 'backend' },
    });

    expect(html.match(/No topics/g)).toHaveLength(2);
  });

  it('renders all topics when there are exactly eight', () => {
    const topics = Array.from(
      { length: 8 },
      (_, index) => `topic-${index + 1}`,
    );

    const html = render({
      repoA: { name: 'frontend', topics },
      repoB: { name: 'backend' },
    });

    for (const topic of topics) {
      expect(html).toContain(`${topic}</span>`);
    }

    expect(html).not.toContain('more</span>');
  });

  it('limits visible topics to eight and summarizes the remaining topics', () => {
    const topics = Array.from(
      { length: 10 },
      (_, index) => `topic-${index + 1}`,
    );

    const html = render({
      repoA: { name: 'frontend', topics },
      repoB: { name: 'backend' },
    });

    for (const topic of topics.slice(0, 8)) {
      expect(html).toContain(`${topic}</span>`);
    }

    expect(html).not.toContain('topic-9</span>');
    expect(html).not.toContain('topic-10</span>');
    expect(html).toContain('+2 more');
    expect(html).toContain('title="topic-9, topic-10"');
  });

  it('renders a release link with safe external link attributes', () => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({
          latestRelease: release,
          releaseStatus: 'found',
        }),
      },
      repoB: { name: 'backend' },
    });

    expect(html).toContain(`href="${release.url}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('v2.0.0</a>');
    expect(html).toContain('Version 2</span>');
  });

  it('renders a release without a link when its URL is missing', () => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({
          latestRelease: {
            ...release,
            url: null,
            publishedAt: null,
          },
          releaseStatus: 'found',
        }),
      },
      repoB: { name: 'backend' },
    });

    expect(html).toContain('v2.0.0</span>');
    expect(html).not.toMatch(/<a\b/);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'not-a-url',
    'ftp://example.com/release',
  ])('renders unsafe release URL %j as plain text', (unsafeUrl) => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({
          latestRelease: {
            ...release,
            url: unsafeUrl,
            publishedAt: null,
          },
          releaseStatus: 'found',
        }),
      },
      repoB: { name: 'backend' },
    });

    expect(html).toContain('v2.0.0</span>');
    expect(html).not.toContain(`href="${unsafeUrl}"`);
    expect(html).not.toMatch(/<a\b[^>]*>v2\.0\.0<\/a>/);
  });

  it('does not repeat the release name when it matches the tag', () => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({
          latestRelease: {
            ...release,
            name: release.tag,
            url: null,
            publishedAt: null,
          },
          releaseStatus: 'found',
        }),
      },
      repoB: { name: 'backend' },
    });

    expect(html.match(/v2\.0\.0/g)).toHaveLength(1);
  });

  it('distinguishes no releases from unavailable release data', () => {
    const html = render({
      repoA: {
        name: 'frontend',
        health: makeHealth({ releaseStatus: 'none' }),
      },
      repoB: {
        name: 'backend',
        health: makeHealth({ releaseStatus: 'unavailable' }),
      },
    });

    expect(html).toContain('No releases</span>');
    expect(html).toContain('Unavailable</span>');
  });
});