# Export Grade

## What It Is

Export Grade is a browser lab for the TEA1 air-interface stream cipher used by TETRA. It runs a TypeScript port of Midnight Blue's reverse-engineered TEA1, verifies it against the upstream known-answer tests, exposes the function that reduces a ten-byte key to one 32-bit register, and searches a labeled browser-sized part of that effective space. It then takes the rate that search measured on the learner's own machine and extrapolates it across larger keyspaces, and sets that cost beside the published cryptanalysis of full-round AES. Its Challenge lets students write `recover(oracle) -> bytes` in Python and measure exact register recovery against fresh bounded trials.

The cryptography and search are real. For tractability, the page selects the $2^{16}$ window containing its local fixture's register; it does not search all $2^{32}$ candidates. The page uses local fixtures rather than intercepted traffic. This is not production cryptography or an operational TETRA tool.

## Exhibits

1. **The Cipher** - enter an 80-bit key and frame number, run real TEA1, and compare the default result with the upstream KAT.
2. **The Reduction** - execute all ten rounds of `tea1_init_key_register`, inspect every S-box input and output, and watch 80 rendered input bits become a computed 32-bit register.
3. **The Break** - derive known keystream bytes from plaintext and ciphertext, search a $2^{16}$ window in a Web Worker, and recheck the first matching candidate with the same TEA1 core. A separate comparison against the known fixture distinguishes a correct fixture register from a short-sample collision; it does not recover the original 80-bit key.
4. **The Wall** - read the candidates-per-second your own Exhibit 3 run measured, with the division visible, and extrapolate that one rate to $2^{32}$, $2^{40}$, $2^{56}$, $2^{80}$, $2^{128}$, and $2^{256}$ on a log2 scale. A scale-up control carries three editable multipliers, each labeled as your assumption rather than a fact, and the chart marks the keyspace your own machine clears in one second and in one year. Nothing renders until you have run Exhibit 3.
5. **Paper vs Practice** - thirteen published key-recovery attacks on *full-round* AES, each figure read from the cited paper's own summary table, plotted as log2 time against the $2^{128}$, $2^{192}$, and $2^{256}$ brute-force lines with data and memory beside it. The biclique results sit a couple of bits under the line; the related-key results sit far below it and require access under specially related keys, beyond ordinary single-key access. The six 2014 rows use the paper's without-SIM columns; its higher-memory sieve-in-the-middle variants are disclosed separately.
6. **Challenge** - write Python that searches a fresh 256-candidate TEA1 register window, return the unique four-byte register in big-endian order, and measure recovery success. A win requires the exact register and a `keystream` call that asked for all eight known bytes of that register. The game also checks the next two keystream bytes, which the program never sees; with the exact register they always match.

Exhibit 3 also holds **The Record**, which compares TCCA's Wassenaar export-compliance explanation with Midnight Blue's intentional-weakness characterization and follows the 2023 and 2025 disclosure record.

## When to Use It

Use this lab to teach effective key strength, inspectable key schedules, known-answer testing, how export policy can become cryptographic structure, or the difference between an attack that is faster than brute force and an attack anyone can finish.

Do **not** use it to assess a deployed network, intercept radio traffic, infer that AES shares TEA1's weakness, treat the browser's $2^{16}$ run as a completed $2^{32}$ search, or quote Exhibit 4's extrapolations as predictions of what real hardware costs.

## Live Demo

