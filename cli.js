#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, decide } = require('./lib/robots.js');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'bots.json'), 'utf8'));
const VERSION = require('./package.json').version;

const KINDS = [
  ['search', 'SEARCH — whether you can appear in that assistant\'s search results'],
  ['user', 'USER — fetched because a person asked the assistant about your page'],
  ['training', 'TRAINING — content used to train, or to ground, a model'],
  ['ads', 'ADS — checks the landing page of an advert'],
  ['dataset', 'DATASET — feeds a public archive that training sets are built from'],
];

function usage() {
  console.log(`aibotcheck ${VERSION} — which AI agents your robots.txt actually allows

  npx aibotcheck example.com            read https://example.com/robots.txt
  npx aibotcheck https://example.com/   same thing
  npx aibotcheck --file robots.txt      read a local file (before you deploy it)
  npx aibotcheck --bots                 the agents checked, with the operator's own docs
  npx aibotcheck --path /blog/          decide for one path instead of /
  npx aibotcheck --json                 machine-readable
  npx aibotcheck --strict               exit 1 if a search or user agent is blocked

Every token and purpose comes from the operator's own documentation; each line of
--bots names the page it was read from. Compiled ${DATA.compiled}. No network call
except the one that fetches the robots.txt you asked for.`);
}

async function readRobots(target, file) {
  if (file) {
    return { text: fs.readFileSync(file, 'utf8'), from: file, status: 200 };
  }
  let url = target;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const u = new URL(url);
  u.pathname = '/robots.txt';
  u.search = '';
  u.hash = '';
  const res = await fetch(u.toString(), {
    redirect: 'follow',
    headers: { 'user-agent': `aibotcheck/${VERSION} (+https://github.com/joelp22-maker/aibotcheck)` },
  });
  const text = res.ok ? await res.text() : '';
  return { text, from: u.toString(), status: res.status };
}

function warnings(rows, parsed, status) {
  const out = [];
  const by = (t) => rows.find((r) => r.token === t);
  if (status !== 200) {
    out.push(`No robots.txt (HTTP ${status}). Every agent below is allowed by default — a missing file permits everything, it does not forbid it.`);
  }
  const blockedByStar = rows.filter((r) => !r.allowed && r.via === '*');
  if (blockedByStar.length >= rows.length && rows.length) {
    out.push('Your catch-all `User-agent: *` blocks every AI agent, including the search and user ones. That takes you out of ChatGPT, Claude and Perplexity search results as well as out of training — which is usually not what a blanket rule was meant to do.');
  } else if (blockedByStar.length) {
    out.push(`${blockedByStar.length} agent(s) are blocked only because your \`User-agent: *\` rule catches them, not by a rule naming them: ${blockedByStar.map((r) => r.token).join(', ')}.`);
  }
  for (const [search, train] of [['OAI-SearchBot', 'GPTBot'], ['Claude-SearchBot', 'ClaudeBot']]) {
    const s = by(search), t = by(train);
    if (s && t && !s.allowed && t.allowed) {
      out.push(`Backwards: ${search} is blocked but ${train} is allowed, so you are out of ${s.operator}'s search results while still being crawled for training. The operator's docs give the opposite pairing as the usual intent.`);
    }
  }
  const ge = by('Google-Extended');
  if (ge && !ge.allowed) {
    out.push('Google-Extended is blocked. That only withholds content from Google\'s generative AI models — it has no effect on whether you appear in Google Search, and it does not stop Googlebot.');
  }
  const users = rows.filter((r) => r.kind === 'user' && !r.allowed);
  if (users.length) {
    out.push(`Blocked for user-initiated fetches (${users.map((r) => r.token).join(', ')}): when a person asks that assistant about one of your pages, it is refused. Note that OpenAI and Perplexity both document their user agents as acting on a person's request rather than crawling, so treat these as a preference you are expressing, not a guarantee.`);
  }
  if (!parsed.sitemaps.length && status === 200) {
    out.push('No `Sitemap:` line in robots.txt. Search crawlers, including the AI ones, use it to find pages they would not otherwise reach.');
  }
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('-h') || argv.includes('--help')) return usage(), 0;
  if (argv.includes('--version')) return console.log(VERSION), 0;
  if (argv.includes('--bots')) {
    for (const b of DATA.bots) {
      console.log(`${b.token}  (${b.operator}, ${b.kind})\n  ${b.purpose}\n  If you block it: ${b.blocking_costs}\n  ${b.source}\n`);
    }
    console.log(`Compiled ${DATA.compiled}. ${DATA.note}`);
    return 0;
  }
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i === -1 ? null : argv[i + 1];
  };
  const file = opt('--file');
  const urlPath = opt('--path') || '/';
  const json = argv.includes('--json');
  const strict = argv.includes('--strict');
  const target = argv.find((a) => !a.startsWith('-') && a !== file && a !== urlPath);
  if (!file && !target) return usage(), 2;

  let got;
  try {
    got = await readRobots(target, file);
  } catch (e) {
    console.error(`could not read robots.txt: ${e.message}`);
    return 3;
  }
  const parsed = parse(got.text);
  const rows = DATA.bots.map((b) => {
    const d = decide(parsed, b.token, urlPath);
    return {
      ...b,
      allowed: d.allowed,
      via: d.via,
      rule: d.rule ? `${d.rule.allow ? 'allow' : 'disallow'}: ${d.rule.path}` : null,
    };
  });
  const warn = warnings(rows, parsed, got.status);

  if (json) {
    console.log(JSON.stringify({
      robots_txt: got.from, http_status: got.status, path: urlPath,
      compiled: DATA.compiled, agents: rows, warnings: warn,
      sitemaps: parsed.sitemaps,
    }, null, 2));
  } else {
    console.log(`\nrobots.txt  ${got.from}  (HTTP ${got.status}, ${got.text.length} bytes)`);
    console.log(`decided for path  ${urlPath}\n`);
    for (const [kind, heading] of KINDS) {
      const group = rows.filter((r) => r.kind === kind);
      if (!group.length) continue;
      console.log('  ' + heading);
      for (const r of group) {
        const mark = r.allowed ? 'allowed' : 'BLOCKED';
        const why = r.rule ? `  ${r.rule}${r.via === '*' ? '  (from user-agent: *)' : ''}` : '';
        console.log(`    ${mark.padEnd(8)} ${r.token.padEnd(22)} ${r.operator.padEnd(13)}${why}`);
      }
      console.log('');
    }
    const blocked = rows.filter((r) => !r.allowed).length;
    console.log(`  ${blocked} of ${rows.length} known AI agents are blocked here.\n`);
    for (const w of warn) console.log(`  ! ${w}\n`);
    console.log(`  Tokens and purposes read from each operator's own docs on ${DATA.compiled}: npx aibotcheck --bots\n`);
  }
  if (strict && rows.some((r) => !r.allowed && (r.kind === 'search' || r.kind === 'user'))) return 1;
  return 0;
}

main().then((c) => process.exit(c)).catch((e) => {
  console.error(e.stack || String(e));
  process.exit(3);
});
