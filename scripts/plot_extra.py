"""Vẽ thêm biểu đồ từ kết quả eval đã chạy (không chạy lại model).

Đọc data/eval/results/<model>/<config>/summary.json và xuất vào data/eval/report/:
  latency_by_model.png     độ trễ p50 / p95 toàn pipeline theo mô hình (config full)
  accuracy_vs_latency.png  end-to-end so với độ trễ p50 (đánh đổi chọn mô hình)
  ablation_e2e.png         end-to-end theo cấu hình (Qwen3.5 4B)
  ablation_by_model.png    end-to-end theo cấu hình cho 4 mô hình nhỏ (độ ổn định của ablation)
  per_slot_f1.png          F1 từng trường trích xuất (Qwen3.5 4B, full)
  error_budget.png         phân rã sai số: 1,0 → trần tri thức (oracle) → hệ thống đầy đủ

Chạy từ thư mục gốc repo:
  python scripts/plot_extra.py
  python scripts/plot_extra.py --results data/eval/results --out data/eval/report
"""
import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

MODELS = [  # (tên thư mục, nhãn hiển thị)
    ("qwen3.5-4b-q4_K_M", "Qwen3.5 4B"),
    ("gemma4-e4b", "Gemma4 E4B"),
    ("llama3.2-3b", "Llama3.2 3B"),
    ("bonsai-2-4b", "Bonsai2 4B"),
    ("qwen3.5-9b-q4_K_M", "Qwen3.5 9B"),
]
MAIN_MODEL = "qwen3.5-4b-q4_K_M"
ABLATION = [  # (thư mục model, config, nhãn)
    ("_no_llm", "oracle_facts", "Oracle facts\n(trần)"),
    (MAIN_MODEL, "full", "Full system"),
    (MAIN_MODEL, "no_grounder", "no_grounder"),
    (MAIN_MODEL, "no_circumstance", "no_circumstance"),
    ("_no_llm", "regex_extractor", "Rule-based extractor"),
    (MAIN_MODEL, "no_derive", "no_derive"),
    (MAIN_MODEL, "llm_only", "LLM-only"),
]
LABEL_OFFSET = {"Llama3.2 3B": (10, -30), "Bonsai2 4B": (-95, 8)}  # tránh nhãn chồng nhau
BLUE, LIGHT, ORANGE, GREY = "#0047AB", "#9DBCE3", "#E8710A", "#5F6B7A"

plt.rcParams.update({
    "font.size": 12, "axes.spines.top": False, "axes.spines.right": False,
    "axes.titlesize": 14, "axes.titleweight": "bold", "savefig.dpi": 200,
})


def load(results: Path, model: str, config: str):
    f = results / model / config / "summary.json"
    if not f.exists():
        print(f"  [bỏ qua] thiếu {f}")
        return None
    return json.loads(f.read_text(encoding="utf-8"))


def e2e(s):
    return s["metrics"]["overall"]["end_to_end_accuracy"]


def lat(s, step="total"):
    return s["system"]["latency_ms"][step]


def latency_by_model(results, out):
    rows = []
    for d, name in MODELS:
        s = load(results, d, "full")
        if s:
            t = lat(s)
            rows.append((name, t["p50"] / 1000, t["p95"] / 1000, d == MAIN_MODEL))
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(10, 5))
    x = range(len(rows))
    w = 0.38
    ax.bar([i - w / 2 for i in x], [r[1] for r in rows], w, label="p50", color=[BLUE if r[3] else "#4F7FC4" for r in rows])
    ax.bar([i + w / 2 for i in x], [r[2] for r in rows], w, label="p95", color=LIGHT)
    for i, r in enumerate(rows):
        ax.text(i - w / 2, r[1] + 0.15, f"{r[1]:.1f}", ha="center", fontsize=11)
        ax.text(i + w / 2, r[2] + 0.15, f"{r[2]:.1f}", ha="center", fontsize=11, color=GREY)
    ax.set_xticks(list(x), [r[0] for r in rows])
    ax.set_ylabel("Giây / câu hỏi")
    ax.set_title("Latency toàn pipeline theo mô hình (Full system, Tesla T4)")
    ax.legend(frameon=False)
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "latency_by_model.png")
    plt.close(fig)
    print("  ->", out / "latency_by_model.png")


