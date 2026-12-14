# Export Grade Python kit

Write `recover(oracle) -> bytes` and run it against the same bounded TEA1 game as the browser:

```bash
python3 run_game.py --trials 6 --solution starters/recover.py
python3 run_game.py --trials 6 --solution solutions/window_search.py
python3 -m unittest discover -s tests -v
```

`oracle.info()` returns the public 32-bit frame number, the start and size of a 256-candidate register window, eight known keystream bytes, the four-byte return width, and the 256-call query budget.

`oracle.keystream({"register": candidate, "count": count})` accepts an integer register inside that trial's declared window and a count from one through eight. It returns the real TEA1 stream bytes for that frame and candidate. `recover` must return the matching register as exactly four big-endian bytes.

Every trial samples a fresh frame and 32-bit register. A win requires the exact register, a transcript query that reproduced all eight known bytes, and reproduction of two withheld bytes. Blind candidate selection succeeds with probability `1 / 256`; the exhaustive reference search should recover every declared trial. The returned value is TEA1's reduced working register, not the original 80-bit input key and not a production radio secret.

The shared fixture in `fixtures/oracle-fixtures.json` uses Midnight Blue's upstream zero-key known-answer test: the browser and this standard-library Python implementation independently reproduce its ten output bytes.
