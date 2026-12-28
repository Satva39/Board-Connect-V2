# BoardConnect — how to use the eight game prompts

There is one self-contained implementation prompt for each game in this folder. Use them in separate conversations, one game at a time.

## Required workflow

1. Start a new development conversation and paste the contents of the game's `.md` prompt.
2. Attach the latest full BoardConnect project ZIP. This is the preferred source of truth because it contains the exact files and current state.
3. If you do not attach a ZIP, provide the exact BoardConnect GitHub repository URL. The assistant must inspect that repository before editing; it must not guess a URL. If neither the ZIP nor the repository URL is present, provide the missing source before implementation begins.
4. Ask the assistant to return the fully integrated project ZIP (or only added/changed files if that is what you prefer), plus a clear change and test report.
5. After the game is implemented and tested, use that updated ZIP for the next game chat. This prevents different chats from editing stale copies of the foundation.

## Recommended implementation order

1. Snake & Ladders — validates the room/action/state pipeline with simple turn mechanics.
2. Othello — introduces deterministic board rules and strategic bots.
3. Chess — introduces complex move legality and an external engine.
4. Ludo — introduces several players, token movement and captures.
5. UNO — introduces private hands and hidden information.
6. Housie — introduces server-generated number calls and claim verification.
7. Battleship — introduces private board information and multiple opponents.
8. Business — introduces long-running turns, an economy, offers, auctions and larger state transitions.

This order is a suggestion. All prompts share the same project contract and can be implemented in another order if the latest project ZIP is supplied each time.

## Non-monetary game policy

BoardConnect is a social game platform. Housie, Business and every other game must be free-to-play and non-monetary: no entry fees, wagers, paid tickets, cash prizes, cash-outs, real-money balances, or paid chance-based rewards. Any game currency is fictional, earned in-game and has no real-world value.

## Important rule

Do not run multiple game implementation chats against the same stale ZIP. Merge one finished game, run the full checks, create a new project ZIP, and use that updated ZIP for the next prompt.
