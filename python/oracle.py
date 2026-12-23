"""The Export Grade register-recovery game, for your own computer.

This file holds the game: the hidden register, the frame, the known keystream
and the rules. run_game.py runs your program in a separate Python process, so
your program cannot read anything in this file while it plays. It gets an
`oracle` with two methods, info and keystream, and nothing else, as on the page.

The rules, their order and the error texts follow the page's game in
src/challenge/register-recovery.ts.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass, field

WINDOW_SIZE = 256
KNOWN_BYTES = 8
WITHHELD_BYTES = 2
REGISTER_BYTES = 4
QUERY_BUDGET = WINDOW_SIZE
PUBLIC_LIMIT = 2
EXERCISES = ("register-recovery",)

LUT_A = (0xDA86, 0x85E9, 0x29B5, 0x2BC6, 0x8C6B, 0x974C, 0xC671, 0x93E2)
LUT_B = (0x85D6, 0x791A, 0xE985, 0xC671, 0x2B9C, 0xEC92, 0xC62B, 0x9C47)
SBOX = bytes((
    0x9B, 0xF8, 0x3B, 0x72, 0x75, 0x62, 0x88, 0x22, 0xFF, 0xA6, 0x10, 0x4D, 0xA9, 0x97, 0xC3, 0x7B,
    0x9F, 0x78, 0xF3, 0xB6, 0xA0, 0xCC, 0x17, 0xAB, 0x4A, 0x41, 0x8D, 0x89, 0x25, 0x87, 0xD3, 0xE3,
    0xCE, 0x47, 0x35, 0x2C, 0x6D, 0xFC, 0xE7, 0x6A, 0xB8, 0xB7, 0xFA, 0x8B, 0xCD, 0x74, 0xEE, 0x11,
    0x23, 0xDE, 0x39, 0x6C, 0x1E, 0x8E, 0xED, 0x30, 0x73, 0xBE, 0xBB, 0x91, 0xCA, 0x69, 0x60, 0x49,
    0x5F, 0xB9, 0xC0, 0x06, 0x34, 0x2A, 0x63, 0x4B, 0x90, 0x28, 0xAC, 0x50, 0xE4, 0x6F, 0x36, 0xB0,
    0xA4, 0xD2, 0xD4, 0x96, 0xD5, 0xC9, 0x66, 0x45, 0xC5, 0x55, 0xDD, 0xB2, 0xA1, 0xA8, 0xBF, 0x37,
    0x32, 0x2B, 0x3E, 0xB5, 0x5C, 0x54, 0x67, 0x92, 0x56, 0x4C, 0x20, 0x6B, 0x42, 0x9D, 0xA7, 0x58,
    0x0E, 0x52, 0x68, 0x95, 0x09, 0x7F, 0x59, 0x9C, 0x65, 0xB1, 0x64, 0x5E, 0x4F, 0xBA, 0x81, 0x1C,
    0xC2, 0x0C, 0x02, 0xB4, 0x31, 0x5B, 0xFD, 0x1D, 0x0A, 0xC8, 0x19, 0x8F, 0x83, 0x8A, 0xCF, 0x33,
    0x9E, 0x3A, 0x80, 0xF2, 0xF9, 0x76, 0x26, 0x44, 0xF1, 0xE2, 0xC4, 0xF5, 0xD6, 0x51, 0x46, 0x07,
    0x14, 0x61, 0xF4, 0xC1, 0x24, 0x7A, 0x94, 0x27, 0x00, 0xFB, 0x04, 0xDF, 0x1F, 0x93, 0x71, 0x53,
    0xEA, 0xD8, 0xBD, 0x3D, 0xD0, 0x79, 0xE6, 0x7E, 0x4E, 0x9A, 0xD7, 0x98, 0x1B, 0x05, 0xAE, 0x03,
    0xC7, 0xBC, 0x86, 0xDB, 0x84, 0xE8, 0xD1, 0xF7, 0x16, 0x21, 0x6E, 0xE5, 0xCB, 0xA3, 0x1A, 0xEC,
    0xA2, 0x7D, 0x18, 0x85, 0x48, 0xDA, 0xAA, 0xF0, 0x08, 0xC6, 0x40, 0xAD, 0x57, 0x0D, 0x29, 0x82,
    0x7C, 0xE9, 0x8C, 0xFE, 0xDC, 0x0F, 0x2D, 0x3C, 0x2E, 0xF6, 0x15, 0x2F, 0xAF, 0xE1, 0xEB, 0x3F,
    0x99, 0x43, 0x13, 0x0B, 0xE0, 0xA5, 0x12, 0x77, 0x5D, 0xB3, 0x38, 0xD9, 0xEF, 0x5A, 0x01, 0x70,
))


def _new_byte(state_word: int, lookup: tuple[int, ...]) -> int:
    byte0 = state_word & 0xFF
    byte1 = (state_word >> 8) & 0xFF
    output = 0
    for index in range(8):
        distance = ((byte0 >> 7) & 1) | ((byte0 << 1) & 2) | ((byte1 << 1) & 12)
        if lookup[index] & (1 << distance):
            output |= 1 << index
        byte0 = ((byte0 >> 1) | (byte0 << 7)) & 0xFF
        byte1 = ((byte1 >> 1) | (byte1 << 7)) & 0xFF
    return output


def _reorder(state_byte: int) -> int:
    return (
        ((state_byte << 6) & 0x40)
        | ((state_byte << 1) & 0x20)
        | ((state_byte << 2) & 0x08)
        | ((state_byte >> 3) & 0x14)
        | ((state_byte >> 2) & 0x01)
        | ((state_byte >> 5) & 0x02)
        | ((state_byte << 4) & 0x80)
    )


def tea1_stream(frame_number: int, register: int, count: int) -> bytes:
    frame = frame_number & 0xFFFF_FFFF
    xored = frame ^ 0x96724FA1
    rotated = ((xored << 8) | (xored >> 24)) & 0xFFFF_FFFF
    iv_high = ((frame >> 8) | (rotated << 24)) & 0xFFFF_FFFF
    iv_low = ((rotated >> 8) | (frame << 24)) & 0xFFFF_FFFF
    key_register = register & 0xFFFF_FFFF
    skip_rounds = 54
    output = bytearray()
    for _ in range(count):
        for _ in range(skip_rounds):
            sbox_output = SBOX[((key_register >> 24) ^ key_register) & 0xFF]
            key_register = ((key_register << 8) | sbox_output) & 0xFFFF_FFFF
            derived12 = _new_byte((iv_low >> 8) & 0xFFFF, LUT_A)
            derived56 = _new_byte((iv_high >> 8) & 0xFFFF, LUT_B)
            new_byte = (derived56 ^ (iv_high >> 24) ^ _reorder(iv_high & 0xFF) ^ sbox_output) & 0xFF
            iv_high = (((iv_high << 8) | (iv_low >> 24)) ^ derived12) & 0xFFFF_FFFF
            iv_low = ((iv_low << 8) | new_byte) & 0xFFFF_FFFF
        output.append(iv_high >> 24)
        skip_rounds = 19
    return bytes(output)


@dataclass
class Outcome:
    """The result of one finished game, with the page's title and detail."""

    won: bool
    title: str
    detail: str
    record: dict = field(default_factory=dict)