[Open Export Grade](https://systemslibrarian.github.io/crypto-lab-export-grade/).

Generate a TEA1 keystream, step through the complete key load, recover the resulting working register, or run your own Python search without sending data to a backend.

## What Can Go Wrong

- An 80-bit input label does not provide 80-bit resistance when initialization compresses the key to 32 bits.
- The 80-to-32 reduction does not by itself reveal traffic. Passive candidate validation requires the public frame and enough known plaintext and ciphertext to derive keystream; the lab declares those conditions instead of treating them as automatic.
- A short known-keystream sample can create false positives even at four bytes. Rechecking those same bytes is not evidence of uniqueness. The page reports a matching candidate separately from the fixture-register comparison; see the reproducible collision below.
- An all-zero known-plaintext fixture can obscure what is plaintext, ciphertext, and keystream, so the UI rejects it.
- A browser cannot honestly claim to sweep all $2^{32}$ candidates interactively; the page labels its $2^{16}$ window and reports the exact number tested.
- A stale recovery is not evidence for changed inputs; changing the key, frame, or known plaintext retires completed and pending verdicts. Cancellation invalidates the request before notifying the worker, so an already queued answer cannot restore it. Key/frame/output-length edits also retire old cipher bytes; invalid keys clear the key-load trace.
- A rate measured once, in one browser, on one machine is not a cost model; Exhibit 4 labels every projected figure an extrapolation and refuses to render any of them until the learner's own run has produced a rate.
- A scale-up multiplier is an assumption, not a measurement, so Exhibit 4 makes all three editable, prints the one in force, and labels a multiplier past $10^{21}$ absurd instead of quietly computing it.
- A timer too coarse for a fast run gives a lower bound on the rate and upper bounds on duration. A measured rate below one candidate per second uses a declared calculation floor of one, giving lower bounds on duration. The formula prints the denominator actually used and the unfloored rate. Finite extreme multipliers do not turn positive durations into zero through intermediate overflow.
- "Broken" in a paper and "broken" on a radio are different events: the largest relative single-key advantage among the plotted without-SIM rows is 2.49 bits faster than brute force. This is not the global best: the same 2014 paper gives full-codebook SIM times of 2^125.31, 2^189.31 and 2^253.82 with 2^64 memory units, making its AES-128 advantage 2.69 bits under that stated model. The page names the AES variant and makes its assumed TEA1-to-AES cost conversion explicit; it does not benchmark AES.
- An attack model is part of the result, so every row names it; the related-key figures far below the brute-force line assume keys related by attacker-chosen differences, whose availability depends on the protocol's key derivation and interfaces.
- Reduced-round cryptanalysis is a different measurement from full-round key recovery, so this lab plots only the latter and defers the round-count view to Iron Serpent.

## Real-World Usage

TETRA was standardized by ETSI in 1995 and is used in more than 100 countries for police, military, emergency-service, transport, industrial, and critical-infrastructure communications. TEA1 is one TETRA air-interface cipher. TCCA states that its effective key was reduced to 32 bits for Wassenaar export compliance; Midnight Blue calls the intentional reduction a backdoor.

The 2023 TETRA:BURST work by Carlo Meijer, Wouter Bokslag, and Jos Wetzels maps the TEA1 reduction to CVE-2022-24402 and the unauthenticated network-time keystream-reuse issue to CVE-2022-24401. Their 2025 2TETRA:2BURST work reports an E2EE algorithm-ID-135 variant with AES-128 traffic-key entropy reduced to 56 bits, associated by the researchers with CVE-2025-52941. The page attributes these 2025 identifiers and descriptions to Midnight Blue's disclosure rather than asserting a current central-record status.

## How to Run Locally

```bash
npm install
npm run dev
```

Vite serves the project under `/crypto-lab-export-grade/`. No backend or persistent storage is used.

## Python Kit

The Challenge panel downloads `export-grade-python-kit.zip`. It contains `oracle.py`, `run_game.py`, the starter, the worked solution, the byte helpers, shared fixture JSON, tests, and a README. It has no third-party Python dependencies. As on the page, `run_game.py` runs the student's program in a separate Python process that sees only `info` and `keystream`, ends the game and the batch at the first broken rule, and stops a game after 4 seconds of the program's own time. The game in `oracle.py` checks calls and answers in the same order and with the same limits as the page.

## Build & Verify

```bash
npm test
npm run test:coverage
npm run build
npm run test:python
npm run test:a11y
npm run test:challenge-mutations
```

The suite contains **114 tests**: 50 Vitest unit tests, 16 standard-library Python-kit tests, and 48 Playwright browser tests (46 claims/Challenge/reading checks and two complete accessibility gates). The unit suite pins both TEA1 vectors from Midnight Blue's `tests.c`, the register-recovery contract, the shared reading data, the rate and extrapolation arithmetic, and the sourced attack table. The browser suite adds real Pyodide recovery and negative controls, lifecycle guards, timeout termination and recovery, runtime-load failure, share-size failure, legacy deep links, the visible Further reading section, and its old address. It also preserves the existing worker-ordering, KAT, reduction, collision, timing-bound, extrapolation, and attack-table checks. The accessibility gate scans reachable desktop and 380px states, including a Challenge result and error, with axe WCAG A/AA rules plus arithmetic text contrast, non-text contrast, reflow, focus, motion, and keyboard-scroller checks.

Measured unit coverage: **97.41% statements**, **94.02% branches**, **100% functions**, and **98.56% lines**.

Every row in `src/data/attacks.ts` was read from the primary paper's own summary table, and the file records which table. The claims suite fails if a row loses its citation or if a plotted bar stops matching its row.

## Primary Sources

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **The Cipher, The Reduction, The Break, Challenge.** Carlo Meijer, Wouter Bokslag and Jos Wetzels, “All cops are broadcasting: TETRA under scrutiny,” 32nd USENIX Security Symposium, 2023, pp. 7463–7479. [Official source (no DOI)](https://www.usenix.org/conference/usenixsecurity23/presentation/meijer). The Cipher: The TEA1 reverse engineering and cipher description ground the real generator used by this exhibit. The Reduction: The TEA1 analysis identifies the eighty-bit input’s reduction to a thirty-two-bit internal key register. The Break: The practical attack discussion explains how known keystream validates candidates after the effective key reduction. Challenge: The paper describes how TEA1 turns the 80-bit key into a 32-bit register. This Challenge recovers that register from known keystream; it does not recover the 80-bit key.
- **The Wall.** Cihangir Tezcan and Gregor Leander, “GPU Assisted Brute Force Cryptanalysis of GPRS, GSM, RFID, and TETRA,” IACR Transactions on Symmetric Cryptology, vol. 2025, no. 1, 2025, pp. 309–327. [doi:10.46586/tosc.v2025.i1.309-327](https://doi.org/10.46586/tosc.v2025.i1.309-327). The Wall: Measures optimized GPU brute-force rates for several short-key ciphers, including TETRA’s TEA3 rather than TEA1, and converts them into the number of GPUs needed to break each system in a year, a measured counterpart to the speed-up The Wall asks you to assume.
- **Paper vs Practice.** National Institute of Standards and Technology (US), “Advanced Encryption Standard (AES),” Federal Information Processing Standards Publication 197-upd1, 2023. [doi:10.6028/NIST.FIPS.197-upd1](https://doi.org/10.6028/NIST.FIPS.197-upd1). Paper vs Practice: The standard defines the three AES key sizes and full round counts used as this comparison’s brute-force baselines.
- **Paper vs Practice.** Andrey Bogdanov, Dmitry Khovratovich and Christian Rechberger, “Biclique Cryptanalysis of the Full AES,” IACR Cryptology ePrint Archive, Report 2011/449, 2011. Published in Advances in Cryptology – ASIACRYPT 2011, Lecture Notes in Computer Science 7073, doi:10.1007/978-3-642-25385-0_19. [Official source (no DOI)](https://eprint.iacr.org/2011/449). Paper vs Practice: The summary tables give the full-round single-key biclique complexities plotted in the comparison.
- **Paper vs Practice.** Andrey Bogdanov, Donghoon Chang, Mohona Ghosh and Somitra Kumar Sanadhya, “Bicliques with Minimal Data and Time Complexity for AES,” IACR Cryptology ePrint Archive, Report 2014/932, 2014. Published in Information Security and Cryptology – ICISC 2014, pp. 160–174, doi:10.1007/978-3-319-15943-0_10. [Official source (no DOI)](https://eprint.iacr.org/2014/932). Paper vs Practice: The tables separate without-SIM rows from higher-memory sieve-in-the-middle variants and support the displayed qualifications.
- **Paper vs Practice.** Alex Biryukov and Dmitry Khovratovich, “Related-Key Cryptanalysis of the Full AES-192 and AES-256,” Advances in Cryptology — ASIACRYPT 2009, Lecture Notes in Computer Science, 2009, pp. 1–18. [doi:10.1007/978-3-642-10366-7_1](https://doi.org/10.1007/978-3-642-10366-7_1). Paper vs Practice: The attack model requires related keys and supplies the full-round AES-192 and AES-256 complexities shown here.
- **Paper vs Practice.** Alex Biryukov, Dmitry Khovratovich and Ivica Nikolić, “Distinguisher and Related-Key Attack on the Full AES-256,” Advances in Cryptology — CRYPTO 2009, Lecture Notes in Computer Science, 2009, pp. 231–249. [doi:10.1007/978-3-642-03356-8_14](https://doi.org/10.1007/978-3-642-03356-8_14). Paper vs Practice: Builds a chosen-key distinguisher for AES-256 and the first publicly known attack on the full 14-round AES-256, a related-key attack that works only for a weak class of keys and is the source of the weak-key row in Paper vs Practice.
- **Paper vs Practice.** Jian Guo, Ling Song and Haoyang Wang, “Key Structures: Improved Related-Key Boomerang Attack Against the Full AES-256,” Information Security and Privacy — ACISP 2022, Lecture Notes in Computer Science, 2022, pp. 3–23. [doi:10.1007/978-3-031-22301-3_1](https://doi.org/10.1007/978-3-031-22301-3_1). Paper vs Practice: Improves the related-key boomerang attack on the full AES-256 with key structures, trading many more related keys for lower time, and is the source of the key-structure row in Paper vs Practice.

<!-- END GENERATED FURTHER READING -->

The list lives in `src/reading.json` and is written here and into the page by `npm run reading:write`; `npm run build` first runs `npm run reading:check`. `docs/doi-verification.json` holds one bibliographic record per DOI.

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Corrupted Oracle](https://systemslibrarian.github.io/crypto-lab-corrupted-oracle/)
- [Iron Serpent](https://systemslibrarian.github.io/crypto-lab-iron-serpent/)
- [Grover](https://systemslibrarian.github.io/crypto-lab-grover/)
- [AES Modes](https://systemslibrarian.github.io/crypto-lab-aes-modes/)
- [Blind Oracle](https://systemslibrarian.github.io/crypto-lab-blind-oracle/)

<!-- END GENERATED RELATED DEMOS -->

### How the related labs connect to this one

- [Corrupted Oracle](https://systemslibrarian.github.io/crypto-lab-corrupted-oracle/) - Dual_EC_DRBG and a different form of deliberate cryptographic weakness.
- [Iron Serpent](https://systemslibrarian.github.io/crypto-lab-iron-serpent/) - the round-count security-margin view of Serpent and AES. Exhibit 5 links out to it rather than restating it.
- [Grover](https://systemslibrarian.github.io/crypto-lab-grover/) - quantum search, which changes the exponent Exhibit 4 holds fixed. Exhibit 4 is classical only and does not model it.
- [AES Modes](https://systemslibrarian.github.io/crypto-lab-aes-modes/) and [Blind Oracle](https://systemslibrarian.github.io/crypto-lab-blind-oracle/) - the implementation and mode failures that break real systems whose block cipher is untouched.
- [Crypto Lab catalog](https://crypto-lab.systemslibrarian.dev/) - the full browser-demo collection.

## License

The TEA1-derived files retain Midnight Blue's copyright and Apache-2.0 notice. See [NOTICE](NOTICE) and [THIRD_PARTY_LICENSES/Apache-2.0.txt](THIRD_PARTY_LICENSES/Apache-2.0.txt). The rest of the lab is MIT licensed.

## Reproducing the short-sample collision

With frame `0x11111111` and key `00000000000028d2a8b3`, the fixture register is `0x0000b911`. Enter known plaintext `01020304` and run the search. It first finds `0x0000958e`: both registers produce `b2 b7 46 08`, so a four-byte check cannot distinguish them. Their next four keystream bytes are `67 27 83 50` and `9c 3c 3b 68`, respectively. Extending the known plaintext to `0102030405060708` makes this window search find the fixture register. The result still distinguishes the 32-bit register from the original 80-bit key.

These bytes were independently reproduced with [Midnight Blue's C reference at revision defed030](https://github.com/MidnightBlueLabs/TETRA_crypto/blob/defed030f6155ac70ff5d8bea97b348cb92ee1f6/tea1.c). An audit comparison of 1,000 varied key/frame/length inputs matched that C implementation for all 17,812 generated bytes, all 1,000 key-load registers and all expanded IVs. The existing two upstream KATs remain unchanged.

## Performance

The default target sits 10,044 candidates into its $2^{16}$ window and completed in about 0.9 seconds on the development machine. Runtime varies by browser and hardware. Search work runs in a Web Worker, reports progress, and supports cancellation without leaving a stale verdict.

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
