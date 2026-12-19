// 各挖矿算法底层计算逻辑、抗 ASIC 原理、收益决定因子与硬件调优指南
// 覆盖 Kryptex 全部 16 个 GPU / CPU 币种所涉算法

window.ALGO_GUIDES = {
  PearlHash: {
    name: "PearlHash (NoisyGEMM · PoUW)",
    coins: "PRL",
    asic_level: "中（向 AI 专用芯片靠拢）",
    asic_cls: "amber",
    asic_why: "它不靠传统哈希抗 ASIC，而是直接做「AI 神经网络同款矩阵乘法（GEMM）」。传统 SHA256 ASIC 芯片完全算不了；但反过来，英伟达 H100/B200/RTX 50 这类带 Tensor Core 的现代 AI 加速卡就是它的“天然 ASIC”。PIP-3 硬分叉转向 FP8 后，算力会进一步向 Hopper/Blackwell 集中。",
    pseudo_code: `// PearlHash 简化逻辑（V3 INT7 -> PIP-3 V4 FP8）
loop nonce:
  A, B = 由区块头+nonce 生成的随机矩阵
  // 核心重活：稠密矩阵乘法（模仿大模型推理）
  C = GEMM(A, B)          // 旧: INT7xINT7->INT32 | 新: FP8xFP8->FP32
  C = add_noise(C, seed)  // 加入防作弊噪声形成可验证证书
  if verify_cert(C) && hash(C) < target:
    submit_block(C, nonce)`,
    tuning: "核心极重、显存极轻！① 锁低显存频率（如 RTX 30/40 系用工具锁到 810MHz）可大幅省电降温且几乎不掉算力；② 拉高核心频率并做曲线降压（Undervolt）；③ 功耗墙限制在 65%~80% 寻找最佳 TH/s/W 甜点。",
    factors: [
      "PIP-3 硬分叉白名单（决定 40/30/20/CMP 能否继续挖，权重最高）",
      "全网算力与云端 H100/B200 租卡套利涌入速度（214 天已涨 8.59x）",
      "币价波动与每日 ~95 万枚新币抛压（约 $150 万/天）",
      "核心能效比（W/TH）与本地阶梯电价"
    ]
  },

  Poseidon2: {
    name: "Poseidon2 (ZK 友好算术哈希)",
    coins: "QTC",
    asic_level: "中偏弱（未来易被 FPGA/ASIC 切入）",
    asic_cls: "amber",
    asic_why: "Poseidon2 是为零知识证明（ZK）设计的有限域代数哈希，运算结构非常规整、内存占用小。目前因 QTC 刚上线 3 个月体量小，还没有量产 ASIC；但一旦市值放大，FPGA 和专用 ASIC 理论上比 GPU 更容易提效。",
    pseudo_code: `// Poseidon2 简化逻辑（有限域置换状态）
state = [header_bytes, nonce, 0...]
for round in 1..R:
  // 非线性 S-box：x -> x^alpha (mod p)
  state = sbox(state, alpha=5)
  // 线性 MDS 矩阵混合
  state = mds_mix(state)
if state[0] < target:
  submit_block(nonce)`,
    tuning: "偏向核心算力与整数/模乘吞吐，对显存带宽需求较低。① 适当压低显存频率省电；② 适度超核心 + 降压限制功耗墙；③ 关注矿工软件（如新内核）迭代带来的算力暴涨。",
    factors: [
      "极小流通盘（~$10M）的剧烈币价波动（年化波动率 217%）",
      "PRL 分叉后老卡涌入导致的算力骤增稀释",
      "新矿工软件/FPGA 出现引发的算力突跃",
      "薄订单簿带来的卖出滑点"
    ]
  },

  RandomX: {
    name: "RandomX (动态虚拟机 · CPU 专属)",
    coins: "XMR, SAL, XTM_RX, ZEPH",
    asic_level: "极强（公认最强抗 ASIC 算法）",
    asic_cls: "green",
    asic_why: "每次挖矿都在 CPU 里临时随机生成一段全新的 x86 机器码程序，并频繁随机读写 2MB 的 L3/Scratchpad 缓存和 2GB 数据集。想要做出比通用 CPU 更快又便宜的 ASIC，成本几乎等同于重新设计一颗现代顶级 x86 CPU，因此从 2019 年至今 7 年无人攻破。",
    pseudo_code: `// RandomX 简化逻辑（每个哈希动态执行随机程序）
dataset = init_2GB_from_seed(key_block)
scratchpad = 2MB_L3_cache
program = generate_random_x86_vm(header, nonce)
for iter in 1..8:
  // 包含随机整数、浮点舍入、分支跳转、AES
  exec_vm(program, scratchpad, dataset)
  scratchpad = aes_mix(scratchpad)
if blake2b(scratchpad) < target:
  submit_block(nonce)`,
    tuning: "① 内存必须插满双通道（EPYC 必须 8/12 通道），单条暴跌 30%~70%；② 压低内存延迟（DDR4-3600 CL16/FCLK 1800 或 DDR5-6000 CL30）；③ 必开 Huge Pages（+20~30%）与 MSR Mod（+5~15%）；④ AMD 开 PBO + Curve Optimizer 负压（-15~-30）限 PPT，严控线程 ≤ L3_MB ÷ 2。",
    factors: [
      "内存通道数与 CL 延迟（往往比 CPU 主频影响更大）",
      "L3 缓存大小（每线程至少需要 2MB 缓存）",
      "币价与监管政策（XMR 虽稳但受 CEX 下架影响）",
      "本地电价（普通 PC CPU 净利薄，阶梯三档易倒贴）"
    ]
  },

  KawPow: {
    name: "KawPow (ProgPoW 变种)",
    coins: "RVN, XNA, QUAI_KAWPOW",
    asic_level: "强（动态随机数学序列）",
    asic_cls: "green",
    asic_why: "基于 ProgPoW，每 10 个区块随机更换一次数学运算序列（加/乘/位运算/随机访存），同时依赖数 GB 显存 DAG。这让固定流水线的 ASIC 芯片难以高效固化，迫使矿机必须拥有通用 GPU 级别的 ALU 和高带宽显存。",
    pseudo_code: `// KawPow 简化逻辑（每期动态切换随机内核）
dag = load_vram_DAG(epoch)   // 数 GB 显存占用
mix = keccak(header, nonce)
for i in 1..64:
  // 每期重新生成的随机算子序列
  addr = random_index(mix)
  mix = random_math_ops(mix, dag[addr])
if keccak(header, mix) < target:
  submit_block(nonce)`,
    tuning: "典型“电老虎”，核心与显存同时满载发热极高！① 核心小幅降频/锁电压防撞温度墙；② 显存频率适当拉高；③ 务必关注显存结温（GDDR6X 压在 90°C 以下），加强机箱风道；中国居民三档电价下极易亏电费。",
    factors: [
      "电价高度敏感（同收益下耗电是 PRL/ERG 的 1.3~1.8 倍）",
      "币种流动性与下架风险（RVN 已跌至 $0.0006 附近）",
      "减半与算力回流（过去一年 RVN 算力流失 92%）",
      "显存散热与长期稳定性"
    ]
  },

  Autolykos: {
    name: "Autolykos v2 (内存硬化表查找)",
    coins: "ERG",
    asic_level: "强（大显存带宽约束）",
    asic_cls: "green",
    asic_why: "矿工必须在显存中构建数 GB 的动态大表，并在计算过程中频繁随机读取不同表项。ASIC 要想提速，必须花大钱堆叠 HBM/GDDR 级别的高带宽显存，而消费级显卡恰恰已经把显存成本摊平了。",
    pseudo_code: `// Autolykos v2 简化逻辑（内存硬化）
N = table_size(height)   // 约 2.5GB+ 随高度增长
table = fill_hash_table(N)
for i in 1..k:
  idx = gen_index(header, nonce, i) % N
  sum += table[idx]
if blake2b(sum) < target:
  submit_block(nonce)`,
    tuning: "典型“吃显存、省核心、超凉快”算法！① 大幅压低核心频率与功耗墙（降到 55%~70% TDP）；② 尽量拉高显存频率（GDDR6/6X）；③ 噪音与温度极低，夏天非常友好。",
    factors: [
      "显存带宽（决定算力上限）",
      "ERG 币价与低流动性（市值 ~$12M，全年算力流失 84%）",
      "EIP-27 平滑排放曲线",
      "PRL 分叉后算力是否大批回流"
    ]
  },

  Octopus: {
    name: "Octopus (树图内存硬化哈希)",
    coins: "CFX",
    asic_level: "中偏强（大显存高带宽）",
    asic_cls: "green",
    asic_why: "要求在显存中维护超过 4GB~6GB 的动态 DAG 矩阵，并进行大量高带宽随机访存。高昂的显存封装成本让专用 ASIC 性价比不高，目前仍由大显存 GPU 主导。",
    pseudo_code: `// Octopus 简化逻辑
dag = build_vram_DAG(epoch)
state = shake256(header, nonce)
for step in 1..M:
  row = dag[state % len(dag)]
  state = matrix_xor_mix(state, row)
if sha3(state) < target:
  submit_block(nonce)`,
    tuning: "对核心频率与显存频率都敏感，但功耗不低。① 锁核心频率（避免无效高电压）+ 超显存频率；② 功耗墙限制在 75%~85%；③ 保证机箱散热风道。",
    factors: [
      "CFX 币价与亚太政策叙事（GPU 币中流动性最好）",
      "全网算力极度敏感（一年来已缩至 0.10x，回流即稀释）",
      "核心 + 显存综合能效比",
      "PoW+PoS 混合机制下的出块份额"
    ]
  },

  Xelishashv3: {
    name: "XelisHash v3 (内存密集混算)",
    coins: "XEL",
    asic_level: "强（CPU/GPU 兼顾，高随机访存）",
    asic_cls: "green",
    asic_why: "结合多轮密码学哈希与内存随机置换读写，专门针对 FPGA 与 ASIC 做了访存延迟和分支复杂性障碍，因此 GPU 和高端 CPU 都能参与。",
    pseudo_code: `// XelisHash v3 简化逻辑
scratch = init_memory_buffer(header, nonce)
for r in 1..rounds:
  op = select_branch(scratch)
  scratch = apply_hash_and_shuffle(scratch, op)
if finalize_hash(scratch) < target:
  submit_block(nonce)`,
    tuning: "GPU 侧：核心降压微超 + 适度显存优化，压低功耗墙；CPU 侧：开启 Huge Pages + 保证双通道高频低延迟内存，确保散热不降频。",
    factors: [
      "极小市值风险（仅 ~$79 万美元，极易砸盘）",
      "年化波动率高达 241%，订单簿极薄",
      "算法频繁迭代（v1→v2→v3）需要及时更新矿工软件",
      "算力流失 91% 后面临的潜在回流踩踏"
    ]
  },

  Cuckaroo29: {
    name: "Cuckaroo29 (图论寻找 29 环)",
    coins: "XTM_C29",
    asic_level: "中偏强（大显存图遍历）",
    asic_cls: "amber",
    asic_why: "本质是在一张超大二分图里寻找长度为 42 的环（Cuckoo Cycle 变种）。需要大块显存存储边表和极高随机访问带宽，对固定电路 ASIC 极不友好；但历史上也出现过专攻 Cuckoo 系列的定制矿机。",
    pseudo_code: `// Cuckaroo29 简化逻辑（找 42 元环）
edges = siphash_generate_edges(header, nonce, 2^29)
edges = lean_or_mean_trim(edges)  // 多轮修剪度数为1的节点（吃显存）
cycle = find_cycle(edges, len=42)
if cycle && hash(cycle) < target:
  submit_block(nonce, cycle)`,
    tuning: "显存容量（通常需 ≥6GB~8GB）与显存带宽是关键！① 适当超显存；② 核心降压控温，适度降低功耗上限；③ 注意 Tari 矿工软件版本更新。",
    factors: [
      "XTM 30% 预挖解锁抛压与 267% 恐怖波动率",
      "距高点已回撤 99.5%，卖压极重",
      "显存容量/带宽门槛",
      "多算法并存（与 SHA3x / RandomX 分流总排放）"
    ]
  },

  NexaPow: {
    name: "NexaPow (Schnorr + 矩阵算术)",
    coins: "NEXA",
    asic_level: "中（针对 FPGA/ASIC 优化有限）",
    asic_cls: "amber",
    asic_why: "在哈希基础上加入椭圆曲线签名验证（Schnorr）和大数模乘/LUT 查找，增加了 ASIC 设计复杂度；但相比 RandomX/KawPow，抗 ASIC 护城河偏中等。",
    pseudo_code: `// NexaPow 简化逻辑
k = hash(header, nonce)
sig = schnorr_sign(k)        // 椭圆曲线签名运算
mix = lut_mix(sig, header)   // 大表随机查找混合
if sha256(mix) < target:
  submit_block(nonce)`,
    tuning: "核心算力权重极高，显存几乎闲置！① 可把显存频率锁到最低（如 810MHz）省下大量电费；② 拉高核心频率并做曲线降压；③ 功耗与温度控制极佳。",
    factors: [
      "市值仅 ~$235 万，日成交深度偏弱",
      "4 年减半周期与长期需求疲软",
      "核心能效比（MH/s/W）",
      "电价与出金滑点"
    ]
  },

  Ethash: {
    name: "Ethash (经典 DAG 哈希)",
    coins: "ETHW",
    asic_level: "已被 ASIC 攻破",
    asic_cls: "red",
    asic_why: "Ethash 当年确实靠 >4GB DAG 抗了几年 ASIC，但随着以太坊体量膨胀到几千亿美元，蚂蚁 E9、芯动 A10/A11 等高性价比 Ethash ASIC 早已量产铺满全网。如今普通显卡在 Ethash 上早已完全打不过 ASIC。",
    pseudo_code: `// Ethash 简化逻辑（经典 DAG 随机读取）
dag = load_vram_DAG(epoch)   // >5GB 显存
mix = keccak512(header, nonce)
for i in 1..64:
  idx = fnv(i ^ mix[0], mix[i%w]) % len(dag)
  mix = fnv(mix, dag[idx])
if keccak256(header, mix) < target:
  submit_block(nonce)`,
    tuning: "如果仍用老显卡测试：大幅降核心 + 拉满显存 + 压功耗墙（典型省电调法）。但现实中完全不建议用 GPU 挖 ETHW，几乎必亏电费。",
    factors: [
      "专业 Ethash ASIC 的算力碾压（GPU 无优势）",
      "ETHW 合并后生态空心化，已从 $141 跌至 $0.13 (-99.9%)",
      "无减半机制，长期线性通胀",
      "极低电价门槛（>¥0.2/度几乎全亏）"
    ]
  },

  IronFish: {
    name: "IronFish (Blake3 变种)",
    coins: "IRON",
    asic_level: "弱（易被 FPGA/ASIC 侵蚀）",
    asic_cls: "red",
    asic_why: "Blake3 本质是追求极致速度的纯树形哈希函数，几乎不吃内存带宽，非常适合 FPGA 和专用 ASIC 硬件流水线实现。显卡在纯快哈希算法上长期缺乏护城河。",
    pseudo_code: `// IronFish (Blake3) 简化逻辑
// 几乎纯算术位运算，无大内存依赖
hash_out = blake3_compress(header, nonce)
if hash_out < target:
  submit_block(nonce)`,
    tuning: "纯核心算力型！锁低显存省电，降压微超核心。不过更重要的是：别被某些榜单的高收益假象骗了——IRON 市值已跌破 20 万美元。",
    factors: [
      "流动性归零风险（市值 ~$19.6 万，纸面收益难变现）",
      "FPGA/ASIC 潜在碾压",
      "纯核心功耗比",
      "交易所下架与滑点"
    ]
  }
};
