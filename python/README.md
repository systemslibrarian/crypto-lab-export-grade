# Export Grade Python kit

The same Challenge as the page, on your own computer. You need Python 3.10 or
newer and nothing else.

## Start here

```bash
python3 run_game.py starters/recover.py
python3 run_game.py solutions/window_search.py --trials 20
python3 -m unittest discover -s tests -v
```

Write your program in `starters/recover.py` (or in a new file) and run it with
`run_game.py`. Each run plays 10 fresh games unless you give `--trials`.

## The game

TEA1 takes an 80-bit key, but it first turns the key into one 32-bit (4-byte)
register, and the keystream depends only on that register and the public frame
number. Each game picks a fresh random frame number and a fresh random register.
You know the first 8 keystream bytes. Your program must find the register.

Write `def recover(oracle) -> bytes:`. The `oracle` has two methods:

- `oracle.info()` returns a dictionary with the public facts of the game. You may
  call it at most 2 times.
  - `frame_number`: the public 32-bit frame number.
  - `window_start` and `window_size`: the hidden register is one of the 256
    registers `window_start`, `window_start + 1`, ..., `window_start + 255`.
  - `known_bytes`: 8.
  - `target_stream`: the 8 known keystream bytes of the hidden register.
  - `return_bytes`: 4, the length of your answer.
  - `query_budget`: 256.
- `oracle.keystream({"register": r, "count": n})` returns the first `n` keystream
  bytes that TEA1 makes from register `r` and this game's frame. `r` must be a
  whole number inside the window, and `n` a whole number from 1 to 8. You may
  make at most 256 of these calls in one game.

Return the register as exactly 4 bytes, most significant byte first, for example
`register.to_bytes(4, "big")`. A list of 4 numbers from 0 to 255 is accepted too.

## How a game is won

You win a game when both of these are true:

1. The 4 bytes you return are exactly the hidden register.
2. Your program called `oracle.keystream` with that register and `"count": 8`.
   So the full known stream of your answer is in the list of your calls.

As a last check, the game makes the next 2 keystream bytes of your register,
which `info()` never shows, and compares them with the hidden register's next 2
bytes. With the exact register they always match. This shows that the register
gives you more keystream than you knew.

A program that tests one random register in the window and returns it wins
with probability 1/256. The worked solution wins every game.

## Rules

- Your program runs in a separate Python process, as on the page. It gets only
  `info` and `keystream`; the hidden register stays in the process of
  `run_game.py`.
- One game may take at most 4 seconds of your program's time. Here the time that
  `run_game.py` spends computing TEA1 for your calls is not counted, because
  TEA1 in Python is much slower than on the page.
- A broken rule (a call outside the window, a 257th `keystream` call, a third
  `info` call, a return value that is not 4 bytes, an exception, a time-out) ends
  the game and the whole batch, even when your program catches the error. It is
  never counted as a loss.
- These helpers are in scope, as on the page: `hex`, `xor`, `blocks`, `concat`,
  `equal`, `complement`, `fill`. Your `print` output appears in the terminal.

The returned value is TEA1's 32-bit working register, not the original 80-bit
key and not a secret of any real radio.

## What is in the kit

- `oracle.py`: the game. It holds its own Python copy of TEA1.
- `run_game.py`: plays fresh games with your program and counts the wins.
- `starters/recover.py`: the starting point, with a `# TODO`.
- `solutions/window_search.py`: the worked solution with comments.
- `fixtures/oracle-fixtures.json`: Midnight Blue's published TEA1 test vector
  (all-zero key, frame `0x11111111`). With that key the register is `0xc24e273b`,
  and its first 10 keystream bytes are `d33fd8a605a0a1bb9023`. The page and this
  kit both reproduce them.
- `tests/`: checks of the game rules and of `run_game.py`.
- `labkit/`: the byte helpers.