def _type_name(value) -> str:
    """The JavaScript type name that the page's message uses for this value."""
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    return "object"


def _whole_number(value) -> bool:
    """True for a number with no fraction, as JavaScript's Number.isInteger.

    The page receives your numbers as JSON, where 5 and 5.0 are the same number,
    so 5.0 counts as a whole number here too. True and False are not numbers.
    """
    if isinstance(value, bool):
        return False
    if isinstance(value, int):
        return True
    return isinstance(value, float) and value.is_integer()


def read_answer(value) -> bytes:
    """Check the returned value as the page does: four bytes, or a list of four numbers 0 to 255."""
    where = "recover(oracle)"
    if not isinstance(value, (bytes, list)):
        raise TypeError(
            f"{where} must be a byte array (Uint8Array or array of numbers 0\u2013255), "
            f"but it is {_type_name(value)}."
        )
    items = list(value)
    for index, item in enumerate(items):
        if not _whole_number(item) or not 0 <= item <= 255:
            raise ValueError(f"{where}: byte {index} is not a whole number from 0 to 255.")
    if len(items) != REGISTER_BYTES:
        raise ValueError(
            f"Wrong length: {where} must be exactly {REGISTER_BYTES} bytes, but you sent {len(items)}."
        )
    return bytes(int(item) for item in items)


