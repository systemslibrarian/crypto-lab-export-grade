def recover(oracle) -> bytes:
    public = oracle.info()
    for register in range(
        public["window_start"],
        public["window_start"] + public["window_size"],
    ):
        stream = oracle.keystream(
            {"register": register, "count": public["known_bytes"]}
        )
        if stream == public["target_stream"]:
            return register.to_bytes(public["return_bytes"], "big")
    return bytes(public["return_bytes"])
