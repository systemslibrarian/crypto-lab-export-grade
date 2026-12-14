import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "solutions"))

from oracle import KNOWN_BYTES, QUERY_BUDGET, RegisterRecoveryOracle, tea1_stream
from window_search import recover


class RegisterRecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = json.loads((ROOT / "fixtures" / "oracle-fixtures.json").read_text())

    def oracle(self):
        return RegisterRecoveryOracle(
            self.fixture["frame_number"], self.fixture["register"]
        )

    def test_upstream_known_answer_fixture_is_reproduced(self):
        stream = tea1_stream(
            self.fixture["frame_number"], self.fixture["register"], 10
        )
        self.assertEqual(stream[:8].hex(), self.fixture["target_stream_hex"])
        self.assertEqual(stream[8:].hex(), self.fixture["withheld_stream_hex"])

    def test_reference_search_recovers_and_queries_the_fixture(self):
        oracle = self.oracle()
        answer = recover(oracle)
        self.assertEqual(answer, self.fixture["register"].to_bytes(4, "big"))
        self.assertEqual(oracle.judge(answer), (True, True, True))

    def test_blind_exact_answer_fails_without_a_matching_query(self):
        answer = self.fixture["register"].to_bytes(4, "big")
        self.assertEqual(self.oracle().judge(answer), (True, False, True))
        self.assertEqual(self.oracle().judge(bytes(4)), (False, False, False))

    def test_query_schema_range_and_budget_fail_closed(self):
        oracle = self.oracle()
        public = oracle.info()
        with self.assertRaisesRegex(TypeError, "exactly"):
            oracle.keystream({"register": public["window_start"]})
        with self.assertRaisesRegex(ValueError, "outside"):
            oracle.keystream({"register": public["window_start"] - 1, "count": 1})
        with self.assertRaisesRegex(ValueError, "1 through"):
            oracle.keystream({"register": public["window_start"], "count": KNOWN_BYTES + 1})
        for candidate in range(public["window_start"], public["window_start"] + QUERY_BUDGET):
            oracle.keystream({"register": candidate, "count": 1})
        with self.assertRaisesRegex(RuntimeError, "Over budget"):
            oracle.keystream({"register": public["window_start"], "count": 1})

    def test_return_shape_and_public_call_limit_fail_closed(self):
        oracle = self.oracle()
        with self.assertRaisesRegex(TypeError, "exactly four bytes"):
            oracle.judge(bytes(3))
        oracle.info()
        oracle.info()
        with self.assertRaisesRegex(RuntimeError, "public-call limit"):
            oracle.info()


if __name__ == "__main__":
    unittest.main()
