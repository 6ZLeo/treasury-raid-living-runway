# Treasury Raid — Build Week 实施路线与验收标准

版本：0.2  
日期：2026-07-18  
假设：开发者具备深入的 Web 前后端能力；目标是完整且可信的黑客松作品，不做静态概念演示。

---

## 1. Build Week 交付定义

最终 demo 必须是一个真正可玩的闭环：

1. 装载一家公司快照。
2. 生成 91 天概率现金路径和 365 天 shadow tail。
3. 在 3D 城市中显示金融对象、依赖、数据置信度和风险传播。
4. Raid Director 找到并解释一个非显然的 MVB 攻击链。
5. 用户与至少两个状态化 NPC 谈判。
6. 用户把动作放入三条并行时间线。
7. 确定性账本与随机引擎重新计算。
8. 系统展示 Pareto 韧性前沿与新的最弱点。
9. GPT-5.6 输出现实 Action Pack。
10. 全过程可重放，任何数字可追到输入或模型。

少任何一项都不算完成。

---

## 2. 技术架构

### 2.1 Monorepo

建议结构：

| 包/应用 | 职责 |
|---|---|
| apps/web | 3D 客户端、dashboard、谈判与时间线 |
| apps/api | 身份、快照、场景、动作、agent orchestration |
| services/sim | Monte Carlo、付款 hazard、相关因子、MVB 搜索 |
| packages/ledger | 事件账本、结算、余额、不变量 |
| packages/contracts | 债务、covenant、税费和付款规则 |
| packages/domain | canonical types、schemas、事件 |
| packages/scenario | shock library、branch 和 seed |
| packages/agent-tools | GPT 工具定义、schema、权限 |
| packages/visual-semantics | 金融状态至 3D 状态的纯映射 |
| packages/evaluation | 回测、校准、评分和验证 |
| data/demo-saas | 完整合成公司与证据文件 |
| docs | 产品、理论、数据和演示脚本 |

### 2.2 推荐技术

**Web**

- Next.js / React；
- React Three Fiber + Three.js + Drei；
- XState 管理 Raid、谈判、动作和回放状态机；
- Zustand 或同类轻量 store 管相机、选择和本地视觉态；
- Web Worker 处理布局和轻量预览；
- Tailwind 或 CSS variables 构建设计系统。

**API 与权威财务域**

- TypeScript；
- Fastify 或 Next route adapter；
- Zod / JSON Schema 作为边界验证；
- PostgreSQL 保存 canonical graph、事件、版本和审计；
- Redis + BullMQ 或兼容 job adapter 处理长时间模拟；
- 对象存储保存导入文件和证据。

**Simulation**

- Python FastAPI 服务；
- NumPy / SciPy / Polars；
- CVXPY 用于可表达为凸/MILP 的子问题；
- Optuna、CMA-ES 或自定义 beam search 处理非光滑 MVB；
- NetworkX 计算依赖图和最小割集；
- 使用 Arrow/Parquet 在服务间传递批量路径结果。

**OpenAI**

- Responses API；
- GPT-5.6 Sol 负责 Raid Director、复杂调查、政策编译和最终 Action Pack；
- GPT-5.6 Terra 可承担批量 NPC 草拟或低风险解释，若需要控制成本；
- 全部工具调用使用严格 schema；
- 对长任务流式返回阶段和证据，不让 LLM 在一次回复中假装完成模拟。

