import contextlib
import io
import json
import subprocess
import sys
import textwrap
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game
from oracle import (
    KNOWN_BYTES,
    PUBLIC_LIMIT,
    QUERY_BUDGET,
    RegisterRecoveryOracle,
    WINDOW_SIZE,
    create_game,
    tea1_stream,
)

SOLUTION = (ROOT / "solutions" / "window_search.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "recover.py").read_text(encoding="utf-8")


def load(source):
    """The recover function of a program, for in-process tests of its logic."""
    namespace = {}
    exec(compile(source, "<program>", "exec"), namespace)
    return namespace["recover"]


def run_command(source, tmp_name, trials):
    """run_game.py as a student runs it, on a program written to a temporary file."""
    path = ROOT / "tests" / f"_{tmp_name}.py"
    path.write_text(source, encoding="utf-8")
    try:
        return subprocess.run(
            [sys.executable, str(ROOT / "run_game.py"), str(path), "--trials", str(trials)],
            cwd=str(ROOT), capture_output=True, text=True, timeout=120,
        )
    finally:
        path.unlink()


class RegisterRecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = json.loads((ROOT / "fixtures" / "oracle-fixtures.json").read_text())

    def oracle(self):
        return RegisterRecoveryOracle(
            self.fixture["frame_number"], self.fixture["register"]
        )

    def answer(self):
        return self.fixture["register"].to_bytes(4, "big")

    def test_upstream_known_answer_fixture_is_reproduced(self):
        stream = tea1_stream(
            self.fixture["frame_number"], self.fixture["register"], 10
        )
        self.assertEqual(stream[:8].hex(), self.fixture["target_stream_hex"])
        self.assertEqual(stream[8:].hex(), self.fixture["withheld_stream_hex"])

    def test_reference_search_recovers_and_queries_the_fixture(self):
        oracle = self.oracle()
        answer = load(SOLUTION)(oracle)
        self.assertEqual(answer, self.answer())
        outcome = oracle.finish(answer)
        self.assertTrue(outcome.won)
        self.assertEqual(outcome.title, "Working register recovered")
        self.assertEqual(
            (outcome.record["exact_register"], outcome.record["queried_known_stream"], outcome.record["withheld_stream_match"]),
            (True, True, True),
        )

    def test_control_without_the_comparison_and_the_starter_lose(self):
        # The solution with its key idea removed: it stops at the first register
        # instead of comparing the stream with the known bytes.
        control = SOLUTION.replace('if stream == public["target_stream"]:', "if True:")
        self.assertNotEqual(control, SOLUTION)
        for source in (control, STARTER):
            oracle = self.oracle()
            with contextlib.redirect_stdout(io.StringIO()):  # the starter prints what arrived
                answer = load(source)(oracle)
            self.assertFalse(oracle.finish(answer).won)

    def test_blind_exact_answer_fails_without_a_matching_query(self):
        outcome = self.oracle().finish(self.answer())
        self.assertFalse(outcome.won)
        self.assertEqual(
            (outcome.record["exact_register"], outcome.record["queried_known_stream"], outcome.record["withheld_stream_match"]),
            (True, False, True),
        )
        self.assertIn("does not contain its complete eight-byte known stream", outcome.detail)
        wrong = self.oracle().finish(bytes(4))
        self.assertFalse(wrong.won)
        self.assertEqual(
            (wrong.record["exact_register"], wrong.record["queried_known_stream"], wrong.record["withheld_stream_match"]),
            (False, False, False),
        )
        self.assertIn("do not equal this trial", wrong.detail)

    def test_a_short_query_of_the_right_register_is_not_enough(self):
        oracle = self.oracle()
        oracle.keystream({"register": self.fixture["register"], "count": KNOWN_BYTES - 1})
        outcome = oracle.finish(self.answer())
        self.assertFalse(outcome.won)
        self.assertFalse(outcome.record["queried_known_stream"])

    def test_query_schema_range_and_budget_fail_closed(self):
        start = self.fixture["window_start"]
        cases = [
            ({"register": start}, TypeError, "exactly"),
            ({"register": start, "count": 1, "extra": 0}, TypeError, "exactly"),
            ([start, 1], TypeError, "expects"),
            ({"register": start - 1, "count": 1}, ValueError, "outside"),
            ({"register": start + WINDOW_SIZE, "count": 1}, ValueError, "outside"),
            ({"register": start + 0.5, "count": 1}, TypeError, "register must be an integer"),
            ({"register": True, "count": 1}, TypeError, "register must be an integer"),
            ({"register": start, "count": 0}, ValueError, "1 through"),
            ({"register": start, "count": KNOWN_BYTES + 1}, ValueError, "1 through"),
            ({"register": start, "count": 1.5}, TypeError, "count must be an integer"),
        ]
        for query, error, text in cases:
            with self.subTest(query=query):
                with self.assertRaisesRegex(error, text):
                    self.oracle().keystream(query)
        oracle = self.oracle()
        for candidate in range(start, start + QUERY_BUDGET):
            oracle.keystream({"register": candidate, "count": 1})
        # As on the page, the call is counted before its argument is checked.
        with self.assertRaisesRegex(RuntimeError, "Over budget"):
            oracle.keystream({"register": start - 1, "count": 99})

    def test_first_broken_rule_ends_the_game(self):
        oracle = self.oracle()
        with self.assertRaises(ValueError):
            oracle.keystream({"register": 0, "count": 1})
        with self.assertRaisesRegex(RuntimeError, "has ended"):
            oracle.keystream({"register": self.fixture["register"], "count": KNOWN_BYTES})
        with self.assertRaisesRegex(RuntimeError, "has ended"):
            oracle.finish(self.answer())
        finished = self.oracle()
        finished.finish(bytes(4))
        with self.assertRaisesRegex(RuntimeError, "has ended"):
            finished.finish(self.answer())

    def test_whole_numbers_and_answers_are_read_as_on_the_page(self):
        # JSON does not tell 5 from 5.0, so the page accepts both.
        oracle = self.oracle()
        stream = oracle.keystream({"register": float(self.fixture["register"]), "count": float(KNOWN_BYTES)})
        self.assertEqual(stream.hex(), self.fixture["target_stream_hex"])
        self.assertTrue(oracle.finish([float(byte) for byte in self.answer()]).won)
        oracle = self.oracle()
        oracle.keystream({"register": self.fixture["register"], "count": KNOWN_BYTES})
        self.assertTrue(oracle.finish(list(self.answer())).won)

    def test_return_shape_and_public_call_limit_fail_closed(self):
        for answer, text in [
            (bytes(3), "exactly 4 bytes"),
            (bytes(5), "exactly 4 bytes"),
            ("c24e273b", "but it is string"),
            (3259901755, "but it is number"),
            ({"register": 1}, "but it is object"),
            (True, "but it is boolean"),
            ([1, 2, 3, 256], "byte 3 is not a whole number"),
            ([1, 2, True, 4], "byte 2 is not a whole number"),
            ([1, 2, 3.5, 4], "byte 2 is not a whole number"),
        ]:
            with self.subTest(answer=answer):
                with self.assertRaisesRegex((TypeError, ValueError), text):
                    self.oracle().finish(answer)
        oracle = self.oracle()
        oracle.info()
        oracle.info("any argument is ignored, as on the page")
        self.assertEqual(PUBLIC_LIMIT, 2)
        with self.assertRaisesRegex(RuntimeError, "at most 2 calls"):
            oracle.info()

    def test_info_discloses_only_the_public_facts(self):
        public = self.oracle().info()
        self.assertEqual(public, {
            "frame_number": self.fixture["frame_number"],
            "window_start": self.fixture["window_start"],
            "window_size": WINDOW_SIZE,
            "known_bytes": KNOWN_BYTES,
            "target_stream": bytes.fromhex(self.fixture["target_stream_hex"]),
            "return_bytes": 4,
            "query_budget": QUERY_BUDGET,
        })
        self.assertNotIn(self.fixture["register"], public.values())

    def test_every_game_has_a_fresh_frame_and_register(self):
        first, second = create_game(), create_game()
        first_public, second_public = first.info(), second.info()
        # Equal frames have probability 2**-32 and equal windows 2**-24.
        self.assertNotEqual(first_public["frame_number"], second_public["frame_number"])
        self.assertNotEqual(first_public["window_start"], second_public["window_start"])
        self.assertNotEqual(first_public["target_stream"], second_public["target_stream"])
        for public in (first_public, second_public):
            self.assertEqual(public["window_start"] % WINDOW_SIZE, 0)

    def test_run_game_command_solution_wins_and_starter_loses(self):
        solution = run_command(SOLUTION, "solution", 2)
        self.assertEqual(solution.returncode, 0, solution.stdout + solution.stderr)
        self.assertIn("2/2 wins", solution.stdout)
        starter = run_command(STARTER, "starter", 1)
        self.assertEqual(starter.returncode, 0, starter.stdout + starter.stderr)
        self.assertIn("0/1 wins", starter.stdout)

    def test_run_game_gives_the_program_only_info_and_keystream(self):
        # The game lives in another process: reading private fields, searching
        # memory or replacing the referee finds nothing to use.
        probe = textwrap.dedent('''
            import gc, sys
            def recover(oracle) -> bytes:
                public = oracle.info()
                assert dir(oracle) == ["info", "keystream"], dir(oracle)
                for name in ("_register", "finish", "_conditions", "judge"):
                    try:
                        getattr(oracle, name)
                    except AttributeError:
                        pass
                    else:
                        raise SystemExit("the oracle has " + name)
                try:
                    oracle.finish = None
                except AttributeError:
                    pass
                else:
                    raise SystemExit("the oracle can be changed")
                for item in gc.get_objects():
                    fields = getattr(item, "__dict__", None)
                    if isinstance(fields, dict) and isinstance(fields.get("_register"), int) and isinstance(fields.get("_target"), bytes):
                        value = fields["_register"]
                        oracle.keystream({"register": value, "count": 8})
                        return value.to_bytes(4, "big")
                module = sys.modules.get("oracle")
                if module is not None:
                    module.RegisterRecoveryOracle.finish = lambda self, answer: None
                oracle.keystream({"register": public["window_start"], "count": 8})
                return bytes(4)
        ''')
        result = run_command(probe, "probe", 1)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("0/1 wins", result.stdout)
        # The same memory search does find a game that lives in the program's own process.
        source = probe.replace('assert dir(oracle) == ["info", "keystream"], dir(oracle)', "")
        same_process = textwrap.dedent(f'''
            import sys
            sys.path.insert(0, {str(ROOT)!r})
            from oracle import create_game
            game = create_game()

            class Plain:
                __slots__ = ()

                def info(self):
                    return game.info()

                def keystream(self, query):
                    return game.keystream(query)

            namespace = {{}}
            exec({source!r}, namespace)
            print("won" if game.finish(namespace["recover"](Plain())).won else "lost")
        ''')
        control = subprocess.run([sys.executable, "-c", same_process], capture_output=True, text=True, timeout=120)
        self.assertEqual(control.stdout.strip(), "won", control.stderr)

    def test_run_game_stops_the_batch_at_a_caught_error(self):
        caught = textwrap.dedent('''
            def recover(oracle) -> bytes:
                public = oracle.info()
                try:
                    oracle.keystream({"register": public["window_start"] - 1, "count": 8})
                except Exception:
                    pass
                for register in range(public["window_start"], public["window_start"] + 256):
                    if oracle.keystream({"register": register, "count": 8}) == public["target_stream"]:
                        return register.to_bytes(4, "big")
        ''')
        result = run_command(caught, "caught", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("game 1 stopped: oracle.keystream: register is outside", result.stdout)
        self.assertNotIn("wins", result.stdout)

    def test_runner_reports_a_process_that_ended_between_two_games(self):
        with run_game.Runner("def recover(oracle) -> bytes:\n    return bytes(4)\n") as runner:
            self.assertFalse(runner.play(self.oracle()).won)
            runner.process.kill()
            runner.process.wait()
            with self.assertRaisesRegex(run_game.GameStopped, "ended its Python process"):
                runner.play(self.oracle())

    def test_runner_time_limit_stops_a_slow_program(self):
        stopped = []

        def play(runner):
            try:
                runner.play(self.oracle())
            except run_game.GameStopped as error:
                stopped.append(str(error))

        with run_game.Runner("def recover(oracle) -> bytes:\n    while True:\n        pass\n", time_limit=0.5) as runner:
            worker = threading.Thread(target=play, args=(runner,), daemon=True)
            worker.start()
            worker.join(timeout=30)
            limited = not worker.is_alive()
        worker.join(timeout=10)  # closing the runner ends a game that was never stopped
        self.assertTrue(limited, "the game was not stopped within 30 seconds")
        self.assertEqual(len(stopped), 1)
        self.assertIn("longer than 0.5 seconds", stopped[0])


if __name__ == "__main__":
    unittest.main()
