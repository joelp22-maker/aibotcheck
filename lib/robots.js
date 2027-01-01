'use strict';
// A robots.txt parser and matcher close to RFC 9309.
//
// Group selection: a group whose `user-agent` line names the crawler's product
// token (case-insensitively) beats the `*` group. Several groups naming the
// same token are merged. If nothing names it, the `*` group applies; if there
// is no `*` group either, everything is allowed.
//
// Rule evaluation: the longest matching path pattern wins. On an equal-length
// tie, allow beats disallow. `*` matches any run of characters and `$` anchors
// the end. An empty `Disallow:` means "allow everything".

function parse(text) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  const other = { sitemaps: [], crawlDelay: {} };
  for (let raw of String(text).split(/\r?\n/)) {
    const hash = raw.indexOf('#');
    if (hash !== -1) raw = raw.slice(0, hash);
    const line = raw.trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent' || field === 'useragent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    if (field === 'sitemap') { other.sitemaps.push(value); continue; }
    lastWasAgent = false;
    if (!cur) continue;
    if (field === 'allow' || field === 'disallow') {
      cur.rules.push({ allow: field === 'allow', path: value });
    } else if (field === 'crawl-delay') {
      for (const a of cur.agents) other.crawlDelay[a] = value;
    }
  }
  return { groups, ...other };
}

// Every group that applies to this token, and how it was chosen.
function groupsFor(parsed, token) {
  const t = String(token).toLowerCase();
  const named = parsed.groups.filter((g) => g.agents.includes(t));
  if (named.length) return { rules: named.flatMap((g) => g.rules), via: token };
  const star = parsed.groups.filter((g) => g.agents.includes('*'));
  if (star.length) return { rules: star.flatMap((g) => g.rules), via: '*' };
  return { rules: [], via: null };
}

function patternToRegExp(pattern) {
  let p = pattern;
  let anchored = false;
  if (p.endsWith('$')) { anchored = true; p = p.slice(0, -1); }
  let out = '';
  for (const ch of p) {
    if (ch === '*') out += '.*';
    else out += ch.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + out + (anchored ? '$' : ''));
}

// Does `path` match this rule, and how specific is the match?
function ruleLength(rule) {
  return rule.path.replace(/\$$/, '').length;
}

function decide(parsed, token, path) {
  const { rules, via } = groupsFor(parsed, token);
  let best = null;
  for (const r of rules) {
    if (r.path === '') {
      // `Disallow:` with no value allows everything; `Allow:` with no value is
      // ignored by the spec. Treat the empty disallow as a zero-length allow.
      if (!r.allow && !best) best = { allow: true, rule: r, len: 0 };
      continue;
    }
    if (!patternToRegExp(r.path).test(path)) continue;
    const len = ruleLength(r);
    if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) {
      best = { allow: r.allow, rule: r, len };
    }
  }
  if (!best) return { allowed: true, via, rule: null };
  return { allowed: best.allow, via, rule: best.rule };
}

module.exports = { parse, groupsFor, decide, patternToRegExp };
