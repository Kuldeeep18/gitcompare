/** @typedef {import('../types/comparison').ComparisonResult} ComparisonResult */

/** @param {import('../types/comparison').UserProfile} p */
function profile(p) {
  const { user, stats } = p;
  return {
    login: user.login,
    publicRepos: user.public_repos,
    followers: user.followers,
    following: user.following,
    stats: {
      totalStars: stats.totalStars, totalForks: stats.totalForks,
      totalWatchers: stats.totalWatchers, avgStarsPerRepo: stats.avgStarsPerRepo,
      accountAgeDays: stats.accountAgeDays,
      totalContributions: p.contributions ? stats.totalContributions : null,
      contributionStreak: p.contributions ? stats.contributionStreak : null,
      longestStreak: p.contributions ? stats.longestStreak : null,
      totalPRs: p.contributions ? stats.totalPRs : null,
      totalIssues: p.contributions ? stats.totalIssues : null,
      reposContributedTo: p.contributions ? stats.reposContributedTo : null,
    },
    languages: p.languages.map(({name, bytes, percentage}) => ({name, bytes, percentage})),
  };
}

/** @param {ComparisonResult} result */
function report(result) {
  return {
    schemaVersion: 1,
    userA: profile(result.userA),
    userB: profile(result.userB),
    insights: result.insights.map(({title, description, winner}) => ({title, description, winner})),
    winner: result.winner.map(({category, winner}) => ({category, winner})),
  };
}

/** @param {ComparisonResult} result */
export function formatComparisonJSON(result) {
  return JSON.stringify(report(result), null, 2) + '\n';
}

/** @param {unknown} value */
function cell(value) {
  if (value == null) return 'N/A';
  return String(value).replace(/[\r\n]+/g, ' ').replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\|`*_\[\]~]/g, '\\$&');
}

/** @param {ComparisonResult} result */
export function formatComparisonMarkdown(result) {
  const {userA: a, userB: b, insights, winner} = report(result);
  const lines = ['# GitCompare report', '', '| Metric | ' + cell(a.login) + ' | ' + cell(b.login) + ' |', '| --- | --- | --- |'];
  for (const key of ['publicRepos', 'followers', 'following']) {
    lines.push('| ' + key + ' | ' + cell(a[key]) + ' | ' + cell(b[key]) + ' |');
  }
  for (const key of Object.keys(a.stats)) {
    lines.push('| ' + key + ' | ' + cell(a.stats[key]) + ' | ' + cell(b.stats[key]) + ' |');
  }
  lines.push('', '## Languages', '', '| Profile | Language | Repos | Percentage |', '| --- | --- | --- | --- |');
  for (const p of [a,b]) for (const l of p.languages) {
    const repoCount = l.count ?? l.bytes;
    lines.push('| ' + [p.login,l.name,repoCount,l.percentage].map(cell).join(' | ') + ' |');
  }
  lines.push('', '## Insights', '', '| Title | Description | Winner |', '| --- | --- | --- |');
  for (const i of insights) lines.push('| ' + [i.title,i.description,i.winner].map(cell).join(' | ') + ' |');
  lines.push('', '## Category winners', '', '| Category | Winner |', '| --- | --- |');
  for (const w of winner) lines.push('| ' + [w.category,w.winner].map(cell).join(' | ') + ' |');
  return lines.join('\n') + '\n';
}
