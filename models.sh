#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir=backEnd/models/Xenova/all-MiniLM-L6-v2
mkdir -p "$dir/onnx"
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model_quantized.onnx; do
  if [ ! -s "$dir/$f" ]; then
    curl --retry 3 -fsSL "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/$f" -o "$dir/$f.tmp"
    mv "$dir/$f.tmp" "$dir/$f"
  fi
done
shasum -a 256 -c models.sha256