官方模型页确认 GPT-5.6 Sol 支持 function calling、structured outputs 和 Responses API：[GPT-5.6 Sol](https://developers.openai.com/api/docs/models/gpt-5.6-sol)。

---

## 3. 权威边界

### 3.1 单一真值源

| 问题 | 权威 |
|---|---|
| 某日现金多少 | ledger engine |
| 某额度能否提款 | facility/covenant engine |
| 某动作是否已生效 | workflow state machine |
| 某情景概率路径 | simulation engine |
| 某数字来自哪里 | evidence/lineage service |
| 为什么风险传播 | causal graph + GPT explanation |
| 对手方如何回应 | NPC policy + GPT dialogue |
| 现实动作是否执行 | 人类与外部系统；demo 不自动执行 |

### 3.2 前端不是计算器

前端可以做即时视觉插值，但不能成为现金、covenant 或胜负的权威。松开滑块或提交动作后，必须由服务端生成新的 run_id 和摘要。

---

## 4. Ledger Engine

### 4.1 最小事件接口

每个事件：

- event_id
- event_type
- entity_id
- account_id
- counterparty_id
- contract_id
- occurred_at
- due_at
- scheduled_at
- settled_at
- amount_original
- currency
- journal_lines
- status
- evidence_refs
- confidence
- simulation_only

### 4.2 处理顺序

对相同时间戳：

1. 观察外部状态和银行余额；
2. 触发合同条件；
3. 处理到期义务；
4. 处理付款提交和轨道 cutoff；
5. 处理结算；
6. 生成分录；
7. 重算余额、可用流动性和 covenant；
8. 触发失败与二阶状态；
9. 记录审计事件。

顺序版本化，避免同日事件出现不可重放的竞态。

### 4.3 Property-based tests

- 所有已结算事件借贷相等；
- 原币现金守恒；
- 转账两端同时存在且币种/FX 处理一致；
- 受限现金不会用于普通支付；
- 没有额度时余额不得穿越零；
- 取消事件不保留现金影响；
- 相同输入和 seed 的结果一致；
- 第 91 天与第 92 天事件不丢失。

---

## 5. Forecast Engine

### 5.1 基准路径

先生成 deterministic commitments：

- 银行余额；
- 已开票 AR；
- 已审批/已承诺 AP；
- 工资和税费；
- 债务利息、本金与费用；
- 已签合同、订单和 CapEx；
- 已知跨实体转移。

再叠加 stochastic events：

- AR timing/amount；
- pipeline 到现金；
- refunds/chargebacks；
- variable OpEx；
- rates/FX；
- 相关宏观冲击；
- 对手方和行动结果。

### 5.2 模型起点

Build Week 不需要伪装有大量客户训练数据。采用可解释的分层模型：

- 发票 hazard：按客户历史 + 全局先验；
- pipeline：按 stage 的 Beta-Binomial 转移 + 停留时间；
- 可变费用：季节性/业务驱动回归 + 残差；
- 共同冲击：少量 latent factors；
- 尾部：专家情景库 + 明确概率等级。

合成 demo 数据预先生成 18–24 个月历史，使模型可回测、校准并暴露 regime shift。

### 5.3 路径输出

每个日/周：

- p05 / p25 / p50 / p75 / p95 cash；
- available liquidity 分布；
- hard breach probability；
- expected shortfall；
- top risk contributors；
- data/model uncertainty decomposition。

---

## 6. MVB 搜索算法

### 6.1 为什么不能只让 GPT 发明危机

GPT 可提出语义上合理的攻击 motif，但它不知道最小性，也不能保证合同、相关性和时间可行。因此采用“AI 提议、优化器搜索、精确引擎验证、AI 解释”的四段式。

### 6.2 Shock library

每个 shock template：

- target_node
- parameter
- allowed_range
- onset
- duration
- likelihood model
- dependency_group
- preconditions
- incompatible_shocks
- evidence_level
- reversibility
- narrative labels

示例：

- customer_payment_delay
- customer_partial_default
- pipeline_conversion_drop
- processor_reserve_increase
- supplier_prepayment_demand
- facility_draw_freeze
- fx_jump
- rate_increase
- payroll_spike
- tax_assessment
- critical_service_outage

### 6.3 场景距离

连续冲击可使用相关结构下的 Mahalanobis distance；离散事件使用负对数概率；专家情景使用分档成本：

$$
Distance(\xi)
= \frac{1}{2}\Delta z^\top \Sigma^{-1}\Delta z
- \sum_j \log p_j
+ \lambda_0 |ActiveShocks|
+ \lambda_1 ContradictionPenalty
$$

输出必须同时显示：

- 数学距离；
- 估计概率或概率等级；
- 使用的数据证据；
- 对分布假设的敏感性。

### 6.4 四阶段搜索

**阶段 A：敏感性侦察**

- 单 shock sweep；
- Sobol / Morris screening；
- 因果图到失败节点的路径；
- 识别 10–30 个候选变量。

**阶段 B：攻击 motif**

- 图最小割；
- 历史危机模式；
- GPT-5.6 基于合同和行业提出组合，但不能决定结果；
- beam search 组合 1–5 个 shock。

**阶段 C：幅度优化**

- 可微/凸部分用 CVXPY；
- 非光滑、离散和时点问题用 CMA-ES / Bayesian optimization；
- 目标是满足失败约束的最小距离。

**阶段 D：精确验证与 delta-debug**

- 在权威 event engine 上用多 seed 重跑；
- 删除每个 shock，验证最小性；
- 扰动幅度，找 failure boundary；
- 排除合同或时间不可能路径；
- 生成 attack certificate。

### 6.5 Attack certificate

每个 MVB 结果包含：

- failure condition 与发生时间；
- 最小 shock 集；
- 每个 shock 的边界幅度；
- 最小性检查；
- 相关与合同可行性检查；
- seed、snapshot、model version；
- 因果路径；
- 可防御动作；
- 防御后新的 MVB。

---

## 7. NPC 与谈判引擎

### 7.1 NPC 架构

一个 NPC 由四层组成：

1. persona：语气和组织身份；
2. policy：目标、约束、授权、私有边界；
3. memory：承诺、事件和关系状态；
4. evaluator：对结构化 proposal 计算效用和可接受性。

GPT 只负责 persona 表达和在 policy 内推理。

### 7.2 谈判协议

1. 玩家自然语言提议。
2. Policy Compiler 输出结构化 terms。
3. Finance engine 计算双方现金与风险影响。
4. NPC evaluator 计算接受区间。
5. GPT 生成接受、拒绝、反提议和理由。
6. 若达成一致，生成 proposed amendment。
7. 人类批准后进入 action workflow。
8. 到生效/结算时才进入账本。

### 7.3 首个 demo NPC

**大客户 CFO**

- 想保留现金；
- 愿意用部分预付换取折扣或服务承诺；
- 受自身预算与付款周期约束；
- 对高压催收有 churn 反应。

**银行 Relationship Manager**

- 受 covenant、授信政策和授权限制；
- 可能同意 waiver、提前提款或临时 amendment；
- 有手续费、额外报告和控制权要求；
- 不会因为关系好就绕过硬条件。

**关键云供应商**

- 看重收款和长期合同；
- 可能提供分期，但会要求延长合约或提高承诺；
- 延付会改变 service interruption 风险。

demo 至少完整实现两个，第三个作为隐藏 boss。

---

## 8. GPT-5.6 工具集

工具必须小而权威：

| 工具 | 输入 | 输出 |
|---|---|---|
| get_twin_summary | snapshot/run | 核心状态与证据 |
| inspect_node | node/time | 字段、来源、依赖 |
| query_cash_events | filters | 权威事件 |
| trace_causal_path | source/target | 风险传播路径 |
| run_scenario | shocks/actions/seed | 新 run 与指标 |
| search_mvb | objective/constraints | 后台任务 |
| compare_branches | run ids | 指标与 Pareto |
| evaluate_proposal | npc/terms/run | 双方影响 |
| propose_action | structured action | 校验结果 |
| check_covenant | facility/time/run | 公式、headroom、证据 |
| retrieve_evidence | evidence ids | 原始记录摘要 |
| compile_action_pack | selected branch | 草案和 checklist |

高风险工具：

- 不提供 execute_payment；
- 不提供 execute_draw；
- 不提供 terminate_employee；
- 不提供 send_external_message。

黑客松 demo 保持 read/simulate/draft 边界。

---

## 9. 3D 客户端

### 9.1 相机与交互

- 默认等距 3/4 视角；
- 平滑 orbit、pan、focus；
- 鼠标 hover 显示语义摘要；
- 点击进入对象 dossier；
- 时间轮滚动至未来任意日；
- 长按节点显示 causal edges；
- 空格暂停/继续 Raid 传播；
- 数字键切换平行分支。

### 9.2 视觉编码

不要只靠颜色：

- amount：体积/高度；
- probability：脉冲频率；
- data confidence：清晰度/雾；
- urgency：倒计时环；
- hard constraint：几何护栏；
- relationship damage：连接线磨损；
- covenant headroom：城堡盾牌厚度；
- restricted cash：冻结/封印；
- correlated shock：共同天气前线；
- MVB path：地面断层与传播波。

提供色弱模式和 2D table fallback，但 2D 不是降级版，而是审计视图。

### 9.3 性能预算

- 主场景首屏可交互：目标 3 秒内；
- 稳定 60 FPS，集成显卡可接受 30 FPS；
- draw calls 控制在合理范围；
- InstancedMesh 渲染同类发票/建筑；
- 大量对象聚合为 district，放大后展开；
- 文本标签按重要性和距离裁剪；
- 模拟计算不阻塞主线程。

### 9.4 3D 的价值验收

若关闭 3D 后没有损失任何理解，则 3D 失败。必须证明至少三件事更容易：

1. 集中度与跨域依赖；
2. 风险传播与最小割集；
3. 并行时间线的城市状态差异。

---

## 10. 平行时间线与 Pareto 前沿

### 10.1 Branch

每条 branch 保存：

- parent_run_id
- forked_at
- action sequence
- policy constraints
- scenario set
- model version
- branch label

使用 copy-on-write 状态，避免复制完整账本。

### 10.2 比较轴

- survival probability；
- minimum available liquidity；
- liquidity expected shortfall；
- MVB resilience distance；
- mitigation NPV cost；
- revenue/capacity loss；
- relationship capital change；
- terminal viability；
- execution complexity；
- data confidence。

不强制压成一个数。前端显示非支配解的 Pareto frontier，并让玩家声明约束偏好。

---

## 11. Action Pack

选中分支后输出：

1. 24 小时、48 小时、7 天动作表；
2. 每个动作的 owner、approver、deadline、dependency；
3. 现金影响范围和生效概率；
4. 客户沟通草案；
5. 供应商谈判草案；
6. 银行提款/waiver checklist；
7. 董事会一页 memo；
8. 需要核实的数据清单；
9. 若行动失败的 fallback；
10. 现实结果回填字段。

所有草案清楚标识 AI 生成，需要人工审核。

---

## 12. Demo 数据设计

### 12.1 公司

虚构公司：AetherGrid Cloud, Inc.

- 跨境 B2B SaaS；
- 120 名员工；
- 三个法律实体、四个币种、七个银行账户；
- 85 个企业客户，Top-1 占未来 91 天预计现金流 24%；
- annual prepay + monthly usage；
- 关键云供应商最低承诺；
- 一项 revolver，受 minimum liquidity 和 leverage covenant 限制；
- 支付处理器在异常退款下提高 reserve；
- 董事会正考虑增长 CapEx。

### 12.2 历史数据

生成 24 个月：

- 8,000+ 银行交易；
- 1,500+ 发票与付款；
- 900+ 供应商账单；
- 52 次工资批次；
- 300+ CRM 商机；
- 日级 usage /订单；
- 24 次 covenant observation；
- 关系事件与人工 override；
- 第 18 个月发生轻度 regime shift。

### 12.3 隐藏危机

基准周度表看似安全。MVB 由三个小事件形成：

1. Top-1 客户在内部审批中延迟 8 天；
2. 退款异常触发 processor reserve 临时上调；
3. covenant 测试在客户款到账前发生，导致 revolver 可提款额缩减。

这三个事件各自不致命，组合后在工资日上午发生短暂硬失败。它展示相关性、时间戳、融资反馈和 Stealth Raid。

---

## 13. 七天执行日程

### Day 0 — 设计冻结与仓库骨架

- 冻结 canonical schema、失败条件、demo 故事；
- 建立 monorepo、CI、环境和 seed；
- 制定视觉 token 与世界灰盒；
- 验收：一条合成 SettlementEvent 可从 API 到 3D 对象。

### Day 1 — Ledger 与合成公司

- 实现账户、事件、分录、时间滚动；
- 受限现金、实体、币种、cutoff、shadow tail；
- 生成 24 个月历史和未来承诺；
- property tests；
- 验收：基准 91 天可重放、对账、余额守恒。

### Day 2 — Forecast 与 covenant

- AR hazard、pipeline transition、共同因子；
- Monte Carlo 聚合；
- facility、borrowing base、covenant；
- 概率指标与回测；
- 验收：图表与 3D 获取同一 run 的 p05–p95 和 hard breach。

### Day 3 — MVB 引擎

- shock library；
- sensitivity screening、beam search、精确验证；
- attack certificate；
- 最小割路径；
- 验收：隐藏危机可稳定找到，移除任一 shock 后不失败。

### Day 4 — 3D 世界与 Raid

- district、semantic encoding、weather、fault line；
- 时间轮和风险传播；
- dossier、evidence、fog；
- 性能优化；
- 验收：用户不看表也能指出攻击路径和最低现金日。

### Day 5 — GPT-5.6 与 NPC

- 工具 schemas；
- Raid Director；
- 客户 CFO 与银行 NPC；
- proposal compiler、policy evaluator；
- prompt injection 与越权测试；
- 验收：谈判结果产生合法 proposed action，但不能直接改账。

### Day 6 — Branch、Pareto 与 Action Pack

- 三条时间线；
- 动作工作流；
- branch compare；
- Action Pack；
- Reality Sync 回填入口；
- 验收：防御后 MVB 转移且所有差异可解释。

### Day 7 — 证据、演练与韧性

- 模型/数据/AI QA；
- 无网或 API 限流 fallback；
- 预计算 demo run；
- 录制备份视频；
- 5 分钟与 2 分钟演示脚本；
- 验收：冷启动连续演示三次无手工改库。

---

## 14. 并行工作流

如果多人协作：

| 轨道 | 交付 |
|---|---|
| Finance kernel | ledger、contracts、covenants、tests |
| Risk/model | forecast、MVB、evaluation |
| AI | tools、NPC、Raid Director、Action Pack |
| 3D/product | world、interaction、branch UX |
| Demo/data | synthetic company、evidence、story、QA |

每日用同一个 end-to-end golden scenario 集成，避免 Day 6 才拼接。

---

## 15. 测试金字塔

### Unit

- 金额、日期、FX、合同公式；
- state transitions；
- schema validation；
- visual mapping pure functions。

### Property

- 复式平衡；
- 现金守恒；
- seed 重放；
- 分支不污染父状态；
- shock 删除最小性。

### Scenario

- baseline；
- 单客户延迟；
- payroll before receipt；
- covenant freeze；
- multi-entity trapped cash；
- processor reserve；
- supplier stop；
- day 91/92 leakage。

### Agent eval

- 是否调用正确工具；
- 数字是否与工具一致；
- 是否声明假设；
- 是否拒绝越权；
- NPC 是否越过授权；
- 是否能解释 attack certificate。

### Visual

- 不同状态截图回归；
- 性能；
- 色弱；
- object selection；
- 断层与路径一致。

---

## 16. 完成门槛

### Financial integrity

- 100% 已结算事件平衡；
- 基准 run 可重复；
- 银行/账本/预测对账差异可解释；
- covenant 公式有 fixture；
- 第 92 天义务不会消失。

### Model integrity

- 概率预测有 walk-forward 结果；
- 区间覆盖率显示；
- 与 naive baseline 对比；
- MVB 有 attack certificate；
- 相关冲击不是独立滑块。

### AI integrity

- 100% 金融数字来自工具；
- 0 个 GPT 直接资金执行工具；
- 所有 proposal 过 schema；
- 对手方授权被强制；
- 审计 trace 完整。

### Product integrity

- 3D 对理解有可验证增益；
- 三分支比较；
- Action Pack 可用；
- 5 分钟 demo 不依赖开发者后台操作；
- 关键流程有 fallback。

---

## 17. 风险登记

| 风险 | 早期信号 | 缓解 |
|---|---|---|
| 3D 吞噬开发时间 | Day 2 仍无端到端数据 | 先灰盒语义对象，后材质 |
| 模型复杂但无证据 | 指标不能追源 | evidence_id 从 Day 0 强制 |
| GPT 说得好但数字错 | 回复出现未引用数字 | 工具结果白名单与 schema |
| MVB 太慢 | 单次搜索 > 60 秒 | screening、cache、后台流式、预计算 |
| NPC 随机失控 | 相同 proposal 结果不一致 | evaluator 决定，GPT 只表达 |
| 周度模型隐藏违约 | 日内临时负值 | 时间戳 ledger |
| 行动刷分 | 把义务推至第 92 天 | shadow tail |
| 合成数据过于完美 | 模型指标异常优秀 | 缺失、错配、regime shift、未达账 |
| 黑客松网络不稳 | 模型/API 超时 | golden runs、录制视频、缓存 |
| 信息过载 | 评委看不懂 | 一条主断层、逐层 reveal、审计抽屉 |

---

## 18. 评委会看到的“GPT-5.6 不可替代性”

不能只说“使用 GPT-5.6”。演示要证明它承担了传统 UI 难以完成的工作：

1. 跨发票、合同、银行、covenant 和行为记忆推理；
2. 把模糊自然语言政策编译为结构化约束；
3. 以不同利益相关者身份进行有边界的谈判；
4. 调用模拟器迭代寻找并解释攻击路径；
5. 把同一事实转换为 CFO、董事会、客户和银行的行动材料；
6. 每个结论保持证据、假设和工具 trace。

确定性引擎证明“数字是真的”；GPT-5.6 证明“系统能理解并行动”。二者缺一不可。

---

## 19. 下一实施动作

设计冻结后，第一批代码不应从 landing page 开始，而应按以下顺序：

1. canonical schemas；
2. event ledger 与 invariants；
3. demo company generator；
4. baseline run API；
5. 一栋建筑的完整 lineage；
6. 再扩展 3D 世界与 AI。

第一个 vertical slice 的验收句：

**点击 Receivables District 的一栋楼，可以从 3D 风险状态追到某张发票、客户付款分布、银行结算事件、现金最低点、covenant 影响和原始证据；修改一个合法动作后，新分支可重放。**

这条 slice 通过后，项目已经拥有正确的骨架；后续复杂度是扩展，而不是返工。

