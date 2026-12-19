# mining-roi-calc

## 是什么
基于 **Kryptex Pool 官方 API** 实时快照构建的 **GPU / CPU 挖矿成本收益与风险分析网页**（纯静态零依赖、移动优先设计、支持直接部署到云端手机打开）。覆盖 **163 款 GPU + 127 颗 CPU + 16 个挖矿币种**，内置：
- **中国居民阶梯电价分段累进引擎**（上海 / 广东夏季与非夏季 / 浙江 / 北京 / 上海峰谷加权 / 自定义）+ 家庭基础用电量与平台额外功耗/成本分摊
- **全新 / 二手双价格口径**（42 款主流 GPU 与 23 款主流 CPU 使用 2026-12 国内电商/闲鱼实调研价，其余型号按 Kryptex 美元参考价换算，且支持手机端自定义改价）
- **PRL (Pearl) PIP-3 FP8 硬分叉压力测试**（区分 Hopper/Blackwell 草案白名单 27 款 vs 将排除 136 款，一键模拟「分叉切次优币」「老币挤兑 -50%」「极端踩踏 -80%」「PRL ±50%」）
- **16 个币种历史稳定性与波动率分析**（30 天币价走势 SVG + 1 年/上线至今全网算力走势 SVG + 波动率/回撤/市值/风险评级）

- **Apple M 系列（含 2026-11 新上市 M6）专项对比**：覆盖 M1~M5（Kryptex/社区实测）与 M6 10核/12核（2nm N2 外推估算），按 SoC 整机口径公平对比 x86 的每瓦能效（H/s/W）、绝对算力与回本年限，并补充 `pearl-apple-miner` Metal 挖 PRL 与 PIP-3 白名单分析。

## 为什么做
普通挖矿收益榜单只给毛收益或单档电价，严重低估了三个真实变量：中国居民阶梯电价（24h 运行极易打满二/三档）、2026 年国内硬件真实溢价、以及 PRL 虹吸 84%~92% 算力背景下 PIP-3 硬分叉带来的老卡出局与踩踏风险。需要一个手机上随时能打开、改参数即重算的投研计算器。

## 当前状态
🟢 doing。已完成数据抓取、定价调研、静态站点开发、手机端 Playwright 视觉与计算校验，并已部署到 GitHub Pages：**https://spe-hu.github.io/mining-roi-calc/** 。详细调研笔记见 [docs/research.md](docs/research.md)。

## 下一步
1. 如需刷新最新 Kryptex 快照：运行 `python3 scripts/build_data.py` 后提交并推送到 GitHub Pages 分支
2. 可选：补充更多 2026-12 国内 RTX 5060 / 5060 Ti 8G/16G / 专业算力卡实价
3. 跟进 Pearl PIP-3 主网激活区块与 Issue #465 兼容性提案结果

## 本地预览与更新
```bash
# 重新生成数据（需先拉取最新 API JSON 到 scratch 或修改脚本）
python3 scripts/build_data.py

# 本地预览
python3 -m http.server 8080 -d site
```
