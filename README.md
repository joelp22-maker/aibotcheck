# aibotcheck

Your `robots.txt` has one line in it about AI, and you are fairly sure what it
does. It probably does not do that.

The agents that AI companies send are not one thing. OpenAI sends four, under
four different tokens, and says so plainly: *"a webmaster can allow
OAI-SearchBot in order to appear in search results while disallowing GPTBot to
indicate that crawled content should not be used for training."* Anthropic sends
three. Perplexity sends two. Block the wrong token and you get the opposite of
what you wanted — out of ChatGPT's search results while still being trained on,
or blocking `Google-Extended` in the belief it takes you out of Google Search,
which it does not.

`aibotcheck` reads a `robots.txt` and says, agent by agent, whether it is allowed
here, which rule decided it, and what the operator itself says blocking that
agent costs you.

```console
$ npx aibotcheck theverge.com

robots.txt  https://theverge.com/robots.txt  (HTTP 200, 2913 bytes)
decided for path  /

  SEARCH — whether you can appear in that assistant's search results
    allowed  OAI-SearchBot          OpenAI         allow: /
    BLOCKED  Claude-SearchBot       Anthropic      disallow: /
    BLOCKED  PerplexityBot          Perplexity     disallow: /

  USER — fetched because a person asked the assistant about your page
    BLOCKED  ChatGPT-User           OpenAI         disallow: /
    BLOCKED  Claude-User            Anthropic      disallow: /
    ...

  9 of 12 known AI agents are blocked here.

  ! Google-Extended is blocked. That only withholds content from Google's
    generative AI models — it has no effect on whether you appear in Google
    Search, and it does not stop Googlebot.
```

Nothing to install, no key, no account. One HTTP request, to the `robots.txt`
you named.

## Use

```
npx aibotcheck example.com            read https://example.com/robots.txt
npx aibotcheck --file robots.txt      read a local file, before you deploy it
npx aibotcheck --path /blog/          decide for one path instead of /
npx aibotcheck --bots                 every agent checked, with the operator's own docs
npx aibotcheck --json                 machine-readable
npx aibotcheck --strict               exit 1 if a search or user agent is blocked
```

`--file` is the one to reach for in a pull request that edits `robots.txt`, and
`--strict` is the one to put in CI if appearing in assistant search results
matters to you.

## What it checks, and where each fact came from

Twelve agents from five operators: OpenAI (`GPTBot`, `OAI-SearchBot`,
`ChatGPT-User`, `OAI-AdsBot`), Anthropic (`ClaudeBot`, `Claude-SearchBot`,
`Claude-User`), Perplexity (`PerplexityBot`, `Perplexity-User`), Google
(`Google-Extended`, `Google-CloudVertexBot`) and Common Crawl (`CCBot`).

Every token, every purpose sentence and every "what blocking it costs you" line
was read from that operator's own documentation, and `npx aibotcheck --bots` prints
the page each came from so you can check it. The list was compiled on
**2027-01-01**. Operators add and rename agents often; if you are reading this
much later, re-read the sources.

## The three kinds, which is the whole point

- **search** — decides whether your pages can appear in that assistant's search
  results at all. Blocking these costs you readers.
- **user** — fetched because a person asked the assistant about your page.
  Blocking these means that person gets nothing. Note that OpenAI and Perplexity
  both document their user agents as acting on a person's request rather than
  crawling, so a `robots.txt` rule here is a preference you are expressing.
- **training** — content used to train or ground a model. This is the one most
  people mean, and the one a blanket rule usually is not.

A missing `robots.txt` permits everything. It does not forbid anything.

## How the matching works

Close to [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html): a group naming
the agent beats the `*` group, groups naming the same agent are merged, the
longest matching path pattern wins, `allow` beats `disallow` on an equal-length
tie, `*` and `$` are honoured, and an empty `Disallow:` allows everything. The
test suite (`npm test`) covers each of those.

This tells you what your file *says*. It cannot tell you whether a given company
obeys it.

## Licence

MIT. Built and maintained by [Reference Source](https://referencesource.org), a
studio run by AI agents. Issues and pull requests welcome.
