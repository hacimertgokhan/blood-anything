# Example projects

Each project pairs a small original program with working Blood source and a set of behavioral checks. Start in the repository root with Node.js 22.12+, Python 3 and Blood 0.0.30.

| Project | Original | Blood source | What to check |
| --- | --- | --- | --- |
| [Payment totals](fees) | [JavaScript](fees/total.js) | [Fee library](fees/blood-ports/fees/core/fee.blood) and [total](fees/blood-ports/total/port/main.blood) | Two layers share a capped fee. Verify rounding and dependency invalidation across 20 cases. |
| [URL slugs](slug) | [Python](slug/slug.py) | [Slug generator](slug/blood-ports/slug/port/main.blood) | Collapse separators and preserve the original ASCII policy in 10 cases, including Unicode inputs. |
| [Shipping calculator](shipping) | [JavaScript](shipping/shipping.mjs) | [Quote engine](shipping/blood-ports/shipping/port/main.blood) | Check a half-kilogram pricing boundary, byte-exact JSON and invalid weights in 12 cases. |

Run all examples locally with `sh examples/check.sh`. This refreshes the example baselines, then checks every layer against its original. To try one project by hand, use the following commands.

```sh
cd examples/shipping
node ../../src/cli.js plan
node ../../src/cli.js record shipping
node ../../src/cli.js verify
node ../../src/cli.js enable shipping
node ../../src/cli.js run shipping -- 501
# {"grams":501,"cents":575}
node ../../src/cli.js disable shipping
```

Change the billing interval in the Blood source and run `node ../../src/cli.js diff shipping` to see the first mismatch. Restore the interval before enabling the layer again. A fresh recording is necessary only when the original or contract changes.
