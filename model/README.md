# TinyGPT — from-scratch model lab

This folder contains an actual decoder-only Transformer language model implementation. It is **not pretrained** and is not a ChatGPT-equivalent model. It initializes random weights, learns next-byte prediction from a text corpus, saves a checkpoint, and exposes an OpenAI-compatible chat-completions endpoint.

## Architecture

- Byte-level vocabulary (256 token IDs; UTF-8 bytes)
- Causal multi-head self-attention
- Learned positional embeddings
- Pre-layer normalization and GELU feed-forward blocks
- Autoregressive next-token training and sampling
- No hosted model API and no third-party model weights

Default configuration: 4 transformer blocks, 4 attention heads, width 256, 256-byte context (about 3.28M parameters).

## Train

Use a lawful, high-quality corpus that you have permission to use. Training from scratch on a tiny project README will only produce a tiny memorizer, not a useful general assistant.

```bash
cd model
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python train.py --data /path/to/training-corpus.txt --out model.pt --steps 5000
```

A GPU is strongly recommended. Increase steps and model size only after checking available memory and compute cost. Keep training data, checkpoints, and secrets out of Git.

## Serve

```bash
MODEL_PATH=model.pt PORT=8090 MODEL_SERVER_TOKEN='use-a-long-random-secret' python serve.py
```

- `GET /health` reports `untrained` until a checkpoint is present.
- `POST /v1/chat/completions` accepts an OpenAI-compatible messages payload after training.
- Set the same `MODEL_SERVER_TOKEN` as the bridge's `AGENT_API_KEY` and point `AGENT_API_BASE_URL` to this server's base URL (for example, `http://model-host:8090/v1`).

## Important limitations

This is a research prototype, not production agent intelligence. Byte-level tokenization is inefficient; a 256-byte context is short; training on a small corpus causes memorization and poor generalization. It will not reliably research injuries, inspect code, reason like a frontier model, or power 52 specialist agents until it has substantial licensed training data, substantial training compute, evaluation, safety work, and a much larger trained checkpoint. Do not connect an untrained checkpoint to production agents.
