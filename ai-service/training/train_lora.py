#!/usr/bin/env python3
"""QLoRA fine-tune de Qwen2.5-Instruct sur le dataset Zero-PII EdgeIA.

Nécessite un GPU CUDA (Colab / cloud). Sur CPU seul : refuse avec message clair.

Usage (GPU):
  pip install -r requirements-train.txt
  python build_dataset.py
  python train_lora.py --epochs 2 --output-dir adapters/loyalty-qlora

Puis : voir export_gguf.md pour merger + quantizer en GGUF.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_DEFAULT_TRAIN = _ROOT / "dataset" / "loyalty_sms_zeropii.jsonl"
_DEFAULT_VAL = _ROOT / "dataset" / "loyalty_sms_zeropii_val.jsonl"


def _require_cuda() -> None:
    try:
        import torch
    except ImportError as exc:
        raise SystemExit(
            "PyTorch manquant. pip install -r requirements-train.txt (environnement GPU)."
        ) from exc
    if not torch.cuda.is_available():
        raise SystemExit(
            "CUDA indisponible — QLoRA 7B sur CPU n'est pas réaliste.\n"
            "Options : Google Colab (GPU) / machine CUDA, puis copier adapters/ ici.\n"
            "Voir training/README.md"
        )


def _load_jsonl(path: Path) -> list[dict]:
    rows: list[dict] = []
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def _format_chatml(messages: list[dict]) -> str:
    parts: list[str] = []
    for msg in messages:
        role = msg.get("role", "user")
        content = msg.get("content", "")
        parts.append(f"<|im_start|>{role}\n{content}<|im_end|>")
    return "\n".join(parts)


def main() -> None:
    parser = argparse.ArgumentParser(description="QLoRA train EdgeIA loyalty SMS")
    parser.add_argument("--train-file", type=Path, default=_DEFAULT_TRAIN)
    parser.add_argument("--val-file", type=Path, default=_DEFAULT_VAL)
    parser.add_argument("--base-model", default="Qwen/Qwen2.5-7B-Instruct")
    parser.add_argument("--output-dir", type=Path, default=_ROOT / "adapters" / "loyalty-qlora")
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--lora-alpha", type=int, default=32)
    parser.add_argument("--max-seq-len", type=int, default=256)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--grad-accum", type=int, default=8)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--max-steps", type=int, default=-1, help="-1 = full epochs")
    args = parser.parse_args()

    if not args.train_file.is_file():
        print("Dataset manquant — lance d'abord: python build_dataset.py", file=sys.stderr)
        raise SystemExit(1)

    _require_cuda()

    import torch
    from datasets import Dataset
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import (
        AutoModelForCausalLM,
        AutoTokenizer,
        BitsAndBytesConfig,
        DataCollatorForLanguageModeling,
        Trainer,
        TrainingArguments,
    )

    train_rows = _load_jsonl(args.train_file)
    val_rows = _load_jsonl(args.val_file) if args.val_file.is_file() else train_rows[: max(1, len(train_rows) // 10)]

    def to_text(row: dict) -> dict:
        return {"text": _format_chatml(row["messages"])}

    train_ds = Dataset.from_list([to_text(r) for r in train_rows])
    val_ds = Dataset.from_list([to_text(r) for r in val_rows])

    bnb = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.bfloat16,
        bnb_4bit_use_double_quant=True,
    )
    tokenizer = AutoTokenizer.from_pretrained(args.base_model, trust_remote_code=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        quantization_config=bnb,
        device_map="auto",
        trust_remote_code=True,
    )
    model = prepare_model_for_kbit_training(model)
    lora = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    def tokenize(batch: dict) -> dict:
        return tokenizer(
            batch["text"],
            truncation=True,
            max_length=args.max_seq_len,
            padding="max_length",
        )

    train_tok = train_ds.map(tokenize, batched=True, remove_columns=["text"])
    val_tok = val_ds.map(tokenize, batched=True, remove_columns=["text"])

    args.output_dir.mkdir(parents=True, exist_ok=True)
    targs = TrainingArguments(
        output_dir=str(args.output_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        logging_steps=10,
        eval_strategy="steps",
        eval_steps=50,
        save_steps=100,
        bf16=True,
        optim="paged_adamw_8bit",
        report_to=[],
        max_steps=args.max_steps if args.max_steps > 0 else -1,
    )
    collator = DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False)
    trainer = Trainer(
        model=model,
        args=targs,
        train_dataset=train_tok,
        eval_dataset=val_tok,
        data_collator=collator,
    )
    trainer.train()
    trainer.save_model(str(args.output_dir))
    tokenizer.save_pretrained(str(args.output_dir))
    print(f"OK — adapters sauvés dans {args.output_dir}")
    print("Ensuite : suivre export_gguf.md")


if __name__ == "__main__":
    main()
