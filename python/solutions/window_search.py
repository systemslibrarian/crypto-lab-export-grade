def recover(oracle) -> bytes:
    public = oracle.info()
    start = public["window_start"]
    # TEA1 turns the 80-bit key into one 32-bit register. The keystream depends
    # only on that register and the public frame. The game tells you a window of
    # 256 registers that holds the hidden one, so you can try every one of them.
    for register in range(start, start + public["window_size"]):
        # Ask for all 8 bytes: you win only if your calls include all 8 known
        # bytes of the register that you return.
        stream = oracle.keystream({"register": register, "count": public["known_bytes"]})
        # A wrong register gives the same 8 bytes (64 bits) only by chance, about
        # 1 time in 2**64. So the one register that matches is the hidden one.
        if stream == public["target_stream"]:
            return register.to_bytes(public["return_bytes"], "big")  # most significant byte first
    return bytes(public["return_bytes"])  # not reached: the window always holds the register
