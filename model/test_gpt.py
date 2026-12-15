import unittest
import torch
from gpt import TinyGPT


class TinyGPTTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(7)
        self.model = TinyGPT(width=32, heads=4, layers=2, block_size=32, dropout=0.0)

    def test_forward_logits_and_loss(self):
        tokens = torch.randint(0, 256, (2, 16))
        logits, loss = self.model(tokens, tokens)
        self.assertEqual(tuple(logits.shape), (2, 16, 256))
        self.assertTrue(torch.isfinite(loss).item())

    def test_backward_updates_parameters(self):
        tokens = torch.randint(0, 256, (2, 16))
        _, loss = self.model(tokens, tokens)
        loss.backward()
        self.assertIsNotNone(self.model.token.weight.grad)
        self.assertTrue(torch.isfinite(self.model.token.weight.grad).all().item())

    def test_generation_respects_requested_length(self):
        self.model.eval()
        prompt = torch.tensor([[72, 105]], dtype=torch.long)
        generated = self.model.generate(prompt, max_new_tokens=5, temperature=1.0, top_k=10)
        self.assertEqual(tuple(generated.shape), (1, 7))
        self.assertTrue(((generated >= 0) & (generated < 256)).all().item())


if __name__ == "__main__":
    unittest.main()
