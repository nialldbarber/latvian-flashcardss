"""Transcribe isolated Latvian vocals locally on Apple Silicon."""
import json, sys
import mlx_whisper
result = mlx_whisper.transcribe(
    sys.argv[1], path_or_hf_repo="mlx-community/whisper-large-v3-mlx",
    language="lv", word_timestamps=True, condition_on_previous_text=False,
)
with open(sys.argv[2], "w") as output:
    json.dump(result, output, ensure_ascii=False, indent=2)
