#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
构建 mining-roi-calc 静态数据文件 (site/data.js)
数据来源：
- Kryptex Pool 官方 API (2026-12-19 快照)：device/gpu, device/cpu, rates, index, coin/{c}/info, coin/{c}/price/chart, net/stats/{c}, pool/info
- 2026年12月国内全新/闲鱼二手参考价（部分主流型号实调研，其余按 Kryptex 参考美元价 × 实时汇率估算并显式标注）
"""
import json
import math
import os
from datetime import datetime, timezone

SCRATCH = "/Users/wentao.hu/.gemini/antigravity-cli/brain/d50428b4-382b-4a19-8d8d-239314a90383/scratch"
OUT_DIR = "/Users/wentao.hu/Documents/HomePage/NewProject/mining-roi-calc/site"
os.makedirs(OUT_DIR, exist_ok=True)

gpus_raw = json.load(open(f"{SCRATCH}/kryptex_gpu.json", encoding="utf-8"))
cpus_raw = json.load(open(f"{SCRATCH}/kryptex_cpu.json", encoding="utf-8"))
rates_raw = json.load(open(f"{SCRATCH}/kryptex_rates.json", encoding="utf-8"))
index_raw = json.load(open(f"{SCRATCH}/kryptex_index.json", encoding="utf-8"))

USD_CNY = round(rates_raw["fiat"].get("CNY", 6.706), 4)

# 2026年12月中国市场全新 / 二手参考价（单位：人民币元）
# 格式：slug -> (new_cny, used_cny, note)
# 若某型号无全新零售（停产/仅二手/矿卡），new_cny 可为 None
CN_GPU_PRICES = {
    "nvidia-geforce-rtx-5090d": (39000, 29000, "2026-12国内电商/闲鱼调研区间(3.4万~4.6万)"),
    "nvidia-geforce-rtx-5090d-v2": (35000, 26000, "2026-12国内渠道/闲鱼估算"),
    "nvidia-geforce-rtx-5090": (44000, 32000, "海外旗舰国内水货溢价估算"),
    "nvidia-geforce-rtx-5080": (13500, 11500, "2026-12国内非公现货(1.04万~1.5万)，AIC出厂价上调"),
    "nvidia-geforce-rtx-5070-ti": (10000, 8800, "2026-12国内非公现货/用户校正(约¥10,000，AIC出厂价上调)"),
    "nvidia-geforce-rtx-5070": (7000, 6200, "2026-12国内非公现货/用户校正(约¥7,000)"),
    "nvidia-geforce-rtx-5060-ti-16gb": (5800, 4800, "2026-12国内16G大显存溢价(5.3k~6.3k)"),
    "nvidia-geforce-rtx-5060-ti-8gb": (4000, 3300, "2026-12国内电商调研(3.5k~4.7k)"),
    "nvidia-geforce-rtx-5060-ti": (4900, 4050, "2026-12国内8G/16G均值估算"),
    "nvidia-geforce-rtx-5060": (3600, 3000, "2026-12国内非公现货(3.0k~4.0k)"),
    "nvidia-geforce-rtx-4090": (16500, 13500, "2026-12库存新卡1.5~1.7万/闲鱼1.2~1.45万"),
    "nvidia-geforce-rtx-4090d": (15500, 12200, "2026-12库存新卡/闲鱼调研估算"),
    "nvidia-geforce-rtx-4080-super": (9200, 7600, "2026-12库存/闲鱼估算"),
    "nvidia-geforce-rtx-4080": (8800, 7300, "2026-12闲鱼调研(6800~7800)"),
    "nvidia-geforce-rtx-4070-ti-super": (6800, 5600, "2026-12闲鱼行情估算"),
    "nvidia-geforce-rtx-4070-ti": (5800, 4700, "2026-12闲鱼行情估算"),
    "nvidia-geforce-rtx-4070-super": (4900, 4100, "2026-12闲鱼行情估算"),
    "nvidia-geforce-rtx-4070": (4400, 3550, "2026-12闲鱼调研(3200~3900)"),
    "nvidia-geforce-rtx-4060-ti-16gb": (3800, 3000, "2026-12闲鱼16G版行情"),
    "nvidia-geforce-rtx-4060-ti-8gb": (3100, 2400, "2026-12闲鱼8G版行情"),
    "nvidia-geforce-rtx-4060-ti": (3200, 2500, "2026-12闲鱼调研(2200~2800)"),
    "nvidia-geforce-rtx-4060": (2350, 1750, "2026-12国内电商/闲鱼估算"),
    "nvidia-geforce-rtx-3090-ti": (None, 6200, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-3090": (None, 5400, "已停产，2026-12闲鱼调研(4800~6000)"),
    "nvidia-geforce-rtx-3080-ti": (None, 3500, "已停产，2026-12闲鱼调研(3200~3800)"),
    "nvidia-geforce-rtx-3080": (None, 2650, "已停产，2026-12闲鱼调研(2400~2900，注意矿卡)"),
    "nvidia-geforce-rtx-3070-ti": (None, 1950, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-3070": (None, 1700, "已停产，2026-12闲鱼调研(1500~1900)"),
    "nvidia-geforce-rtx-3060-ti": (None, 1700, "已停产，2026-12闲鱼调研(1500~1900)"),
    "nvidia-geforce-rtx-3060": (None, 1350, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2080-ti": (None, 1900, "已停产，2026-12闲鱼调研(1600~2200)"),
    "nvidia-geforce-rtx-2080-super": (None, 1350, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2080": (None, 1150, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2070-super": (None, 1000, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2070": (None, 850, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2060-super": (None, 780, "已停产，闲鱼二手估算"),
    "nvidia-geforce-rtx-2060": (None, 650, "已停产，闲鱼二手估算"),
    "nvidia-cmp-50hx": (None, 750, "纯矿卡无视频输出，2026-12闲鱼调研(600~900)"),
    "nvidia-cmp-40hx": (None, 520, "纯矿卡无视频输出，2026-12闲鱼调研(450~600)"),
    "nvidia-cmp-90hx": (None, 1050, "纯矿卡，闲鱼高风险估算"),
    "nvidia-cmp-70hx": (None, 850, "纯矿卡，闲鱼高风险估算"),
    "nvidia-cmp-30hx": (None, 420, "纯矿卡，闲鱼二手估算"),
    "nvidia-cmp-170hx": (None, 6500, "魔改/拆机专业矿卡，闲鱼波动极高"),
    "amd-radeon-rx-9070-xt": (7000, 5700, "2026-12国内电商调研(Q4指导价¥6,999)"),
    "amd-radeon-rx-9070": (6000, 4900, "2026-12国内电商调研(Q4指导价¥6,299)"),
    "amd-radeon-rx-7900-xtx": (6500, 4500, "2026-12闲鱼调研(4000~5000)"),
    "amd-radeon-rx-7900-xt": (5200, 3800, "2026-12闲鱼估算"),
    "amd-radeon-rx-6700-xt": (None, 1750, "已停产，2026-12闲鱼调研(1600~1900)"),
}

CN_CPU_PRICES = {
    "ryzen-9-9950x": (3600, 3050, "2026-12闲鱼调研(2800~3300)/全新散盒参考"),
    "ryzen-9-9900x": (2500, 2100, "2026-12全新$319~$350折算与二手估算"),
    "ryzen-9-7950x": (2900, 2200, "2026-12闲鱼调研(2000~2400)"),
    "ryzen-9-7900x": (2000, 1650, "2026-12全新$240~$285折算与二手估算"),
    "ryzen-9-7900": (2350, 1850, "65W能效版，国内散盒/二手估算"),
    "ryzen-9-5950x": (2600, 1550, "2026-12闲鱼调研(1400~1700)"),
    "ryzen-9-5900x": (1900, 1150, "已停产尾货/闲鱼估算"),
    "ryzen-9-3950x": (None, 1000, "已停产，2026-12闲鱼调研(900~1100)"),
    "ryzen-9-3900x": (None, 720, "已停产，闲鱼二手估算"),
    "ryzen-7-5700x": (950, 680, "国内电商/闲鱼估算"),
    "ryzen-5-5600": (780, 520, "国内电商/闲鱼估算"),
    "ryzen-5-3600": (None, 320, "已停产，闲鱼二手估算"),
    "epyc-9654": (32000, 14000, "2026-12闲鱼拆机调研(1.2万~1.6万)，主板内存极贵"),
    "epyc-7763": (None, 4150, "2026-12闲鱼拆机调研(3500~4800)"),
    "epyc-7742": (None, 1850, "2026-12闲鱼拆机调研(1500~2200)"),
    "epyc-7k62": (None, 650, "2026-12闲鱼拆机调研(500~800，洋垃圾神U)"),
    "epyc-7532": (None, 580, "闲鱼拆机估算"),
    "epyc-7502": (None, 520, "闲鱼拆机估算"),
    "epyc-7452": (None, 450, "闲鱼拆机估算"),
    "epyc-7402": (None, 380, "闲鱼拆机估算"),
    "epyc-7401p": (None, 240, "闲鱼拆机估算"),
    "i9-14900k": (2850, 2250, "2026-12全新$360~$430折算与二手估算"),
    "i9-13900k": (None, 1850, "已停产，闲鱼二手估算"),
    "i9-12900k": (None, 1250, "已停产，闲鱼二手估算"),
    # Apple Silicon 整机参考价（国行起售价估算）
    "apple-m1": (None, 2800, "已停产，Mac mini/Air M1 二手估算"),
    "apple-m1-pro": (None, 6500, "二手 14\" MBP M1 Pro 估算"),
    "apple-m1-max": (None, 9500, "二手 MBP/Studio M1 Max 估算"),
    "apple-m1-ultra": (None, 16500, "二手 Mac Studio M1 Ultra 估算"),
    "apple-m2": (None, 3600, "二手 Mac mini/Air M2 估算"),
    "apple-m2-pro": (None, 7800, "二手 Mac mini/MBP M2 Pro 估算"),
    "apple-m2-max": (None, 11800, "二手 Studio/MBP M2 Max 估算"),
    "apple-m2-ultra": (None, 21000, "二手 Mac Studio M2 Ultra 估算"),
    "apple-m3": (6999, 5200, "iMac/Air M3 整机参考"),
    "apple-m3-pro": (12999, 9800, "14\" MBP M3 Pro 整机参考"),
    "apple-m3-max": (24999, 18500, "MBP M3 Max 整机参考"),
    "apple-m3-ultra": (32999, 25500, "Mac Studio M3 Ultra 整机参考"),
    "apple-m4": (4499, 3600, "Mac mini M4 起售整机参考"),
    "apple-m4-pro": (10999, 8800, "Mac mini M4 Pro 起售整机参考"),
    "apple-m4-max": (24999, 20000, "MBP/Studio M4 Max 整机参考"),
    "apple-m5": (10999, 9200, "2025/2026 M5 基础版整机估算"),
}

# 判断 PRL PIP-3 (FP8 V4) 草案白名单状态
def get_prl_status(gpu):
    code = (gpu.get("extra", {}).get("GPU code name") or "").upper()
    name = (gpu.get("name") or "").upper()
    vendor = (gpu.get("vendor", {}).get("name") or "").upper()
    # Blackwell (GB100/102/110/202/203/205/206/207) & Hopper (GH100)
    if any(k in code for k in ["GB100", "GB102", "GB110", "GB202", "GB203", "GB205", "GB206", "GB207", "GH100"]):
        return "whitelist"
    if vendor == "NVIDIA" and any(k in name for k in ["RTX 50", "RTX PRO 6000", "RTX PRO 5000", "RTX PRO 4000", "B100", "B200", "B300", "H100", "H200"]):
        return "whitelist"
    # Note: AMD CDNA/RDNA, NVIDIA Ada (AD1xx), Ampere (GA1xx), Turing (TU1xx), Volta (GV100), Intel
    return "excluded"

def extract_vram(gpu):
    raw = str(gpu.get("extra", {}).get("Maximum RAM amount") or "")
    for token in raw.split():
        try:
            return float(token)
        except Exception:
            pass
    return 0

def downsample(arr, max_pts=36):
    if not arr:
        return []
    if len(arr) <= max_pts:
        return arr
    step = (len(arr) - 1) / (max_pts - 1)
    return [arr[round(i * step)] for i in range(max_pts)]

# 币种元数据补充（结合我们调研的一手历史与风险）
COIN_META = {
    "PRL": {
        "slug": "prl", "name": "Pearl", "cn_name": "Pearl (PRL)", "role": "GPU",
        "risk_score": 4.5, "risk_label": "极高风险",
        "history_note": "2025年4月白皮书、2026年4月27日主网上线的AI有用功(PoUW)新币。2026年11月17/18日在测试网启动 PIP-3 FP8 硬分叉，代码 PR #528 已于11月26日合并，目标主网窗口 2026-12中~2027-01中（尚未硬编码激活区块）。草案白名单仅限 NVIDIA Hopper/Blackwell 架构，RTX 40/30/20、CMP、AMD/Intel 将被排除。",
        "stability_tag": "高波动 · 新币虹吸 + 分叉风险",
        "launch_detail": "2026-04-27 主网"
    },
    "QTC": {
        "slug": "qtc", "name": "Quantus", "cn_name": "Quantus (QTC)", "role": "GPU",
        "risk_score": 4.8, "risk_label": "极高风险",
        "history_note": "2026年9月才开始公开交易的后量子 PoW 新币（Poseidon2 算法），流通市值仅约千万美元级别。12月3日曾冲高 $68.46 后迅速回落至 $25 附近，上线仅百余天，订单簿极薄，PRL分叉后若涌入大量算力将面临剧烈稀释。",
        "stability_tag": "极高波动 · 极新小市值",
        "launch_detail": "2026-09 交易"
    },
    "XEL": {
        "slug": "xel", "name": "Xelis", "cn_name": "Xelis (XEL)", "role": "GPU/CPU",
        "risk_score": 4.5, "risk_label": "高风险",
        "history_note": "BlockDAG 架构隐私L1，2024年8月历史高点约 $12.90，2026年底已跌至 $0.09 附近（距高点回撤超 99%），当前市值不足 100 万美元。过去一年全网算力被 PRL 吸走 91%，流动性脆弱。",
        "stability_tag": "极高波动 · 长期阴跌",
        "launch_detail": "2023/2024 上线"
    },
    "CFX": {
        "slug": "cfx", "name": "Conflux", "cn_name": "Conflux (CFX)", "role": "GPU",
        "risk_score": 3.0, "risk_label": "中高风险",
        "history_note": "2019年老牌国产公链，市值约 $1.63 亿，在所有 GPU 挖矿币中流动性与市值最健康、30天波动相对最低(-7.0%)。但2025年跌约55%、2026年再跌约60%，且过去一年全网算力下降 90%，一旦 PRL 算力回流将大幅摊薄单卡收益。",
        "stability_tag": "相对稳健 · 算力易被挤兑",
        "launch_detail": "2019 主网"
    },
    "RVN": {
        "slug": "rvn", "name": "Ravencoin", "cn_name": "Ravencoin (RVN)", "role": "GPU",
        "risk_score": 4.2, "risk_label": "高风险",
        "history_note": "2018年老牌 PoW 币，2025年跌约66%，2026年受共识漏洞与部分交易所下架调整影响暴跌至不足 $0.0006。当前市值不足千万美元且全网算力流失 92%，属于典型的“流动性收缩老币”。",
        "stability_tag": "高风险 · 下架与漏洞冲击",
        "launch_detail": "2018 主网"
    },
    "ERG": {
        "slug": "erg", "name": "Ergo", "cn_name": "Ergo (ERG)", "role": "GPU",
        "risk_score": 3.8, "risk_label": "中高风险",
        "history_note": "2017/2019 发起的老牌 UTXO PoW 公链，技术口碑较好但长期处于熊市阴跌，2026年跌约66%至 $0.146 附近。市值约 $1200 万，全网算力流失 84%。",
        "stability_tag": "中偏高波动 · 持续阴跌",
        "launch_detail": "2019 主网"
    },
    "NEXA": {
        "slug": "nexa", "name": "Nexa", "cn_name": "Nexa (NEXA)", "role": "GPU",
        "risk_score": 4.3, "risk_label": "高风险",
        "history_note": "2022年上线的 UTXO PoW 公链，市值约 $235 万，日成交深度偏弱，长期下行。",
        "stability_tag": "高风险 · 低流动性",
        "launch_detail": "2022 主网"
    },
    "ETHW": {
        "slug": "ethw", "name": "EthereumPoW", "cn_name": "ETHW", "role": "GPU/ASIC",
        "risk_score": 3.8, "risk_label": "中高风险",
        "history_note": "2022年以太坊合并时分叉出的 PoW 链，市值约 $1420 万，生态萎缩但波动率相对小币更低。",
        "stability_tag": "偏低活性 · 缓跌",
        "launch_detail": "2022 分叉"
    },
    "QUAI_KAWPOW": {
        "slug": "quai-kawpow", "name": "Quai KawPow", "cn_name": "Quai (QUAI)", "role": "GPU",
        "risk_score": 4.5, "risk_label": "极高风险",
        "history_note": "2025年2月高点 $0.37 后一路跌至 $0.0049 附近（回撤约 98.7%），盘口极薄。",
        "stability_tag": "极高回撤 · 微盘",
        "launch_detail": "2025 主网"
    },
    "XTM_C29": {
        "slug": "xtm-c29", "name": "Tari C29", "cn_name": "Tari C29 (XTM)", "role": "GPU",
        "risk_score": 4.6, "risk_label": "极高风险",
        "history_note": "2025年主网高点约 $0.078，2026年底已跌至 $0.00037（回撤约 99.5%），30天年化波动率超 260%。",
        "stability_tag": "极高波动 · 深度回撤",
        "launch_detail": "2025 主网"
    },
    "IRON": {
        "slug": "iron", "name": "IronFish", "cn_name": "IronFish (IRON)", "role": "GPU",
        "risk_score": 4.9, "risk_label": "极高风险",
        "history_note": "2023年上线高点 $17，2026年底市值跌破 20 万美元，接近流动性归零边缘。",
        "stability_tag": "归零边缘 · 极低流动性",
        "launch_detail": "2023-04 主网"
    },
    "XNA": {
        "slug": "xna", "name": "Neurai", "cn_name": "Neurai (XNA)", "role": "GPU",
        "risk_score": 4.8, "risk_label": "极高风险",
        "history_note": "2023年物联网小币，当前市值仅约 49 万美元，极易出现滑点与无法出货风险。",
        "stability_tag": "极低市值 · 流动性极差",
        "launch_detail": "2023 上线"
    },
    "XMR": {
        "slug": "xmr", "name": "Monero", "cn_name": "门罗币 (XMR)", "role": "CPU",
        "risk_score": 2.4, "risk_label": "中低风险",
        "history_note": "2014年老牌隐私币王者，市值约 $68.5 亿。2024年抗住主流 CEX 下架冲击后于 2025年大涨 +125%，2026年1月创 $798 历史新高，年底回落至 $362 附近。全年全网算力 0.98x 几乎纹丝不动，是 CPU 与整个 PoW 生态里唯一真正稳健的锚点。",
        "stability_tag": "最稳锚点 · 穿越周期",
        "launch_detail": "2014-04 主网"
    },
    "ZEPH": {
        "slug": "zeph", "name": "Zephyr", "cn_name": "Zephyr (ZEPH)", "role": "CPU",
        "risk_score": 4.6, "risk_label": "极高风险",
        "history_note": "算法稳定币+隐私概念小币，2025年跌约53%、2026年再跌约87%至 $0.10 附近，市值约 $130 万，年化波动率 220%。",
        "stability_tag": "极高波动 · 两年暴跌",
        "launch_detail": "2023 主网"
    },
    "SAL": {
        "slug": "sal", "name": "Salvium", "cn_name": "Salvium (SAL)", "role": "CPU",
        "risk_score": 4.8, "risk_label": "极高风险",
        "history_note": "2024年中上线高点 $0.41，2026年底跌至不足 $0.001（回撤 >99.7%），流动性极弱。",
        "stability_tag": "微盘高危 · 深度回撤",
        "launch_detail": "2024 中上线"
    },
    "XTM_RX": {
        "slug": "xtm-rx", "name": "Tari RandomX", "cn_name": "Tari RX (XTM)", "role": "CPU",
        "risk_score": 4.6, "risk_label": "极高风险",
        "history_note": "与 XTM_C29 同币种不同算法（RandomX），2025高点至今跌约 99.5%，波动率高达 267%。",
        "stability_tag": "极高波动 · 深度回撤",
        "launch_detail": "2025 主网"
    },
}

# 构建币种历史数据
coins_out = {}
for ticker, meta in COIN_META.items():
    slug = meta["slug"]
    info = {}
    pool = {}
    price_chart = []
    net_yr = []
    for kind, target in [("info", "info"), ("pool", "pool"), ("price", "price"), ("net", "net")]:
        fp = f"{SCRATCH}/coins/{slug}_{kind}.json"
        if not os.path.exists(fp):
            continue
        try:
            d = json.load(open(fp, encoding="utf-8"))
            if kind == "info" and isinstance(d, dict):
                info = d
            elif kind == "pool" and isinstance(d, dict):
                pool = d
            elif kind == "price" and isinstance(d, list):
                price_chart = [x for x in d if x.get("price") and x["price"] > 0]
            elif kind == "net" and isinstance(d, dict):
                net_yr = [x for x in d.get("year", []) if x.get("net_hashrate") is not None]
        except Exception:
            pass

    # 计算30天统计
    chg_30d = ann_vol = mdd_30d = None
    p_series = []
    if price_chart:
        prices = [x["price"] for x in price_chart]
        chg_30d = round((prices[-1] / prices[0] - 1) * 100, 1)
        rets = [math.log(prices[i] / prices[i - 1]) for i in range(1, len(prices)) if prices[i - 1] > 0]
        if len(rets) > 1:
            mean_r = sum(rets) / len(rets)
            var_r = sum((r - mean_r) ** 2 for r in rets) / (len(rets) - 1)
            ann_vol = round(math.sqrt(var_r) * math.sqrt(24 * 365) * 100, 1)
        peak = prices[0]
        mdd = 0.0
        for p in prices:
            if p > peak:
                peak = p
            dd = (p - peak) / peak
            if dd < mdd:
                mdd = dd
        mdd_30d = round(mdd * 100, 1)
        # 降采样价格曲线
        sampled = downsample(price_chart, 36)
        p_series = [
            [datetime.fromtimestamp(x["timestamp"] / 1000, timezone.utc).strftime("%m-%d"), round(x["price"], 6 if x["price"] < 0.01 else (4 if x["price"] < 10 else 2))]
            for x in sampled
        ]

    # 计算1年算力变化
    net_growth_x = None
    net_days = 0
    h_series = []
    if net_yr:
        net_days = len(net_yr)
        f7 = sum(x["net_hashrate"] for x in net_yr[:min(7, len(net_yr))]) / min(7, len(net_yr))
        l7 = sum(x["net_hashrate"] for x in net_yr[-min(7, len(net_yr)):]) / min(7, len(net_yr))
        if f7 > 0:
            net_growth_x = round(l7 / f7, 2)
        sampled_h = downsample(net_yr, 36)
        h_series = [
            [datetime.fromtimestamp(x["timestamp"] / 1000, timezone.utc).strftime("%y-%m-%d"), float(f"{x['net_hashrate']:.3e}")]
            for x in sampled_h
        ]

    # 当前币价
    rate_key = ticker.split("_")[0]
    price_usd = rates_raw["crypto"].get(rate_key)
    if price_usd is None and price_chart:
        price_usd = price_chart[-1]["price"]

    coins_out[ticker] = {
        "ticker": ticker,
        "slug": slug,
        "name": meta["name"],
        "cn_name": meta["cn_name"],
        "role": meta["role"],
        "algo": info.get("algo") or (index_raw.get(slug, {}).get("algo") if slug in index_raw else ""),
        "price_usd": price_usd,
        "market_cap_usd": info.get("market_cap"),
        "daily_emission": info.get("daily_emission"),
        "block_time": info.get("block_time"),
        "fee": pool.get("fee"),
        "fee_type": pool.get("fee_type"),
        "workers": pool.get("workers"),
        "miners": pool.get("miners"),
        "chg_30d": chg_30d,
        "ann_vol": ann_vol,
        "mdd_30d": mdd_30d,
        "net_days": net_days,
        "net_growth_x": net_growth_x,
        "risk_score": meta["risk_score"],
        "risk_label": meta["risk_label"],
        "stability_tag": meta["stability_tag"],
        "launch_detail": meta["launch_detail"],
        "history_note": meta["history_note"],
        "p_series": p_series,
        "h_series": h_series,
    }

def build_device_list(raw_list, is_gpu):
    out = []
    for d in raw_list:
        sc = d.get("supported_coins") or []
        if not sc:
            continue
        slug = d["slug"]
        k_price_usd = d.get("price") or 0
        price_map = CN_GPU_PRICES if is_gpu else CN_CPU_PRICES
        if slug in price_map:
            new_cny, used_cny, p_note = price_map[slug]
            p_src = "cn"
        else:
            # 估算：以 Kryptex 参考美元价 × 汇率 估算二手/市场参考价
            est_cny = round(k_price_usd * USD_CNY) if k_price_usd > 0 else 0
            # 老设备 (2024前) 倾向于二手为主，新设备 (2024后) 视作新品参考
            rel = d.get("release_date") or ""
            if rel >= "2024-06-01":
                new_cny = est_cny if est_cny > 0 else None
                used_cny = round(est_cny * 0.80) if est_cny > 0 else None
            else:
                new_cny = None
                used_cny = est_cny if est_cny > 0 else None
            p_note = f"按 Kryptex 参考价 ${k_price_usd:.0f} × {USD_CNY:.2f} 估算"
            p_src = "est"

        coins_clean = []
        for c in sorted(sc, key=lambda x: -(x.get("revenue_usd") or 0)):
            coins_clean.append({
                "t": c["ticker"],
                "a": c.get("algo", ""),
                "h": c.get("hashrate", 0),
                "p": c.get("power", 0),
                "rev": round(c.get("revenue_usd", 0), 4),
            })

        item = {
            "slug": slug,
            "name": d["name"],
            "vendor": d.get("vendor", {}).get("name", ""),
            "rel": (d.get("release_date") or "")[:7],
            "k_usd": round(k_price_usd, 0),
            "p_new": new_cny,
            "p_used": used_cny,
            "p_src": p_src,
            "p_note": p_note,
            "coins": coins_clean,
        }
        if is_gpu:
            item["vram"] = extract_vram(d)
            item["arch"] = d.get("extra", {}).get("GPU code name", "")
            item["prl_fork"] = get_prl_status(d)
        else:
            item["cores"] = d.get("extra", {}).get("Physical cores", "").split(" ")[0]
            item["threads"] = d.get("extra", {}).get("Threads", "")
            item["l3"] = d.get("extra", {}).get("L3 cache", "").replace(" (shared)", "")
            item["socket"] = d.get("extra", {}).get("Socket", "")
        out.append(item)
    return out

gpus_out = build_device_list(gpus_raw, True)
cpus_out = build_device_list(cpus_raw, False)

# 基于 Kryptex 实时 RandomX 单 H/s 收益系数，补充 M5 Max（社区实测）与 M6（2nm 外推估算）
m5_ref = next((c for c in cpus_out if c["slug"] == "apple-m5"), None)
if m5_ref and m5_ref["coins"]:
    rx_unit = {}
    for ce in m5_ref["coins"]:
        if ce["h"] > 0:
            rx_unit[ce["t"]] = (ce["a"], ce["rev"] / ce["h"], ce["h"] / 4785.7)
    extra_apple = [
        {
            "slug": "apple-m5-max",
            "name": "M5 Max (社区实测)",
            "vendor": "Apple",
            "rel": "2026-03",
            "k_usd": 3599,
            "p_new": 28999,
            "p_used": 23500,
            "p_src": "cn",
            "p_note": "XMRig 社区实测 7.9~8.5 KH/s（取 8.2 KH/s），整机估算 85W；仅作对比参考",
            "cores": "18",
            "threads": "18",
            "l3": "UMA",
            "socket": "SoC",
            "h_xmr": 8200.0,
            "p_w": 85,
            "data_tag": "社区实测",
        },
        {
            "slug": "apple-m6-10c",
            "name": "M6 10核 (iMac·推算)",
            "vendor": "Apple",
            "rel": "2026-11",
            "k_usd": 1499,
            "p_new": 12499,
            "p_used": 10800,
            "p_src": "cn",
            "p_note": "2026-11-06 国行 24\" iMac 起售 ¥12,499；尚无大规模 XMRig 实测，按 M4→M5(+16%)与 2nm 10核推算 4.8~5.5 KH/s（取 5.15 KH/s）",
            "cores": "10",
            "threads": "10",
            "l3": "UMA 170GB/s",
            "socket": "SoC (N2)",
            "h_xmr": 5150.0,
            "p_w": 25,
            "data_tag": "理论推算",
        },
        {
            "slug": "apple-m6-12c",
            "name": "M6 12核 (MBP·推算)",
            "vendor": "Apple",
            "rel": "2026-11",
            "k_usd": 1999,
            "p_new": 15999,
            "p_used": 13800,
            "p_src": "cn",
            "p_note": "2026-11-06 国行 14\" MacBook Pro 起售 ¥15,999（12核 CPU/12核 GPU/16G+1T）；按 2nm 2超大+4性能+6能效核推算 5.5~6.5 KH/s（取 6.0 KH/s）",
            "cores": "12",
            "threads": "12",
            "l3": "UMA 170-200GB/s",
            "socket": "SoC (N2)",
            "h_xmr": 6000.0,
            "p_w": 30,
            "data_tag": "理论推算",
        },
    ]
    for ea in extra_apple:
        coins_ea = []
        for t, (algo, unit_rev, h_ratio) in rx_unit.items():
            # XEL (Xelishashv3) 对 M6 没有直接系数，保守按同比例估算
            h_val = round(ea["h_xmr"] * h_ratio, 1)
            coins_ea.append({
                "t": t,
                "a": algo,
                "h": h_val,
                "p": ea["p_w"],
                "rev": round(h_val * unit_rev, 4),
            })
        coins_ea.sort(key=lambda x: -x["rev"])
        ea_clean = {k: v for k, v in ea.items() if k not in ("h_xmr", "p_w")}
        ea_clean["coins"] = coins_ea
        cpus_out.append(ea_clean)

    # 补充 Kryptex 原库缺失的热门移动端 / 迷你主机 / AI APU（来源：XMRig 官方基准提交）
    extra_mobile = [
        {"slug": "ryzen-9-7945hx", "name": "Ryzen 9 7945HX (移动旗舰)", "vendor": "AMD", "rel": "2023-03", "k_usd": 699, "p_new": 4500, "p_used": 3800, "p_src": "cn", "p_note": "注：AMD 官方无 7950HX，对应型号为 7945HX。XMRig 实测 19.0~23.4 KH/s（取 21.0 KH/s），迷你主机准系统约 ¥4,000~5,000", "cores": "16", "threads": "32", "l3": "64 MB", "socket": "FP8/MoDT", "h_xmr": 21000.0, "p_w": 90, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-9-9955hx", "name": "Ryzen 9 9955HX (Zen5移动)", "vendor": "AMD", "rel": "2025-03", "k_usd": 899, "p_new": 6499, "p_used": 5200, "p_src": "cn", "p_note": "XMRig 实测 16.8~19.5 KH/s（取 18.2 KH/s）；铭凡 MS-A2 整机 32G+1T 约 ¥6,499", "cores": "16", "threads": "32", "l3": "64 MB", "socket": "MoDT", "h_xmr": 18200.0, "p_w": 85, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-ai-max-plus-395", "name": "Ryzen AI Max+ 395", "vendor": "AMD", "rel": "2025-02", "k_usd": 1999, "p_new": 14500, "p_used": 12000, "p_src": "cn", "p_note": "Strix Halo 怪兽；XMRig 实测 15.0~16.6 KH/s（取 15.8 KH/s），128GB 统一内存迷你主机 ¥12,999~16,000", "cores": "16", "threads": "32", "l3": "64 MB", "socket": "FP11", "h_xmr": 15800.0, "p_w": 95, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "i9-14900hx", "name": "i9-14900HX (移动)", "vendor": "Intel", "rel": "2024-01", "k_usd": 1399, "p_new": 9500, "p_used": 7200, "p_src": "cn", "p_note": "XMRig 实测 7.0~11.1 KH/s（取 9.5 KH/s），游戏本整机参考", "cores": "24", "threads": "32", "l3": "36 MB", "socket": "BGA1964", "h_xmr": 9500.0, "p_w": 100, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "i9-13900hx", "name": "i9-13900HX (移动)", "vendor": "Intel", "rel": "2023-01", "k_usd": 999, "p_new": None, "p_used": 6200, "p_src": "cn", "p_note": "XMRig 实测 7.4~11.5 KH/s（取 9.4 KH/s），二手游戏本整机参考", "cores": "24", "threads": "32", "l3": "36 MB", "socket": "BGA1964", "h_xmr": 9400.0, "p_w": 95, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ultra-9-285hx", "name": "Core Ultra 9 285HX", "vendor": "Intel", "rel": "2025-03", "k_usd": 1599, "p_new": 11000, "p_used": 8500, "p_src": "cn", "p_note": "Arrow Lake 移动旗舰；XMRig 实测 6.8~9.0 KH/s（取 8.5 KH/s），整机参考", "cores": "24", "threads": "24", "l3": "36 MB", "socket": "BGA2114", "h_xmr": 8500.0, "p_w": 90, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-ai-9-hx-370", "name": "Ryzen AI 9 HX 370", "vendor": "AMD", "rel": "2024-07", "k_usd": 799, "p_new": 5200, "p_used": 4200, "p_src": "cn", "p_note": "XMRig 实测 7.0~8.0 KH/s（取 7.5 KH/s），32G+1T 迷你主机约 ¥4,500~6,000", "cores": "12", "threads": "24", "l3": "24 MB", "socket": "FP8", "h_xmr": 7500.0, "p_w": 45, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-9-8945hs", "name": "Ryzen 9 8945HS", "vendor": "AMD", "rel": "2024-01", "k_usd": 499, "p_new": 3300, "p_used": 2600, "p_src": "cn", "p_note": "XMRig 实测 5.2~5.5 KH/s（取 5.35 KH/s），迷你主机常见型号", "cores": "8", "threads": "16", "l3": "16 MB", "socket": "FP8", "h_xmr": 5350.0, "p_w": 45, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-9-7940hs", "name": "Ryzen 9 7940HS", "vendor": "AMD", "rel": "2023-05", "k_usd": 429, "p_new": 2900, "p_used": 2200, "p_src": "cn", "p_note": "XMRig 实测 5.1~5.2 KH/s（取 5.15 KH/s），迷你主机常见型号", "cores": "8", "threads": "16", "l3": "16 MB", "socket": "FP8", "h_xmr": 5150.0, "p_w": 45, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-ai-7-350", "name": "Ryzen AI 7 350", "vendor": "AMD", "rel": "2025-03", "k_usd": 649, "p_new": 4500, "p_used": 3600, "p_src": "cn", "p_note": "Krackan Point；XMRig 实测 2.9~5.3 KH/s（取 4.6 KH/s），轻薄本/迷你主机参考", "cores": "8", "threads": "16", "l3": "16 MB", "socket": "FP8", "h_xmr": 4600.0, "p_w": 35, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-ai-5-340", "name": "Ryzen AI 5 340", "vendor": "AMD", "rel": "2025-03", "k_usd": 549, "p_new": 3800, "p_used": 3000, "p_src": "cn", "p_note": "XMRig 实测 3.9~4.9 KH/s（取 4.4 KH/s），入门 AI 轻薄本参考", "cores": "6", "threads": "12", "l3": "16 MB", "socket": "FP8", "h_xmr": 4400.0, "p_w": 28, "data_tag": "XMRig实测", "is_mobile": True},
        {"slug": "ryzen-7-250", "name": "Ryzen 7 250 (780M核显)", "vendor": "AMD", "rel": "2025-01", "k_usd": 479, "p_new": 3200, "p_used": 2500, "p_src": "cn", "p_note": "Ryzen 200 系列（Hawk Point 马甲，常被口头叫 AI 250）；XMRig 实测 2.2~3.0 KH/s（取 2.8 KH/s）", "cores": "8", "threads": "16", "l3": "16 MB", "socket": "FP8", "h_xmr": 2800.0, "p_w": 35, "data_tag": "XMRig实测", "is_mobile": True},
    ]
    for em in extra_mobile:
        coins_em = []
        for t, (algo, unit_rev, h_ratio) in rx_unit.items():
            h_val = round(em["h_xmr"] * h_ratio, 1)
            coins_em.append({"t": t, "a": algo, "h": h_val, "p": em["p_w"], "rev": round(h_val * unit_rev, 4)})
        coins_em.sort(key=lambda x: -x["rev"])
        em_clean = {k: v for k, v in em.items() if k not in ("h_xmr", "p_w")}
        em_clean["coins"] = coins_em
        cpus_out.append(em_clean)

# 默认按当前最高日收益降序排列
gpus_out.sort(key=lambda x: -(x["coins"][0]["rev"] if x["coins"] else 0))
cpus_out.sort(key=lambda x: -(x["coins"][0]["rev"] if x["coins"] else 0))

payload = {
    "meta": {
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "usd_cny": USD_CNY,
        "gpu_count": len(gpus_out),
        "cpu_count": len(cpus_out),
        "source_url": "https://pool.kryptex.com/device/gpu",
        "prl_fork_summary": {
            "proposal": "PIP-3 (FP8 / V4 Certificates)",
            "status": "测试网已激活 (2026-11-18)，代码 PR #528 已合并 (2026-11-26)，主网激活区块待定",
            "target_window": "2026年12月中旬 ~ 2027年1月中旬（团队预估窗口，非硬承诺）",
            "whitelist_arch": "NVIDIA Hopper (H100/H200) & Blackwell (B100/B200/B300/RTX 50/RTX PRO 6000/5000/4000)",
            "excluded_arch": "RTX 40/30/20 系、CMP 矿卡、A100/A800/L40S、所有 AMD 与 Intel 显卡",
            "whitelisted_gpu_count": sum(1 for g in gpus_out if g["prl_fork"] == "whitelist"),
            "excluded_gpu_count": sum(1 for g in gpus_out if g["prl_fork"] == "excluded"),
            "prl_top1_gpu_count": sum(1 for g in gpus_out if g["coins"] and g["coins"][0]["t"] == "PRL"),
        },
    },
    "tier_presets": [
        {"id": "shanghai", "name": "上海（年周期）", "t1": 0.617, "t2": 0.667, "t3": 0.917, "lim1": 260, "lim2": 400, "note": "年3120/4800度折算月260/400度，未分时电价"},
        {"id": "gd_nonsummer", "name": "广东·非夏季（1-4/11-12月）", "t1": 0.589, "t2": 0.639, "t3": 0.889, "lim1": 200, "lim2": 400, "note": "月0-200/201-400/401+度"},
        {"id": "gd_summer", "name": "广东·夏季（5-10月）", "t1": 0.589, "t2": 0.639, "t3": 0.889, "lim1": 260, "lim2": 600, "note": "月0-260/261-600/601+度"},
        {"id": "zhejiang", "name": "浙江（年周期）", "t1": 0.538, "t2": 0.588, "t3": 0.838, "lim1": 230, "lim2": 400, "note": "年2760/4800度折算月230/400度"},
        {"id": "beijing", "name": "北京（年周期）", "t1": 0.4883, "t2": 0.5383, "t3": 0.7883, "lim1": 240, "lim2": 400, "note": "年2880/4800度折算月240/400度"},
        {"id": "valley", "name": "上海峰谷（谷电均价参考）", "t1": 0.493, "t2": 0.543, "t3": 0.793, "lim1": 260, "lim2": 400, "note": "24小时连跑按峰16h×0.617+谷8h×0.307加权估算"},
        {"id": "custom", "name": "自定义电价", "t1": 0.55, "t2": 0.60, "t3": 0.85, "lim1": 240, "lim2": 400, "note": "手动调整三档电价与月门槛"},
    ],
    "coins": coins_out,
    "gpus": gpus_out,
    "cpus": cpus_out,
}

out_path = os.path.join(OUT_DIR, "data.js")
with open(out_path, "w", encoding="utf-8") as f:
    f.write("window.MINING_DATA = ")
    json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

sz = os.path.getsize(out_path)
print(f"Generated {out_path} ({sz/1024:.1f} KB)")
print(f"GPUs: {len(gpus_out)} (whitelist={payload['meta']['prl_fork_summary']['whitelisted_gpu_count']}, excluded={payload['meta']['prl_fork_summary']['excluded_gpu_count']}, prl_top1={payload['meta']['prl_fork_summary']['prl_top1_gpu_count']})")
print(f"CPUs: {len(cpus_out)}")
print(f"Coins: {len(coins_out)}")
print("CN-priced GPUs:", sum(1 for g in gpus_out if g["p_src"] == "cn"), "CN-priced CPUs:", sum(1 for c in cpus_out if c["p_src"] == "cn"))