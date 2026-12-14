// Your open PRs, from one GitHub GraphQL query through `gh`, and any one PR by
// its number. See specs/architecture/discovery.md, "Your open PRs".

import type { PullRequest, RepoKey } from '../types.ts';
import { run } from './exec.ts';
import { normalizeOrigin } from './origin.ts';

export interface Pr {
  repo: RepoKey;            // the base repo, e.g. github.com/xtermjs/xterm.js
  headRepo: RepoKey | null; // where the branch lives; differs for a PR from a fork; null if that fork is gone
  repoUrl: string;
  number: number;
  title: string;
  url: string;
  author: string;
  state: PullRequest['state'];
  updatedAt: string;
  headRef: string;
  headSha: string;
  baseRef: string;
  baseSha: string;
}

// For a merged PR, baseRefOid is its base just before the merge.
const FIELDS = `
  number title url state isDraft updatedAt author { login }
  headRefName headRefOid baseRefName baseRefOid
  headRepository { url }
  repository { url }`;

const OPEN = `query {
  search(query: "is:pr is:open author:@me archived:false", type: ISSUE, first: 100) {
    nodes { ... on PullRequest { ${FIELDS} } }
  }
}`;

const ONE = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${FIELDS} } }
}`;

export async function openPrs(): Promise<Pr[]> {
  return parseSearch(JSON.parse(await run('gh', ['api', 'graphql', '-f', `query=${OPEN}`], process.cwd())));
}

// Any PR you can read: open, merged, or closed, by anyone. Null if there's no such PR.
export async function onePr(repo: RepoKey, number: number): Promise<Pr | null> {
  const [host, owner, name] = repo.split('/');
  const args = ['api', 'graphql', '--hostname', host!, '-f', `query=${ONE}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${number}`];
  try {
    const json = JSON.parse(await run('gh', args, process.cwd())) as { data: { repository: { pullRequest: Node } } };
    return toPr(json.data.repository.pullRequest);
  } catch (e) {
    const message = ((e as { stderr?: string }).stderr || (e as Error).message).trim();
    if (message.includes('Could not resolve to a')) return null;
    throw new Error(`Couldn't load #${number} from ${repo}: ${message}`);
  }
}

interface Node {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  isDraft: boolean;
  updatedAt: string;
  author: { login: string } | null;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  baseRefOid: string;
  headRepository: { url: string } | null;
  repository: { url: string };
}

export function parseSearch(json: { data: { search: { nodes: Partial<Node>[] } } }): Pr[] {
  return json.data.search.nodes.filter((n): n is Node => typeof n.number === 'number').map(toPr);
}

export function toPr(n: Node): Pr {
  return {
    repo: normalizeOrigin(n.repository.url)!,
    headRepo: n.headRepository ? normalizeOrigin(n.headRepository.url) : null,
    repoUrl: n.repository.url,
    number: n.number,
    title: n.title,
    url: n.url,
    author: n.author?.login ?? '',
    state: n.state === 'MERGED' ? 'merged' : n.state === 'CLOSED' ? 'closed' : n.isDraft ? 'draft' : 'open',
    updatedAt: n.updatedAt,
    headRef: n.headRefName,
    headSha: n.headRefOid,
    baseRef: n.baseRefName,
    baseSha: n.baseRefOid,
  };
}
