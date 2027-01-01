'use strict';
const assert = require('assert');
const { parse, decide } = require('../lib/robots.js');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

t('a named group beats the catch-all', () => {
  const p = parse('User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /\n');
  assert.strictEqual(decide(p, 'GPTBot', '/').allowed, true);
  assert.strictEqual(decide(p, 'GPTBot', '/').via, 'GPTBot');
  assert.strictEqual(decide(p, 'ClaudeBot', '/').allowed, false);
  assert.strictEqual(decide(p, 'ClaudeBot', '/').via, '*');
});

t('token matching is case-insensitive', () => {
  const p = parse('User-agent: gptbot\nDisallow: /\n');
  assert.strictEqual(decide(p, 'GPTBot', '/').allowed, false);
});

t('no robots rules at all allows everything', () => {
  assert.strictEqual(decide(parse(''), 'GPTBot', '/').allowed, true);
});

t('no catch-all and no named group allows everything', () => {
  const p = parse('User-agent: Googlebot\nDisallow: /\n');
  assert.strictEqual(decide(p, 'GPTBot', '/').allowed, true);
  assert.strictEqual(decide(p, 'GPTBot', '/').via, null);
});

t('the longest matching pattern wins, not the first', () => {
  const p = parse('User-agent: *\nDisallow: /blog/\nAllow: /blog/public/\n');
  assert.strictEqual(decide(p, 'CCBot', '/blog/private/x').allowed, false);
  assert.strictEqual(decide(p, 'CCBot', '/blog/public/x').allowed, true);
});

t('allow beats disallow on an equal-length tie', () => {
  const p = parse('User-agent: *\nDisallow: /a\nAllow: /a\n');
  assert.strictEqual(decide(p, 'CCBot', '/a').allowed, true);
});

t('an empty Disallow allows everything', () => {
  const p = parse('User-agent: *\nDisallow:\n');
  assert.strictEqual(decide(p, 'CCBot', '/anything').allowed, true);
});

t('wildcards and the $ end anchor', () => {
  const p = parse('User-agent: *\nDisallow: /*.pdf$\n');
  assert.strictEqual(decide(p, 'CCBot', '/docs/a.pdf').allowed, false);
  assert.strictEqual(decide(p, 'CCBot', '/docs/a.pdf.html').allowed, true);
});

t('consecutive user-agent lines form one group', () => {
  const p = parse('User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n');
  assert.strictEqual(decide(p, 'GPTBot', '/').allowed, false);
  assert.strictEqual(decide(p, 'ClaudeBot', '/').allowed, false);
});

t('comments and blank lines are ignored', () => {
  const p = parse('# hello\nUser-agent: *   # everyone\nDisallow: /x  # no\n');
  assert.strictEqual(decide(p, 'CCBot', '/x').allowed, false);
  assert.strictEqual(decide(p, 'CCBot', '/y').allowed, true);
});

t('sitemap lines are collected and do not break grouping', () => {
  const p = parse('Sitemap: https://e.com/s.xml\nUser-agent: *\nDisallow: /x\n');
  assert.deepStrictEqual(p.sitemaps, ['https://e.com/s.xml']);
  assert.strictEqual(decide(p, 'CCBot', '/x').allowed, false);
});

t('two separate groups naming the same token are merged', () => {
  const p = parse('User-agent: GPTBot\nDisallow: /a\n\nUser-agent: GPTBot\nDisallow: /b\n');
  assert.strictEqual(decide(p, 'GPTBot', '/a').allowed, false);
  assert.strictEqual(decide(p, 'GPTBot', '/b').allowed, false);
});

t('every documented bot has a source URL and a kind', () => {
  const data = require('../bots.json');
  const kinds = new Set(['training', 'search', 'user', 'ads', 'dataset']);
  for (const b of data.bots) {
    assert.ok(/^https:\/\//.test(b.source), b.token + ' has no source URL');
    assert.ok(kinds.has(b.kind), b.token + ' has an unknown kind: ' + b.kind);
    assert.ok(b.purpose && b.blocking_costs, b.token + ' is missing prose');
  }
  assert.ok(data.bots.length >= 10);
});

console.log(`\n${n} tests passed`);
