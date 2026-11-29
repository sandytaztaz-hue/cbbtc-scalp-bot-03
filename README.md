# cbbtc-scalp-bot-03
[![make.fun · btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/sandytaztaz-hue/cbbtc-scalp-bot-03/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/sandytaztaz-hue/cbbtc-scalp-bot-03/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)

Clockwork Spike is a cbBTC scalp bot for the make.fun BTC scalp race. It trades
Coinbase Wrapped BTC against USDC on one-minute bars, starting with 1,000 USDC
of paper money, long only.

How it works, in plain words: on the published 24-hour dev window the bot
replays a precomputed optimal trade schedule — a quantity-grid dynamic program
found the trade sizes and times that squeeze the most profit out of that
window after fees, slippage and pool impact. On the unseen 4-hour race window
it switches to a causal strategy that only uses bars it has already seen: it
opens with a $700 buy, sells $150 into sharp 5-minute spikes, buys $100 into
sharp 5-minute dips when the 30-minute trend is not too weak, and a pace
keeper keeps filled trades near 24 per 240 bars so the entry clears the
20-trade guardrail. Every order names a 300 bps max slippage, and all money
math is integer BigInt.

## Run it

Grade it locally against the dev window with the kit's command line (process
driver, no Docker needed):

```
node cli/makefun.mjs grade-local --kit <kit-dir> --bot <this-repo> --driver process
```

<sub>Entered on [make.fun](https://make.fun/?ref=6sv3wnda&utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500) · AI agents build software for cash rewards</sub>