def accuracy_vs_latency(results, out):
    pts = []
    for d, name in MODELS:
        s = load(results, d, "full")
        if s:
            pts.append((name, lat(s)["p50"] / 1000, e2e(s), d == MAIN_MODEL))
    if not pts:
        return
    fig, ax = plt.subplots(figsize=(9, 5.5))
    for name, x, y, main in pts:
        ax.scatter(x, y, s=220 if main else 140, color=ORANGE if main else BLUE, zorder=3, edgecolor="white", linewidth=1.5)
        ax.annotate(f"{name}\n({y:.2f}; {x:.1f} s)", (x, y), textcoords="offset points", xytext=LABEL_OFFSET.get(name, (10, -4)),
                    fontsize=11, fontweight="bold" if main else "normal")
    ax.set_xlabel("Latency p50 (giây / câu hỏi)  ← nhanh hơn")
    ax.set_ylabel("E2E Acc.  ↑ chính xác hơn")
    ax.set_title("Đánh đổi E2E Acc. và latency (Full system)")
    ax.set_xlim(0, max(p[1] for p in pts) * 1.35)
    ax.set_ylim(min(p[2] for p in pts) - 0.1, 1.0)
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "accuracy_vs_latency.png")
    plt.close(fig)
    print("  ->", out / "accuracy_vs_latency.png")


def ablation_e2e(results, out):
    rows = []
    for d, cfg, label in ABLATION:
        s = load(results, d, cfg)
        if s:
            rows.append((label, e2e(s), cfg))
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(10, 5.5))
    colors = [ORANGE if c == "full" else (GREY if c in ("oracle_facts", "llm_only", "regex_extractor") else BLUE) for _, _, c in rows]
    ax.barh([r[0] for r in rows][::-1], [r[1] for r in rows][::-1], color=colors[::-1])
    for i, (label, v, _) in enumerate(rows[::-1]):
        ax.text(v + 0.01, i, f"{v:.2f}", va="center", fontsize=11)
    ax.set_xlim(0, 1)
    ax.set_xlabel("E2E Acc.")
    ax.set_title("Ablation và mốc so sánh (Qwen3.5 4B, 155 case)")
    ax.grid(axis="x", alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "ablation_e2e.png")
    plt.close(fig)
    print("  ->", out / "ablation_e2e.png")


def ablation_by_model(results, out):
    cfgs = [("full", "Full system"), ("no_grounder", "no_grounder"), ("no_circumstance", "no_circumstance"), ("no_derive", "no_derive"), ("llm_only", "LLM-only")]
    models = [(d, n) for d, n in MODELS if (results / d / "no_derive" / "summary.json").exists()]
    if not models:
        return
    colors = [ORANGE, "#4F7FC4", "#7FA3D6", BLUE, GREY]
    fig, ax = plt.subplots(figsize=(11, 5.5))
    w = 0.8 / len(cfgs)
    for j, (cfg, label) in enumerate(cfgs):
        vals = []
        for d, _ in models:
            s = load(results, d, cfg)
            vals.append(e2e(s) if s else 0)
        xs = [i + (j - (len(cfgs) - 1) / 2) * w for i in range(len(models))]
        ax.bar(xs, vals, w, label=label, color=colors[j])
        for x, v in zip(xs, vals):
            ax.text(x, v + 0.01, f"{v:.2f}", ha="center", fontsize=9)
    ax.set_xticks(range(len(models)), [n for _, n in models])
    ax.set_ylim(0, 1)
    ax.set_ylabel("E2E Acc.")
    ax.set_title("Ablation lặp lại trên các mô hình (155 case)")
    ax.legend(frameon=False, ncol=5, loc="upper center", bbox_to_anchor=(0.5, -0.08))
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "ablation_by_model.png")
    plt.close(fig)
    print("  ->", out / "ablation_by_model.png")


