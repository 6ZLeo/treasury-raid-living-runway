# Treasury Raid: The Living Runway

## 可玩的 91 天公司流动性数字孪生——完整金融与系统设计

版本：0.2  
日期：2026-07-18  
状态：Build Week 选题深化与可实施设计

---

## 0. 决策摘要

### 0.1 对“因子是否足够全面、真实”的直接回答

此前版本不够。它能表现“未来 13 周现金进出”，但还不能称为可信的公司金融数字孪生，因为它缺少七类决定真实性的结构：

1. 收入、订单、交付、开票、收款之间的因果链，而不只是把收入当现金。
2. 现金、受限现金、授信额度、借款基数、covenant 与真实可用流动性的区别。
3. AR、AP、库存、预付款、递延收入、税费、退款、拒付等营运资本状态。
4. 融资、客户、供应商和内部管理者在压力下的状态依赖反应。
5. 相关冲击、传染、尾部事件和二阶反馈，而不是独立滑块。
6. 数据来源、时效、对账、假设责任人与模型不确定性。
7. 预测兑现后的校准和政策学习闭环。

本版将这些缺口补齐为一个 18 域、100+ 原子字段、5 类随机过程、6 类硬失败条件的模型。它仍不能宣称对所有行业天然完备；真正专业的做法是建立稳定的通用核心，再加载 SaaS、零售、制造、项目制服务和平台型业务的行业包。

### 0.2 对“是否有公司金融理论支撑”的直接回答

有，而且每个关键机制都必须能指向一个理论支点：

| 游戏/产品机制 | 理论或实务支点 | 在模型中的落实 |
|---|---|---|
| 现金缓冲与上下控制边界 | Miller–Orr 随机现金管理 | 动态最低现金、目标现金、过剩现金边界 |
| 13 周直接现金流 | Treasury direct cash forecasting | 已知承诺逐笔落到结算事件，不从利润机械推现金 |
| AR/AP/库存联动 | Cash Conversion Cycle；营运资本价值权衡 | DSO、DPO、DIO 是结果变量，底层由发票、库存与条款生成 |
| 预防性现金 | Opler 等的公司现金持有理论 | 增长、波动、外部融资摩擦改变缓冲需求 |
| 信用额度不是现金 | Sufi 的银行授信研究 | 可提款额随 covenant、现金流、借款基数和银行状态变化 |
| 延付供应商有代价 | Trade credit 理论与证据 | 现金改善同时改变折扣、信任、供货概率和未来条款 |
| 保留融资选择权 | 金融弹性与动态融资理论 | 对融资成本、资产可逆性、增长机会和期限结构建模 |
| MVB 最小可行破产 | Reverse stress testing | 从失败状态反推最小、最可信冲击组合 |
| 动态困境概率 | Hazard-based distress models | 不直接套用静态 Z-score；作为低频先验与交叉检查 |
| 概率预测胜负 | Proper scoring rules | CRPS、Brier、区间覆盖率；禁止靠虚假宽区间取巧 |
| 第 91 天不能“藏雷” | Going-concern assessment | 365 天影子尾部、终端承诺与持续经营可行性约束 |

### 0.3 产品创新判断

“13 周现金流预测”本身原创性很低；已有产品可以做模板、同步、场景和 AI 建议。3D 也不能自动带来原创性。把本项目原创性推到 9.5+ 的关键，是让五个此前割裂的系统形成一个闭环：

1. **Executable Liquidity Twin**：每个财务对象都是可追踪、可执行、可回放的状态对象。
2. **Minimum Viable Bankruptcy**：AI 不只预测坏结果，而是在可行域内寻找最小破产攻击面。
3. **Counterparty Theory-of-Mind**：客户、供应商、银行和员工有记忆、约束、效用和响应策略。
4. **Causal Fog of War**：不确定性被放到每个节点上；数据越差，城市越模糊，玩家可投资于信息。
5. **Action Compiler + Reality Sync**：策略被编译成审批、沟通、付款和催收动作；实际结果回来后更新孪生。

这组组合机制目前可合理给出 9.6/10 的设计目标，但这不是法律意义上的“全球首创”保证。正式对外使用“完全原创”前仍应做商标、专利和产品级 prior-art 检索。

---

## 1. 行业需求不是假设

2025 年 AFP Treasury Benchmarking Survey 中，超过 60% 的受访者把现金或流动性预测列为最具挑战的任务。PwC 的 2025 Global Treasury Survey 则显示，不少大型企业仍手工收集和汇总预测数据，领先团队正在采用实时流动性工具、AI 增强预测和集中化支付。2026 年 ACT Cash Management Conference 的议程继续把 AI、现金可见性、FX、贸易融资与人类判断放在一起。这说明市场缺口不是“再做一个预测图”，而是把数据质量、情景推演、跨部门决策和行动执行联成一个可验证系统。

来源：

