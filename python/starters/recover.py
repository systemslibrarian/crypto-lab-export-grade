def recover(oracle) -> bytes:
    """Inspect the public trial data, then replace the placeholder."""
    public = oracle.info()
    _frame_number = public["frame_number"]
    _window_start = public["window_start"]
    _window_size = public["window_size"]
    _target_stream = public["target_stream"]
    return bytes(public["return_bytes"])