class RegisterRecoveryOracle:
    """One game. The public methods are info, keystream and finish; finish is the referee's."""

    def __init__(self, frame_number: int | None = None, register: int | None = None) -> None:
        self._frame = secrets.randbits(32) if frame_number is None else frame_number
        self._register = secrets.randbits(32) if register is None else register
        if type(self._frame) is not int or not 0 <= self._frame <= 0xFFFF_FFFF:
            raise ValueError("frame_number must be an unsigned 32-bit integer")
        if type(self._register) is not int or not 0 <= self._register <= 0xFFFF_FFFF:
            raise ValueError("register must be an unsigned 32-bit integer")
        self._window_start = self._register & ~(WINDOW_SIZE - 1)
        full = tea1_stream(self._frame, self._register, KNOWN_BYTES + WITHHELD_BYTES)
        self._target = full[:KNOWN_BYTES]
        self._withheld = full[KNOWN_BYTES:]
        # Exactly one register in the window must give the known stream. The first
        # byte of a stream does not depend on how long the stream is, so most
        # candidates are ruled out after one byte, which is quicker in Python.
        survivors = sum(
            tea1_stream(self._frame, candidate, KNOWN_BYTES) == self._target
            for candidate in range(self._window_start, self._window_start + WINDOW_SIZE)
            if tea1_stream(self._frame, candidate, 1) == self._target[:1]
        )
        if survivors != 1:
            raise ValueError("trial does not have one unique known-stream survivor")
        self._public_calls = 0
        self._queries = 0
        self._matched_query = False
        self._ended = False

    def _check_open(self) -> None:
        if self._ended:
            raise RuntimeError("This game has ended. Start a fresh game.")

    def _end_on_error(self, call):
        try:
            return call()
        except Exception:
            self._ended = True
            raise

    def info(self, _argument=None) -> dict:
        """The public facts of this game. Any argument is ignored, as on the page."""
        self._check_open()

        def run():
            self._public_calls += 1
            if self._public_calls > PUBLIC_LIMIT:
                raise RuntimeError(
                    f"This game allows at most {PUBLIC_LIMIT} calls to its public helper oracles."
                )
            return {
                "frame_number": self._frame,
                "window_start": self._window_start,
                "window_size": WINDOW_SIZE,
                "known_bytes": KNOWN_BYTES,
                "target_stream": self._target,
                "return_bytes": REGISTER_BYTES,
                "query_budget": QUERY_BUDGET,
            }

        return self._end_on_error(run)

    def keystream(self, query) -> bytes:
        """TEA1 keystream bytes for this game's frame and one register inside the window."""
        self._check_open()
        return self._end_on_error(lambda: self._keystream(query))

    def _keystream(self, query) -> bytes:
        # As on the page, the call is counted before its argument is checked.
        self._queries += 1
        if self._queries > QUERY_BUDGET:
            raise RuntimeError(
                f"Over budget: this game allows {QUERY_BUDGET} oracle calls, and your program made "
                f"call number {self._queries} (oracle.keystream). The game ends as an error, never a win."
            )
        if not isinstance(query, dict):
            raise TypeError("oracle.keystream expects { register: int, count: int }.")
        if sorted(query) != ["count", "register"]:
            raise TypeError("oracle.keystream expects exactly { register: int, count: int }.")
        register = query["register"]
        count = query["count"]
        if not _whole_number(register):
            raise TypeError("oracle.keystream: register must be an integer.")
        if not self._window_start <= register < self._window_start + WINDOW_SIZE:
            raise ValueError("oracle.keystream: register is outside this trial\u2019s declared window.")
        if not _whole_number(count):
            raise TypeError("oracle.keystream: count must be an integer.")
        if not 1 <= count <= KNOWN_BYTES:
            raise ValueError(f"oracle.keystream: count must be from 1 through {KNOWN_BYTES}.")
        register = int(register)
        count = int(count)
        output = tea1_stream(self._frame, register, count)
        if register == self._register and count == KNOWN_BYTES and output == self._target:
            self._matched_query = True
        return output

    def _conditions(self, answer: bytes) -> tuple[bool, bool, bool]:
        """(exact register, full known stream queried, withheld bytes reproduced)."""
        answer_register = int.from_bytes(answer, "big")
        exact = answer_register == self._register
        stream = tea1_stream(self._frame, answer_register, KNOWN_BYTES + WITHHELD_BYTES)
        withheld = stream[KNOWN_BYTES:] == self._withheld
        return exact, self._matched_query, withheld

    def finish(self, answer) -> Outcome:
        """Judge the returned value once. A malformed value is an error, never a loss."""
        self._check_open()
        self._ended = True
        exact, queried, withheld = self._conditions(read_answer(answer))
        won = exact and queried and withheld
        if won:
            detail = (
                "The returned four bytes are this trial\u2019s exact TEA1 register, the program queried "
                "its complete known stream, and the candidate reproduced the withheld bytes."
            )
        elif not exact:
            detail = "The returned four bytes do not equal this trial\u2019s hidden TEA1 working register."
        elif not queried:
            detail = "The register is exact, but the transcript does not contain its complete eight-byte known stream."
        else:
            detail = "The returned register did not reproduce the independently withheld stream bytes."
        return Outcome(
            won=won,
            title="Working register recovered" if won else "Working register rejected",
            detail=detail,
            record={
                "exact_register": exact,
                "queried_known_stream": queried,
                "withheld_stream_match": withheld,
                "window_size": WINDOW_SIZE,
                "known_bytes": KNOWN_BYTES,
                "withheld_bytes": WITHHELD_BYTES,
                "query_budget": QUERY_BUDGET,
            },
        )


def create_game(exercise: str = EXERCISES[0]) -> RegisterRecoveryOracle:
    """A fresh game with a fresh random frame and register."""
    if exercise not in EXERCISES:
        raise ValueError(f"unknown exercise {exercise!r}; this kit has: {', '.join(EXERCISES)}")
    return RegisterRecoveryOracle()
