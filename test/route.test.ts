import { expect, test } from 'bun:test';
import { linkTarget, parseRoute, routeHash } from '../src/ui/route.ts';

test('dashboard', () => {
  expect(parseRoute('')).toEqual({ page: 'dashboard' });
  expect(parseRoute('#/')).toEqual({ page: 'dashboard' });
  expect(routeHash({ page: 'dashboard' })).toBe('#/');
});

test('a delta id with slashes and colons survives the round trip', () => {
  const route = { page: 'delta' as const, id: 'github.com/diffplug/pridm:feat/live-local-deltas', open: ['spec', 'test'] };
  const hash = routeHash(route);
  expect(hash).toBe('#/delta/github.com%2Fdiffplug%2Fpridm%3Afeat%2Flive-local-deltas?open=spec,test');
  expect(parseRoute(hash)).toEqual(route);
});

test('one project', () => {
  const route = { page: 'dashboard' as const, repo: 'github.com/diffplug/pridm' };
  expect(routeHash(route)).toBe('#/project/github.com%2Fdiffplug%2Fpridm');
  expect(parseRoute(routeHash(route))).toEqual(route);
});

test('no open categories', () => {
  expect(parseRoute('#/delta/abc')).toEqual({ page: 'delta', id: 'abc', open: [] });
});

test('a review queue', () => {
  const route = { page: 'queue' as const, repo: 'github.com/diffplug/spotless' };
  expect(routeHash(route)).toBe('#/queue/github.com%2Fdiffplug%2Fspotless');
  expect(parseRoute(routeHash(route))).toEqual(route);
});

test('a link stays in the page only if it is one of its routes', () => {
  const here = 'http://127.0.0.1:5000/x7f3/?n=2#/queue/github.com%2Fdiffplug%2Fspotless';
  expect(linkTarget('#/delta/github.com%2Fdiffplug%2Fspotless%233233', here)).toBe('route');
  expect(linkTarget('https://github.com/diffplug/spotless/pull/3233', here)).toBe('new-tab');
  expect(linkTarget('docs/README.md', here)).toBe('nowhere');
  expect(linkTarget('/etc/passwd', here)).toBe('nowhere');
  expect(linkTarget('mailto:someone@example.com', here)).toBe('nowhere');
});
