"""Minimal OpenAI-compatible HTTP inference server for a trained TinyGPT checkpoint."""
from __future__ import annotations

import json
import os
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from gpt import load_checkpoint
import torch

MODEL_PATH = os.environ.get("MODEL_PATH", "model/model.pt")
HOST = os.environ.get("MODEL_HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8090"))
TOKEN = os.environ.get("MODEL_SERVER_TOKEN", "")
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

model = None
metadata = None
if os.path.isfile(MODEL_PATH):
    model, metadata = load_checkpoint(MODEL_PATH, DEVICE)


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/health":
            return self._send(404, {"error": "not_found"})
        self._send(200, {
            "status": "ready" if model else "untrained",
            "model": "household-tiny-gpt",
            "checkpoint_loaded": model is not None,
            "training_step": metadata.get("step") if metadata else None,
            "device": DEVICE,
        })

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            return self._send(404, {"error": "not_found"})
        if TOKEN and not hmac.compare_digest(
            self.headers.get("Authorization", ""), "Bearer " + TOKEN
        ):
            return self._send(401, {"error": "unauthorized"})
        if model is None:
            return self._send(503, {"error": "model_untrained",
                                    "message": "Train a checkpoint before requesting inference."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 1_000_000:
                return self._send(400, {"error": "invalid_request_size"})
            request = json.loads(self.rfile.read(length))
            messages = request.get("messages", [])
            prompt = "\n".join(
                f"{m.get('role', 'user').upper()}: {m.get('content', '')}"
                for m in messages
            ) + "\nASSISTANT:"
            encoded = torch.tensor([list(prompt.encode("utf-8"))], dtype=torch.long, device=DEVICE)
            result = model.generate(
                encoded,
                max_new_tokens=min(int(request.get("max_tokens", 160)), 512),
                temperature=float(request.get("temperature", 0.8)),
            )[0].tolist()
            answer = bytes(result[len(encoded[0]):]).decode("utf-8", errors="replace")
            answer = answer.split("\nUSER:", 1)[0].split("\nSYSTEM:", 1)[0].strip()
            self._send(200, {
                "id": "tiny-gpt-local",
                "object": "chat.completion",
                "choices": [{"index": 0, "message": {"role": "assistant", "content": answer},
                             "finish_reason": "stop"}],
                "model": "household-tiny-gpt",
            })
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            self._send(400, {"error": "invalid_request", "message": str(exc)})

    def log_message(self, fmt, *args):
        print("model-server:", fmt % args)


if __name__ == "__main__":
    print(f"TinyGPT server on {HOST}:{PORT}; checkpoint={'loaded' if model else 'MISSING'}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