- [AFP 2025 Treasury Benchmarking Survey](https://www.afponline.org/training-resources/resources/survey-research-economic-data/Details/treasury-benchmarking)
- [PwC 2025 Global Treasury Survey](https://www.pwc.com/us/en/services/consulting/finance-accounting-transformation/library/2025-global-treasury-survey.html)
- [ACT Cash Management Conference 2026](https://www.treasurers.org/events/conferences/cash-management-conference-2026)
- [J.P. Morgan Treasury Outlook 2026](https://www.jpmorgan.com/insights/banking/emea-treasurers-outlook)

---

## 2. 产品定义与非目标

### 2.1 产品定义

Treasury Raid 是一个公司流动性决策模拟器。用户导入或生成一家公司的现金、发票、账单、工资、债务、税务、订单和交易对手信息。系统建立未来 91 天的可审计数字孪生，然后：

1. 生成基准概率预测；
2. 由 Raid Director 寻找最小失败路径；
3. 让用户在 3D 世界中调查、谈判和采取动作；
4. 在并行时间线中比较动作组合；
5. 输出现实世界 Action Pack；
6. 用后续实际结果回测模型和策略。

### 2.2 明确非目标

- 不是会计总账或 ERP 的替代品。
- 不是自动支付、自动借款或自动裁员系统。
- 不是把 GPT 生成的数字包装为财务预测。
- 不是对公司持续经营、信贷或破产作法律结论。
- 不是用单一“健康分”掩盖多目标权衡。
- 不是把第 92 天之后的义务移出画面就算胜利。

---

## 3. 世界观与 3D 语义

### 3.1 视觉方向

采用高级、克制的低多边形浮空城市：可探索性接近 Minecraft，但材质、光影、信息密度和交互接近专业设计工具。核心不是像素风，而是空间化因果关系。

### 3.2 每个视觉对象必须有金融含义

| 3D 对象 | 财务含义 | 状态表达 |
|---|---|---|
| Treasury Reservoir | 可自由支配现金 | 水位是现金；冻结水面是受限现金 |
| Receivables District | 客户、发票、收款路径 | 建筑高度为余额；颜色为逾期风险 |
| Payables Foundry | 供应商义务与生产依赖 | 炉温为关键性；裂纹为延付损伤 |
| Payroll Habitat | 员工与工资批次 | 能量条为下一工资日覆盖率 |
| Debt Citadel | 债务、授信与 covenant | 护盾为 headroom；闸门为提款条件 |
| Tax Temple | 税费和法定义务 | 红色倒计时不可随意延期 |
| Inventory Fields | 库存、在制品、补货 | 生长周期为周转和交付依赖 |
| Pipeline Port | 商机、订单和客户预付款 | 船只从商机到订单再到现金，不瞬移 |
| Intercompany Bridges | 跨实体资金通道 | 承重显示可转移额度和法律限制 |
| Payment Rails | 银行、支付处理器和结算路径 | 拥堵表现 cutoff、节假日和处理延迟 |
| Fog / opacity | 数据置信度 | 来源陈旧或未对账时世界变模糊 |
| Weather system | 宏观与行业共同因子 | 同时影响多个对象，表现相关冲击 |
| Cracks / fault lines | Liquidity Attack Surface | 由 MVB 识别的最小割集 |

### 3.3 四个核心游戏回路

**侦察回路**：查看异常 → 追溯来源 → 询问 NPC → 购买/补录信息 → 降低局部不确定性。

**攻防回路**：Raid Director 投放最小冲击链 → 城市出现传播 → 玩家配置动作 → 重新模拟。

**谈判回路**：与客户、供应商、银行、董事会谈判 → GPT 提取结构化条款 → 规则引擎验证 → 对手方策略接受、拒绝或反提议。

**学习回路**：实际数据回流 → 预测校准 → 对手方记忆更新 → 政策库形成“金融抗体”。

---

## 4. 时间、账本与不变量

### 4.1 时间不是 13 个周格

底层是未来 91 天的带时间戳事件队列。周只是董事会视图。

- 天 1–21：支付 cutoff、工资批次和大额结算可细化到时间窗。
- 天 22–91：保持逐日事件。
- 天 92–365：以周/月粒度形成 shadow tail，防止 horizon gaming。
- 银行工作日、当地节假日、时区和结算轨道参与日期滚动。

如果只按周汇总，周一工资与周五收款会被错误抵销，系统可能看不见周中违约。事件时间是金融真实性，而不是工程炫技。

### 4.2 复式记账约束

所有已发生和计划发生的财务事件都以平衡分录表示。预测事件可带概率，但一旦在某条模拟路径上发生，就必须平衡。

对实体 e、账户 b、币种 c 和时间 t：

$$
Cash_{e,b,c,t+1}
= Cash_{e,b,c,t}
+ SettledInflows_{e,b,c,t}
- SettledOutflows_{e,b,c,t}
+ Transfers_{e,b,c,t}
+ FinancingFlows_{e,b,c,t}
$$

基础不变量：

1. 每个已过账事件借贷平衡。
2. 银行余额、总账现金和未达账项可解释地对账。
3. 不允许无融资来源的负现金。
4. 原币现金与基准币估值分离，FX 变动不能凭空改变原币数量。
5. 受限现金不能用于普通义务。
6. 实体之间的现金不能在没有法律与通道许可时合并。
7. 同一现金流不能同时由发票和银行流水重复计算。

### 4.3 可用流动性不是“现金 + 全部额度”

$$
ReachableCash_t =
GrossBankCash_t
- RestrictedCash_t
- TrappedCash_t
$$

$$
AvailableLiquidity_t =
ReachableCash_t
+ \sum_f DrawableFacility_{f,t}
$$

$$
DiscretionaryHeadroom_t =
AvailableLiquidity_t
- OperatingMinimum_t
$$

其中：

$$
DrawableFacility_{f,t}
= \min(
CommittedLimit_f - Drawn_{f,t},
BorrowingBase_{f,t},
EntityTransferCapacity_{f,t}
)
\times Eligibility_{f,t}
$$

处理器 reserve 是尚未汇入银行的结算应收或单独的受限资产，不从 GrossBankCash 再扣一次；它通过收款事件的金额与 settlement lag 影响未来现金。Eligibility 取决于 covenant、违约事件、MAC 条款、借款通知期、银行操作日、抵押品状态和贷款人行为。在单条模拟路径中，Eligibility 是已实现的 0/1 状态；若提款条件存在不确定性，应跨路径采样，不能把“概率乘额度”伪装成当日可支付现金。Sufi 的研究表明，信用额度的可获得性与借款人现金流和 covenant 合规有关，因此模型不能把未提款额度当成无条件现金。[Bank Lines of Credit in Corporate Finance](https://academic.oup.com/rfs/article-abstract/22/3/1057/1578022)

---

## 5. 完整状态空间

孪生体在时间 t 的状态写作：

$$
S_t = \{
L_t, W_t, O_t, F_t, C_t, R_t, G_t, Q_t, M_t
\}
$$

- L：现金、账户、币种、实体与支付轨道。
- W：AR、AP、库存、预付、应计和递延项目。
- O：订单、交付、容量、人员、成本与业务连续性。
- F：债务、授信、covenant、抵押品与资本结构。
- C：合同、承诺、或有事项与法定义务。
- R：客户、供应商、银行、员工等关系状态。
- G：治理、审批、行动 lead time 与执行概率。
- Q：数据质量、来源、时间戳、对账和假设。
- M：宏观、行业、利率、FX、通胀与支付网络状态。

完整原子字段见数据字典。这里强调四个容易遗漏但必须存在的状态：

### 5.1 关系资本

供应商信任、客户合作意愿和银行容忍度不是一段 GPT 文本，而是有边界的状态变量：

$$
Trust_{p,t+1} =
clip(
Trust_{p,t}
+ PromiseKept
- PromiseBroken
- DelaySeverity
+ CommunicationQuality
+ Reciprocity
)
$$

信任不会直接决定财务结果，而是改变未来条款、供货概率、催收成功率和谈判接受概率。

### 5.2 信息状态

每个关键对象带：

- source_system
- source_record_id
- as_of_at
- reconciled_at
- confidence_distribution
- assumption_owner
- override_reason
- lineage

“不知道”必须作为模型状态存在。世界中的雾不表示随机美术效果，而表示数据缺失、陈旧或来源冲突。

### 5.3 决策与执行状态

动作不能点击即生效。每个动作有：

- 决策人和审批权限；
- 最早开始与最早生效时间；
- 前置条件；
- 执行成功概率；
- 可逆性；
- 一次性与持续成本；
- 对收入、容量、关系和 covenant 的副作用。

### 5.4 对手方策略状态

每个 NPC 有结构化 policy state：

- 目标：现金回收、供货连续、风险限制、关系维护等；
- 约束：合同、内部授权、监管、现金需求；
- 私有信息：玩家并非完全可见；
- 记忆：承诺履行、历史延付、沟通质量；
- 风险容忍和替代选项；
- 可接受条款边界。

GPT 负责自然语言交互和策略推理；最终条款由 schema 提取，金融引擎计算后果，策略判定器给出接受概率。这样 NPC 有人格，但不会随意改账。

---

## 6. 因果生成过程

### 6.1 从商业活动到现金的完整链条

$$
Demand
\rightarrow Pipeline
\rightarrow Order
\rightarrow CapacityReservation
\rightarrow Delivery
\rightarrow Invoice
\rightarrow Dispute/Acceptance
\rightarrow PaymentPromise
\rightarrow Settlement
\rightarrow Cash
$$

任何把 Revenue 直接映射成 Cash 的方案都不足以成为数字孪生。不同业务模式加载不同节点，但不能跳过对现金时间产生决定作用的中间状态。

### 6.2 从采购到现金流出的链条

$$
DemandPlan
\rightarrow PurchaseOrder
\rightarrow Receipt
\rightarrow SupplierInvoice
\rightarrow Approval
\rightarrow PaymentRun
\rightarrow Settlement
\rightarrow Inventory/Expense
$$

延迟支付可能改善当期现金，却可能：

- 丢失早付折扣；
- 产生罚息；
- 降低供应商信任；
- 触发停供或改为预付；
- 增加采购价；
- 破坏未来产能与收入。

贸易信用研究表明，供应商融资具有信息、关系和资产处置等优势，不能把 AP 仅视为免费融资。[Petersen & Rajan, Trade Credit: Theories and Evidence](https://www.nber.org/papers/w5602)

### 6.3 融资反馈链

$$
CashFlowDeterioration
\rightarrow CovenantHeadroomDown
\rightarrow DrawableCreditDown
\rightarrow LiquidityBufferDown
\rightarrow InvestmentCuts
\rightarrow FutureCapacityDown
\rightarrow FutureCashFlowDown
$$

这个正反馈解释了为什么真实危机不是一张静态表。它也是 Raid Director 最值得攻击的结构。

### 6.4 营运资本的双刃剑

Cash Conversion Cycle：

$$
CCC = DIO + DSO - DPO
$$

CCC 有助于把库存、收款和付款时间纳入流动性分析；但它是结果指标，不应被当作生成模型。底层必须建模 SKU/库存、发票和付款条款。Deloof 的证据说明营运资本管理与盈利能力相关，但减少库存或应收并非无成本：库存不足会丢单，过度催收会损伤客户，延付会损伤供应链。

- [Richards & Laughlin, A Cash Conversion Cycle Approach to Liquidity Analysis](https://www.jstor.org/stable/3665310)
- [Deloof, Does Working Capital Management Affect Profitability?](https://onlinelibrary.wiley.com/doi/10.1111/1468-5957.00008)

---

## 7. 随机过程与不确定性

### 7.1 预测不是一条线

每个未来事件有五种属性：

1. amount distribution
2. timing distribution
3. occurrence probability
4. dependency group
5. evidence confidence

金额、时间、发生与证据不确定性必须分开。一个金额确定但日期不确定的发票，与一个日期确定但金额浮动的税款不是同一种风险。

### 7.2 客户付款：生存/风险率模型

对发票 i 的付款时间 T：

$$
h_i(t|x_i, z_t)
= h_0(t)
\times \exp(
\beta x_i
+ \gamma z_t
+ u_{customer}
)
$$

特征包括：

- 合同条款和到期日；
- 客户历史付款行为；
- 发票金额、币种和争议；
- 销售负责人承诺；
- 客户集中度和信用状态；
- 节假日、支付轨道和宏观因子。

输出是按日的付款概率分布，不是一个拍脑袋的“预计日期”。

### 7.3 Pipeline：阶段转移，不等于现金

商机使用 semi-Markov 状态：

Prospect → Qualified → Proposal → Verbal → Contracted → Delivered → Invoiced → Collected

每个阶段有：

- 转移概率；
- 停留时间分布；
- 流失概率；
- 收款条款；
- 交付容量依赖；
- 新客户信用风险。

### 7.4 相关冲击

宏观与行业潜变量：

$$
Z_{t+1} = \Phi Z_t + \epsilon_t
$$

每个客户、供应商、FX、利率和需求变量对潜变量有暴露。这样“行业衰退”会同时降低成交、延迟回款并收紧信用，而不是由三个独立滑块凑巧同时发生。

对于稀有事件使用 jump process 或情景库：

- 单一大客户破产；
- 支付处理器冻结；
- 网络或银行轨道中断；
- 诉讼、税务追缴、退款潮；
- 供应商停供；
- 融资延迟或撤回；
- FX 跳跃。

### 7.5 模型分歧与保守处理

公司“现金流敏感性”是否能普遍识别融资约束，文献并非一致。因此本系统不把某个单一经验系数硬编码为通用真理，而是：

1. 以公司自身数据估计；
2. 采用分层先验；
3. 输出参数区间；
4. 在行业包中校准；
5. 将其作为敏感性，不作为硬判定。

同样，Altman Z-score、Ohlson O-score等模型主要是低频、特定样本下的困境工具；不直接决定 91 天现金。它们只作为低频 distress prior 和交叉检查。动态 hazard model 比静态截面思路更符合时间变化，但仍需本地验证。

- [Altman 1968](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.1968.tb00843.x)
- [Ohlson 1980](https://www.jstor.org/stable/2490395)
- [Shumway 2001](https://doi.org/10.1086/209665)

---

## 8. MVB：Minimum Viable Bankruptcy

### 8.1 概念

传统 stress test 问：“给定冲击，公司会怎样？”

MVB 问：“要让公司失败，最小、最可信、最隐蔽的冲击链是什么？”

这来自 reverse stress testing 的逻辑：从不可持续的终点出发，寻找导致该终点的情形。BIS 将 reverse stress 描述为从业务失败出发识别使业务模型不可行的条件。本项目把这一思想从金融机构压力框架改造成非金融企业流动性游戏；这是理论迁移，不宣称监管等同。

- [BIS reverse stress testing guidance](https://www.bis.org/bcbs/publ/d330.pdf)
- [BCBS Stress Testing Principles](https://www.bis.org/bcbs/publ/d450.htm)

### 8.2 失败不是只有“现金小于零”

硬失败集合 F 包括：

1. **Settlement default**：到 cutoff 无法支付已到期不可延期义务。
2. **Payroll failure**：工资或必要福利无法结算。
3. **Statutory default**：税费、社保或其他法定义务严重逾期。
4. **Covenant/acceleration failure**：触发提款冻结、加速到期或控制权转移。
5. **Critical-service failure**：关键供应商、云服务、物流或保险中断，使收入链断裂。
6. **Going-concern failure**：即使 91 天内未破产，影子尾部显示公司只能靠不可行融资或永久性延付存活。

### 8.3 优化问题

令场景为 ξ，动作序列为 a，失败谓词为 Fail：

$$
\xi^*
=
\arg\min_{\xi}
\left[
Distance(\xi, Baseline)
+ ImplausibilityPenalty(\xi)
+ ComplexityPenalty(\xi)
\right]
$$

约束：

$$
Fail(S_{0:91}(\xi, a_{baseline})) = 1
$$

以及：

- 合同、会计和时间可行；
- 相关结构成立；
- 不允许互相矛盾的事件组合；
- 每个 shock 有证据等级；
- 发生概率或专家等级不低于设定阈值；
- 限制冲击数量，优先寻找可解释最小集。

### 8.4 三种 Raid

1. **Needle Raid**：最小冲击数，寻找单点脆弱性。
2. **Plausible Raid**：最大化场景概率，同时要求失败。
3. **Stealth Raid**：让传统周度预测尽可能晚发现风险，攻击数据时差与模型盲区。

### 8.5 Liquidity Attack Surface

从因果图中计算失败路径的最小割集。输出不是一个“风险分”，而是：

- 哪些节点组合会切断流动性；
- 每个节点的暴露、证据和可防御动作；
- 防御后新的最小割集是否转移；
- 公司是否只是在“修一个洞、制造另一个洞”。

这就是 3D 城市中的 fault lines。

---

## 9. 玩家动作、NPC 与 GPT-5.6 边界

### 9.1 动作空间

玩家可以：

- 催收、分期、早付折扣、争议解决；
- 延付、重谈、供应商融资、替代采购；
- 调整库存、订单、交付顺序和客户组合；
- 推迟或取消 CapEx，出售可逆资产；
- 冻结招聘、调整承包商、削减非关键支出；
- 提款、再融资、股东贷款、增资、保理；
- FX 对冲、币种匹配、跨实体调拨；
- 改变付款批次、审批路径和现金池；
- 投资于数据调查或异常核实；
- 设置策略约束，例如“工资和税费绝不延迟”。

### 9.2 动作的真实成本

每个动作必须至少带：

$$
Action =
\{
CashImpact,
Timing,
ExecutionProbability,
NPVCost,
Reversibility,
CapacityImpact,
RelationshipImpact,
CovenantImpact,
ApprovalPath
\}
$$

例如削减销售人员能省工资，却会降低 pipeline；早收折扣改善时间，却损失毛利；提款增加现金，却减少未来额度并可能改变 covenant。

### 9.3 GPT-5.6 的五个角色

1. **Raid Director**：读取结构化孪生摘要，提出攻击候选和需要调用的模拟工具。
2. **Stakeholder NPC**：以客户、供应商、银行、CEO、董事会等身份谈判。
3. **Policy Compiler**：把自然语言策略编译成可验证约束与动作参数。
4. **Causal Investigator**：解释风险传播，提出数据核查和反事实问题。
5. **Action Pack Author**：生成面向 CFO、AP、AR、银行和董事会的不同沟通材料。

OpenAI 官方模型页显示 GPT-5.6 Sol 支持 Responses API、function calling、structured outputs、图像输入及多类工具，因此适合承担长上下文规划和结构化工具编排。[GPT-5.6 Sol](https://developers.openai.com/api/docs/models/gpt-5.6-sol)

### 9.4 GPT 明确不能做什么

- 不能直接修改账本余额。
- 不能自行决定某 covenant 是否合规。
- 不能用自然语言结果替代 Monte Carlo。
- 不能把“供应商答应了”当作已发生现金流。
- 不能绕过审批执行付款、提款或人员动作。
- 不能隐藏引用来源或把低置信假设写成事实。

所有 AI 输出必须通过结构化 schema：

- proposal
- evidence_refs
- assumptions
- tool_calls
- expected_effects
- uncertainty
- validation_status

---

## 10. 胜负、KPI 与防刷分

### 10.1 放弃单一乘法总分

此前“survival × trust × continuity × optionality × calibration”的乘法分数过于游戏化，也会把真实硬约束稀释。本版采用**词典序约束优化**：

第一层：硬约束必须满足。  
第二层：最大化存活概率和最低可用流动性。  
第三层：最小化防御 NPV 成本和长期能力损伤。  
第四层：最小化关系资本损失。  
第五层：提高预测校准和可解释性。

### 10.2 Outcome KPIs

| KPI | 定义 | 用途 |
|---|---|---|
| 91-day survival probability | 情景集合中无硬失败的概率 | 核心结果，不单独使用 |
| Days to first hard breach | 首个硬失败时间的分布 | 比周末现金更敏感 |
| Minimum available liquidity | 91 天内可用流动性最低值及日期 | 识别最低水位 |
| Liquidity Expected Shortfall | 最坏 α% 路径中最低流动性的平均缺口 | 比单一 VaR 更关注尾部严重度 |
| Resilience distance | 从基准到 MVB 的标准化最小距离 | 衡量攻击者要付出多少冲击 |
| Terminal viability | 第 92–365 天的持续经营可行性 | 防止把危机推迟 |

Cash-Flow-at-Risk 可作为非金融企业的风险量化框架，但本项目更关注最低流动性路径和 expected shortfall，而不仅是期末现金分位数。[Stein et al., A Comparables Approach to Measuring Cashflow-at-Risk](https://stein.scholars.harvard.edu/publications/comparables-approach-measuring-cashflow-risk-non-financial-firms)

### 10.3 Driver KPIs

- collection hazard 与逾期尾部；
- Top-1 / Top-5 客户现金流集中度；
- DSO、DIO、DPO 与 CCC；
- 工资覆盖天数；
- 固定现金成本覆盖；
- committed undrawn liquidity；
- covenant headroom；
- borrowing-base utilization；
- 关键供应商单点依赖；
- 受限/滞留现金比例；
- 行动 lead time 与执行成功率；
- 数据陈旧度和未对账金额。

### 10.4 Guardrails

- 关键员工与服务连续性；
- 毛利和未来订单损失；
- 供应商关系资本；
- 客户流失和折扣成本；
- 法定与合同合规；
- 过度融资和利息成本；
- 决策不可逆性；
- 模型区间宽度与校准。

### 10.5 预测质量

不能只用 MAPE；当净现金接近零或穿越零时，百分比误差可能失真或无定义。采用：

- 点预测：MAE、MASE、signed bias；
- 分位数：pinball loss；
- 概率事件：Brier score；
- 完整分布：CRPS；
- 区间：coverage + interval width；
- 业务：最低现金日期误差、breach recall、false alarm cost。

Proper scoring rules 鼓励诚实的概率预测，并能同时评估校准与 sharpness。[Gneiting & Raftery 2007](https://doi.org/10.1198/016214506000001437)；MASE 可避免常见百分比指标在零值附近的问题。[Hyndman & Koehler 2006](https://doi.org/10.1016/j.ijforecast.2006.03.001)

### 10.6 防刷分规则

1. 延迟至第 92 天的付款进入 shadow tail。
2. 不允许通过删除、隐藏或降低义务置信度“获胜”。
3. 仅把已批准、可执行且 lead time 可行的动作计入。
4. 关系和能力损伤进入后续现金流，不是装饰扣分。
5. 过宽预测区间会降低 sharpness，不可用“什么都可能”取胜。
6. 同一风险不能通过重复拆分降低集中度。
7. 新融资按到账概率和条件计入，term sheet 不等于现金。
8. 人工 override 必须有负责人、理由、时间戳和过期日。

---

## 11. 金融理论底座

### 11.1 随机现金控制

Miller–Orr 模型研究随机现金流下的现金控制边界，为“最低现金—返回点—上限”提供基础。本项目不机械复制原模型，而把控制边界扩展为：

- 公司与实体的最低运营现金；
- 风险状态下的动态 buffer；
- 现金过剩时的投资/还债选择；
- 额度可得性和事件 lead time。

[Miller & Orr 1966](https://academic.oup.com/qje/article-abstract/80/3/413/1876608)

### 11.2 预防性现金与融资摩擦

Opler 等的公司现金研究表明，企业现金政策与规模、风险、成长机会和融资条件相关。系统据此不采用固定“3 个月现金”作为普遍规则，而让 operating minimum 和 target buffer 随波动、集中度、增长、融资摩擦与行动 lead time 变化。

[Opler et al., The Determinants and Implications of Corporate Cash Holdings](https://doi.org/10.1016/S0304-405X(99)00003-3)

### 11.3 资本结构不是一个唯一理论

Myers 强调 trade-off、pecking order 和 free-cash-flow 等资本结构理论各解释不同现象，不存在对所有企业都成立的单一理论。因此融资推荐要显示：

- 税盾与困境成本；
- 信息不对称和发行成本；
- 控制权与稀释；
- 现金持有成本；
- 未来融资选择权。

[Myers, Capital Structure](https://www.aeaweb.org/articles?id=10.1257%2Fjep.15.2.81)

### 11.4 金融弹性

Gamba 与 Triantis 把融资、投资和现金政策放进动态模型，说明金融弹性的价值取决于外部融资成本、现金持有成本、成长性、成熟度和资产可逆性。系统因此要追踪：

- 备用额度与可提款性；
- 未抵押资产；
- 可逆 CapEx；
- 融资 lead time；
- 融资来源集中度；
- 下一轮融资与当前动作的相互影响。

[Gamba & Triantis 2008](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.2008.01397.x)

### 11.5 Covenant 与控制权

covenant 不是提醒标签。违反后可能改变贷款人控制权、投资、招聘和资源配置。系统必须模拟：

- 技术性违约；
- waiver / amendment；
- 额度冻结；
- 加速到期；
- 额外费用和报告义务；
- 治理与行动限制。

[Creditor control rights and resource allocation within firms](https://doi.org/10.1016/j.jfineco.2020.07.006)

### 11.6 持续经营

Going concern 是动态判断，需要考虑不确定性和缓解措施，而不是第 91 天现金为正就结束。IFRS 的教育材料强调持续经营评估中的判断、重大不确定性和缓解动作。本系统用 shadow tail 和 terminal viability 把它落实。

[IFRS Going Concern educational material](https://www.ifrs.org/content/dam/ifrs/news/2021/going-concern-jan2021.pdf)

---

## 12. 系统架构

### 12.1 分层

1. **Ingestion Layer**：CSV、ERP、银行、发票、工资、债务和手工假设。
2. **Canonical Financial Graph**：实体、账户、合同、交易对手、义务、事件和依赖。
3. **Deterministic Ledger Engine**：日期滚动、结算、复式分录、FX 和 covenant 计算。
4. **Stochastic Scenario Engine**：付款风险率、pipeline、相关因子、尾部事件和 Monte Carlo。
5. **MVB Optimizer**：逆向压力搜索、最小割集和可行性验证。
6. **Agent Orchestrator**：GPT-5.6 工具调用、NPC、Policy Compiler 和 Action Pack。
7. **3D Semantic Client**：城市、时间线、分支、调查与谈判。
8. **Audit & Evaluation**：lineage、replay、actual-vs-forecast、评分和权限。

### 12.2 核心服务边界

| 服务 | 权威职责 | 禁止职责 |
|---|---|---|
| Ledger | 金额、分录、余额、结算 | 不生成叙事 |
| Contract/Covenant | 条款计算、breach 判定 | 不由 GPT 越权修改 |
| Forecast | 概率分布和样本路径 | 不负责自然语言 |
| Scenario | 相关冲击与分支 | 不改真实数据 |
| MVB | 搜索失败场景 | 不执行现实动作 |
| Agent | 推理、工具编排、解释 | 不作为数字真值源 |
| UI | 可视化和交互 | 不在客户端重算权威余额 |
| Audit | 版本、来源、回放 | 不可被普通玩家删除 |

### 12.3 事件溯源

每次模拟由以下内容唯一确定：

- snapshot_id
- model_version
- assumption_set_id
- seed
- action_sequence
- scenario_definition
- policy_version

同样输入必须可重放。AI 对话只是事件之一，结构化 proposal 和 tool result 才进入状态。

### 12.4 性能策略

- 服务端预计算 1,000–10,000 条路径的聚合分位数。
- 交互拖动时用 surrogate / cached deltas，松手后跑精确引擎。
- 3D 使用实例化网格、LOD、对象池和按语义分区加载。
- 客户端只接收视觉状态，不接收每条 Monte Carlo 明细。
- 重度 MVB 搜索作为后台任务，持续流式返回当前最佳攻击链。

---

## 13. 行业包

通用核心之外，必须声明业务模型，否则“全面”只是字段堆积。

### 13.1 SaaS

- MRR/ARR、seat/usage、renewal、churn、downgrade；
- annual prepay 与 deferred revenue；
- cloud minimum commitments；
- sales commission 与回款/收入错位；
- cohort-level collection 和 expansion。

### 13.2 电商/零售

- SKU 库存、采购 lead time、退货和折扣；
- 支付处理器 reserve、settlement lag、chargeback；
- 广告支出与订单转化；
- 旺季采购和税费；
- 仓储、物流和缺货损失。

### 13.3 制造

- BOM、原料、WIP、产成品；
- 供应商 lead time、MOQ、产能和良率；
- 客户订单与交付里程碑；
- 大宗商品、FX 和能源暴露；
- 维护 CapEx 与停机风险。

### 13.4 项目制服务

- backlog、里程碑、WIP、retainage；
- utilization、bench、外包和奖金；
- change order、验收和争议；
- 项目毛利与收款阶段；
- 客户集中和人员瓶颈。

### 13.5 Marketplace / FinTech

- 客户资金与公司资金隔离；
- split settlement、escrow、reserve；
- fraud、refund、chargeback；
- regulatory capital / safeguarding；
- payment rail 与银行合作方集中度。

---

## 14. 验证与模型风险管理

### 14.1 数据验证

- 银行—总账—现金预测三方对账；
- AR/AP subledger 与 GL control account 对账；
- 重复、缺失、异常币种和异常日期；
- 结算日与工作日规则；
- 受限现金与实体归属；
- 额度、余额、利率和 covenant 公式复核；
- 重要合同人工抽样核对。

### 14.2 引擎验证

- 复式分录 property tests；
- 余额守恒；
- 无冲击基准的确定性重放；
- 时间边界、月末、节假日和 daylight-saving 测试；
- 多币种估值与原币守恒；
- covenant 阈值的边界测试；
- 第 91/92 天 horizon leakage 测试。

### 14.3 概率模型验证

- walk-forward backtest；
- 分行业、客户、金额和 horizon 的误差；
- calibration curve 与 interval coverage；
- tail-event recall；
- regime shift 下的表现；
- 与简单基线比较，复杂模型必须显著增益；
- 模型漂移与人工 override 频率。

### 14.4 MVB 验证

- 场景是否满足会计和合同可行性；
- 是否存在更小攻击集；
- 专家能否理解失败链；
- 随机种子和版本可重放；
- 约束放宽/收紧的敏感性；
- 对同一漏洞的不同表达能否合并；
- 是否出现不可能的同时事件。

### 14.5 AI 验证

- 所有数字必须来自工具结果或引用数据；
- tool-call schema 合规率；
- 提案中的假设与证据分离；
- 对手方人格一致性与策略边界；
- 越权动作拦截；
- prompt injection 与恶意文件隔离；
- 高风险建议的人类确认。

---

## 15. 风险与诚实边界

1. **数据现实性**：没有可靠银行、AR/AP、工资和债务数据，3D 只会精美地展示错误。
2. **行业差异**：SaaS、制造和 marketplace 的现金生成过程不同，必须加载行业包。
3. **样本稀疏**：单家公司尾部事件很少，不能假装能精确估计所有概率。
4. **行为建模**：关系状态能提高一致性，但不能声称精准预测个人。
5. **法律差异**：工资、税费、破产和资金隔离规则依司法辖区而变。
6. **MVB 双重用途**：攻击结果可能暴露公司敏感弱点，需要严格权限和审计。
7. **GPT 幻觉**：任何金融数字和契约判定必须来自权威引擎。
8. **复杂性风险**：完整模型不是一次导入全部字段；应用 progressive onboarding，但底层 schema 不降级。

---

## 16. 原创性拆解

| 维度 | 常见产品 | Treasury Raid | 设计评分 |
|---|---|---|---:|
| 13 周预测 | 常见 | 完整支持 | 5.0 |
| AI 建议 | 已较常见 | 工具约束的多角色 AI | 8.5 |
| 3D 界面 | 少见但可复制 | 空间即因果图，不是皮肤 | 9.0 |
| 逆向压力测试 | 企业软件中少见 | MVB 最小失败搜索 | 9.8 |
| 对手方行为 | 多为静态假设 | 有记忆、效用和约束的 NPC | 9.7 |
| 信息不确定性 | 通常是全局置信度 | Causal Fog of War | 9.7 |
| 现实行动闭环 | 常停在建议 | Policy Compiler + Action Pack + Reality Sync | 9.6 |
| 可审计性 | 因产品而异 | 账本、来源、版本、种子可回放 | 9.4 |
| 综合组合 | 市场少见 | 五机制互相强化 | **9.6** |

评分是产品设计判断，不是已验证市场统计。真正的护城河来自完整闭环、数据图谱、场景库、回测数据和用户行为，而不是单个功能。

---

## 17. Demo 的理想叙事

1. 城市看起来健康：第 13 周现金为正。
2. 玩家启动 Stealth Raid。
3. Raid Director 发现三个微小条件：大客户延迟 8 天、处理器 reserve 上调、covenant 测试日在收款前。
4. 周度表仍显示“安全”，但时间戳账本在工资日上午发生流动性失败。
5. 城市出现一条从客户区经支付轨道到债务城堡的断层。
6. 玩家提出“延付供应商”但 NPC 显示会导致关键云服务停供。
7. 玩家与客户谈判部分预付，同时提前小额提款并取消一项可逆 CapEx。
8. 系统比较三条并行时间线，找到较低 NPV 成本、较小关系损伤且保持 terminal viability 的组合。
9. GPT-5.6 生成董事会摘要、客户邮件草案、提款 checklist 和 48 小时行动表。
10. 结尾不是“你赢了”，而是：“MVB 距离从 0.72σ 提升到 2.11σ；新的最弱点已转移到供应商集中度。”

这一幕同时证明：金融真实性、AI 推理、3D 游戏性和现实价值。

---

## 18. 研究来源与证据说明

### 公司金融与营运资本

- [Miller & Orr (1966), A Model of the Demand for Money by Firms](https://academic.oup.com/qje/article-abstract/80/3/413/1876608)
- [Opler et al. (1999), The Determinants and Implications of Corporate Cash Holdings](https://doi.org/10.1016/S0304-405X(99)00003-3)
- [Richards & Laughlin (1980), Cash Conversion Cycle](https://www.jstor.org/stable/3665310)
- [Deloof (2003), Working Capital and Profitability](https://onlinelibrary.wiley.com/doi/10.1111/1468-5957.00008)
- [Petersen & Rajan, Trade Credit](https://www.nber.org/papers/w5602)
- [Myers (2001), Capital Structure](https://www.aeaweb.org/articles?id=10.1257/jep.15.2.81)
- [Gamba & Triantis (2008), Financial Flexibility](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.2008.01397.x)

### 流动性、困境与压力测试

- [Sufi (2009), Bank Lines of Credit](https://academic.oup.com/rfs/article-abstract/22/3/1057/1578022)
- [NBER Corporate Liquidity Management](https://www.nber.org/reporter/2015number3/corporate-liquidity-management)
- [BCBS Stress Testing Principles](https://www.bis.org/bcbs/publ/d450.htm)
- [BIS reverse stress guidance](https://www.bis.org/bcbs/publ/d330.pdf)
- [IFRS Going Concern](https://www.ifrs.org/content/dam/ifrs/news/2021/going-concern-jan2021.pdf)
- [Stein et al., Cashflow-at-Risk](https://stein.scholars.harvard.edu/publications/comparables-approach-measuring-cashflow-risk-non-financial-firms)
- [Altman (1968)](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.1968.tb00843.x)
- [Ohlson (1980)](https://www.jstor.org/stable/2490395)
- [Shumway (2001)](https://doi.org/10.1086/209665)

### 预测评估与产品技术

- [Gneiting & Raftery (2007), Proper Scoring Rules](https://doi.org/10.1198/016214506000001437)
- [Hyndman & Koehler (2006), Forecast Accuracy](https://doi.org/10.1016/j.ijforecast.2006.03.001)
- [GPT-5.6 Sol official model page](https://developers.openai.com/api/docs/models/gpt-5.6-sol)
- [React Three Fiber](https://r3f.docs.pmnd.rs/getting-started/introduction)
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)

### 证据限制

- 银行监管压力测试原则被用作企业流动性设计启发，不代表本产品满足银行监管要求。
- 多数公司金融论文基于上市公司或历史样本，对私营 SME 需要重新校准。
- 行业调查反映受访者群体，不等于全部企业。
- 产品原创性结论是基于公开功能扫描与组合设计判断，不是完整专利自由实施意见。

---

## 19. AI 使用披露

本设计使用 GPT-5.6 进行研究整理、系统建模和产品设计。关键理论主张尽量链接至论文、监管机构或行业组织的原始来源；对存在争议或迁移适用性的内容已明确标注。任何进入真实财务决策的参数、合同与法律判断仍需由公司数据、财务负责人和适用司法辖区专业人士验证。
