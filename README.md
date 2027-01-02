# GitCompare 🚀 — Open Source Developer Analytics & GitHub Comparison Platform

![WOCS 2026](https://img.shields.io/badge/WOCS-2026-0ea5e9?style=for-the-badge)

GitCompare is a modern, responsive full-stack platform designed to compare developer profiles side-by-side. It parses user public repositories, contribution calendars, streaks, and programming languages to rank developers, award performance badges, compare code repositories, and generate downloadable PDF summaries.

Built for Winter of Code Social (WOCS) 2026 contributors, this repository is fully ready for developer collaboration.

---

## 🎨 Visual Preview

### Landing Dashboard
![Landing Dashboard View](public/screenshot-landing.png)

### Developer Stats & Language Comparison View
![Developer Comparison View](public/screenshot-compare.png)

---

## 🎨 Key Features

1. **Side-by-Side Comparison:** Compares bio parameters, repositories, forks, watchers, stars, pull requests, and issues.
2. **Language Analysis:** Visually tracks primary programming language usage percentages.
3. **Capability Radar Chart:** Identifies code output, OSS impact, community size, consistency, and growth shapes.
4. **Repository Comparisons:** Inputs two repositories in `owner/repo` formats to map issue count, forks, size, and stargazers.
5. **Leaderboard Table:** Locally saves comparisons and ranks them dynamically by developer score.
6. **Analytics Scorecard:** Calculates a developer's score out of 100 based on contributions, consistency, and community metrics.
7. **Report Exports:** Downloads developer comparison reports as PDF, Markdown, or JSON files, generated on the client side.
8. **Shareable URLs:** Shares comparisons through unique links that reopen the same profiles.

---


## 📡 API Endpoints

GitCompare uses Next.js API routes to retrieve developer and repository information from GitHub.

| Endpoint | Query Parameters | Description |
|---|---|---|
| `/api/github/compare` | `userA`, `userB` | Compares two GitHub developer profiles. |
| `/api/github/user` | `username` | Retrieves information about a GitHub user. |
| `/api/github/repos` | `repo` | Retrieves repository details. |
| `/api/github/rate-limit` | None | Reports the remaining GitHub API quota, when it resets, and whether a token is configured. Never returns the token. |

### Example Requests

**Compare developers:**
`/api/github/compare?userA=octocat&userB=torvalds`

**Retrieve a user:**
`/api/github/user?username=octocat`

**Retrieve repository details:**
`/api/github/repos?repo=facebook/react`

**Check the GitHub API quota:**
`/api/github/rate-limit`

---


## 📥 Export Formats

GitCompare supports exporting comparison reports and leaderboard data.

### Developer Comparison
- **PDF:** Downloads a visual comparison report.
- **Markdown:** Downloads a formatted comparison report.
- **JSON:** Downloads structured comparison data.

### Leaderboard
- **CSV:** Exports leaderboard entries in tabular format.
- **JSON:** Exports leaderboard entries as structured data.

Exports are generated on the client side and downloaded directly to the user's device.

---

## 🔗 URL Deep Linking

GitCompare supports URL query parameters to open specific comparisons and analytics pages directly.

| Query Parameters | Purpose |
|---|---|
| `?user1=<username>&user2=<username>` | Opens a comparison between two GitHub developers. |
| `?repo1=<owner/repo>&repo2=<owner/repo>` | Opens a comparison between two GitHub repositories. |
| `?username=<username>` | Opens analytics for a specific GitHub user. |

These links can be shared with others to access specific comparisons and analytics pages.

---

## 🛠️ Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS (v4)
- **Charts:** Recharts
- **PDF Engines:** html2canvas + jsPDF
- **Theme Support:** next-themes (Dark / Light mode support)
- **Testing:** Vitest

---

## ⚙️ Local Development Setup

Follow these simple steps to run GitCompare locally:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/YOUR_USERNAME/GitCompare.git
   cd GitCompare
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Environment Setup:**
   Copy [`.env.example`](.env.example) to `.env.local` at the root of the project, then uncomment `GITHUB_TOKEN` and set it to your token:
   ```bash
   cp .env.example .env.local
   ```
   *Note: Personal Access Tokens can be generated in GitHub Developer settings. They raise the API query limit from 60 to 5,000 requests/hour.*
4. **Start the local server:**
   ```bash
   npm run dev
   ```
5. **Preview the app:**
   Open [http://localhost:3000](http://localhost:3000) on your local browser.
6. **Run the tests:**
   ```bash
   npm test
   ```

### End-to-End (E2E) Tests

Run the Playwright Chromium test suite locally against the production build:

1. **Install dependencies:**
   ```bash
   npm ci
   ```
2. **Install Chromium:**
   ```bash
   npx playwright install chromium
   ```
3. **Build the application:**
   ```bash
   npm run build
   ```
4. **Run the E2E suite:**
   ```bash
   npm run test:e2e
   ```

---

## 🏗️ Architecture

```text
src/
├── app/                  # Route layouts, pages and API endpoints
├── components/           # Reusable layout and custom visual cards
├── hooks/                # Custom React state hooks
├── lib/                  # GitHub REST/GraphQL connection utilities
├── services/             # Analytics and comparison services; the leaderboard is saved in localStorage
├── test/                 # Test data factories
├── types/                # TypeScript interfaces
├── utils/                # Date/number formatting and algorithms
```

---

## 🤝 Contributing

We welcome all contributions! Please review our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before getting started.

If you are looking for issue ideas, checkout [ISSUES.md](ISSUES.md) which lists over 50 structured developer tasks categorized by difficulty label.

### Winter of Code Social (WOCS) 2026
This project participates in **Winter of Code Social (WOCS) 2026**:
- **Register as a contributor:** [https://woc.codesocial.tech](https://woc.codesocial.tech)
- **Community & Help:** Join the Code Social Discord server and find this project under `#find-a-project`.
- **Issue Labels:** Eligible WOCS issues use `wocs` paired with one difficulty label:
  - [`level 1`](https://github.com/Kuldeeep18/gitcompare/issues?q=is%3Aissue+is%3Aopen+label%3Awocs+label%3A%22level+1%22): Beginner-friendly / smaller scoped changes (2 points)
  - [`level 2`](https://github.com/Kuldeeep18/gitcompare/issues?q=is%3Aissue+is%3Aopen+label%3Awocs+label%3A%22level+2%22): Moderate multi-file changes or logic fixes (5 points)
  - [`level 3`](https://github.com/Kuldeeep18/gitcompare/issues?q=is%3Aissue+is%3Aopen+label%3Awocs+label%3A%22level+3%22): Complex features, performance or architectural improvements (11 points)

> **Before starting work:** Comment on an unassigned `wocs` issue to ask for it, and wait until the maintainer assigns you. Work on one issue at a time, and link the issue in your PR with `Closes #<number>`.

## Redis Profile Analytics Cache

GitCompare optionally supports Upstash Redis REST API caching to reduce repeated GitHub API requests.

### Environment Variables

Set these variables in your .env.local file (they are listed in `.env.example`):

```env
UPSTASH_REDIS_REST_URL=your_upstash_redis_rest_url
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token
```

Cache entries expire after 5 minutes (300 seconds). Redis is optional. If Redis is unavailable or not configured, GitCompare continues fetching profile data directly from GitHub.

Keep Redis credentials private and never commit .env.local.
