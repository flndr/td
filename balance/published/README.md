# The published balance summary

`summary.html` is the latest balance summary that was published: the owner's short page of the balancing
framework's results (`concept/docs/balance/REPORTS.md`, "The summary"), one self-contained HTML document. The
website serves it at `lab/report/` (https://flndr.github.io/td/lab/report/), copied by
`scripts/site-assemble.ts`. The results behind it take hours of machine time and live in `balance/out/`, which
is not in git, so the site cannot make the page itself: this copy is what it shows until it is refreshed.

| | |
| --- | --- |
| Made by | `bun scripts/balance.ts report --summary` |
| Date of the report | 2026-12-13 |
| Configuration | production |
| Engine hash | 8998390834369afd |
| Benchmarks, runs | 26 benchmarks, 121,770 runs |
| Copied from | `balance/out/report/summary.html` on 2026-12-13 |
| Size | 634 KB |

`summary.json` holds the same facts for the landing page.

## To refresh it

```
bun scripts/balance.ts report --summary     # after the benchmarks you want in it have run (hours for the full set)
bun scripts/balance-publish.ts              # copies the newest balance/out/**/summary.html here, says what it replaced
```

Then commit `balance/published/`. The next site build (`bun scripts/site-assemble.ts --build`) publishes it.
