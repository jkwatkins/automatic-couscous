"""Train TinyGPT from random initialization on a UTF-8 text corpus."""
from __future__ import annotations

import argparse
import os
import time
import torch
from gpt import TinyGPT


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, help="UTF-8 .txt corpus you have rights to use")
    parser.add_argument("--out", default="model.pt")
    parser.add_argument("--steps", type=int, default=5000)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--block-size", type=int, default=256)
    parser.add_argument("--width", type=int, default=256)
    parser.add_argument("--heads", type=int, default=4)
    parser.add_argument("--layers", type=int, default=4)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--eval-interval", type=int, default=250)
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = parser.parse_args()

    with open(args.data, "rb") as f:
        raw = f.read()
    data = torch.tensor(list(raw), dtype=torch.long)
    if len(data) < args.block_size + 2:
        raise SystemExit(f"Corpus too small: need at least {args.block_size + 2} bytes.")
    split = int(0.9 * len(data))
    train_data, val_data = data[:split], data[split:]
    if len(val_data) < args.block_size + 2:
        val_data = train_data

    def batch(source):
        starts = torch.randint(0, len(source) - args.block_size - 1,
                               (args.batch_size,))
        x = torch.stack([source[i:i + args.block_size] for i in starts])
        y = torch.stack([source[i + 1:i + args.block_size + 1] for i in starts])
        return x.to(args.device), y.to(args.device)

    model = TinyGPT(args.width, args.heads, args.layers, args.block_size).to(args.device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
    print(f"Training from random weights: {sum(p.numel() for p in model.parameters()):,} parameters")
    print(f"Corpus: {len(raw):,} bytes | device: {args.device} | steps: {args.steps}")
    started = time.time()
    for step in range(1, args.steps + 1):
        model.train()
        xb, yb = batch(train_data)
        _, loss = model(xb, yb)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        if step == 1 or step % args.eval_interval == 0 or step == args.steps:
            model.eval()
            with torch.no_grad():
                vx, vy = batch(val_data)
                _, val_loss = model(vx, vy)
            print(f"step {step:>6} | train {loss.item():.4f} | val {val_loss.item():.4f} | {time.time()-started:.1f}s")
            os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
            torch.save({"config": model.config, "model": model.state_dict(),
                        "step": step, "train_loss": loss.item(),
                        "val_loss": val_loss.item()}, args.out)
    print(f"Saved checkpoint: {args.out}")


if __name__ == "__main__":
    main()
