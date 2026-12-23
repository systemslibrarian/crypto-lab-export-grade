def recover(oracle) -> bytes:
    # info() gives the public facts of this game. You may call it at most twice.
    #   frame_number   the public 32-bit frame number
    #   window_start   the hidden register is one of the 256 registers
    #   window_size    window_start, window_start + 1, ..., window_start + 255
    #   known_bytes    8: how many keystream bytes you know
    #   target_stream  the 8 known keystream bytes (bytes) of the hidden register
    #   return_bytes   4: the length of your answer
    #   query_budget   256: how many keystream() calls you may make
    public = oracle.info()
    print("window_start:", public["window_start"], "target_stream:", public["target_stream"].hex())

    # oracle.keystream({"register": r, "count": n}) returns the first n keystream
    # bytes (n from 1 to 8) that TEA1 makes from register r and this game's frame.
    # r must be inside the window.

    # TODO: find the register in the window whose first 8 keystream bytes are
    # target_stream. Return it as 4 bytes, most significant byte first:
    #     return register.to_bytes(4, "big")
    return bytes(public["return_bytes"])  # placeholder: four zero bytes