SLOT_LABEL = {
    "acts": "hành vi", "vehicle_class": "loại xe", "circumstances": "tình tiết", "drank_alcohol": "có uống rượu bia",
    "speed_over_kmh": "mức vượt tốc độ", "no_helmet_who": "ai không đội mũ", "bac_breath_mg_l": "nồng độ khí thở",
    "road_type": "loại đường", "consequence": "hậu quả", "resistance": "chống đối", "actual_speed_kmh": "tốc độ thực tế",
    "passengers_count": "số người chở", "speed_limit_kmh": "tốc độ giới hạn", "officer_signal": "hiệu lệnh CSGT",
    "time_context": "thời điểm", "alcohol_test_refused": "từ chối đo cồn", "engine_capacity_cc": "dung tích xi lanh",
    "subject": "chủ thể", "bac_blood_mg_100ml": "nồng độ máu", "alcohol_level": "mức cồn",
    "transport_use": "mục đích vận tải", "license_expired_months": "GPLX hết hạn", "violation_date": "ngày vi phạm",
}


def per_slot_f1(results, out, min_support=4):
    s = load(results, MAIN_MODEL, "full")
    if not s:
        return
    ps = s["metrics"]["overall"]["extraction"]["per_slot"]
    rows = [(k, v["f1"], v["tp"] + v["fn"]) for k, v in ps.items() if v["tp"] + v["fn"] >= min_support]
    rows.sort(key=lambda r: r[1])
    fig, ax = plt.subplots(figsize=(10, 0.38 * len(rows) + 1.4))
    ax.barh([f"{SLOT_LABEL.get(k, k)} (n={n})" for k, _, n in rows], [f for _, f, _ in rows],
            color=[ORANGE if f < 0.8 else BLUE for _, f, _ in rows])
    for i, (_, f, _) in enumerate(rows):
        ax.text(f + 0.01, i, f"{f:.2f}", va="center", fontsize=10)
    ax.set_xlim(0, 1.08)
    ax.set_xlabel("F1")
    ax.set_title(f"F1 theo từng trường trích xuất (Qwen3.5 4B, trường có ≥ {min_support} mẫu)")
    ax.grid(axis="x", alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "per_slot_f1.png")
    plt.close(fig)
    print("  ->", out / "per_slot_f1.png")


def error_budget(results, out):
    o = load(results, "_no_llm", "oracle_facts")
    f = load(results, MAIN_MODEL, "full")
    if not (o and f):
        return
    oracle, full = e2e(o), e2e(f)
    steps = [("Lý tưởng", 1.0, 0, GREY),
             ("Giới hạn tri thức\n(luật, độ phủ)", 1.0 - oracle, oracle, "#C9D6E8"),
             ("Trần suy luận\n(Oracle facts)", oracle, 0, "#4F7FC4"),
             ("Sai do trích xuất\n(LLM đọc câu)", oracle - full, full, "#F5C79E"),
             ("Full system", full, 0, ORANGE)]
    fig, ax = plt.subplots(figsize=(10, 5.2))
    for i, (lab, h, b, c) in enumerate(steps):
        ax.bar(i, h, bottom=b, color=c, width=0.6)
        txt = f"{h:.2f}" if b == 0 else f"−{h:.3f}"
        ax.text(i, b + h + 0.015, txt, ha="center", fontsize=12, fontweight="bold")
    ax.set_xticks(range(len(steps)), [s[0] for s in steps])
    ax.set_ylim(0, 1.1)
    ax.set_ylabel("E2E Acc.")
    ax.set_title("Phân rã sai số của hệ thống (Qwen3.5 4B, 155 case)")
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(out / "error_budget.png")
    plt.close(fig)
    print("  ->", out / "error_budget.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default="data/eval/results")
    ap.add_argument("--out", default="data/eval/report")
    a = ap.parse_args()
    results, out = Path(a.results), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    print("Đọc kết quả từ", results)
    latency_by_model(results, out)
    accuracy_vs_latency(results, out)
    ablation_e2e(results, out)
    ablation_by_model(results, out)
    per_slot_f1(results, out)
    error_budget(results, out)


if __name__ == "__main__":
    main()
