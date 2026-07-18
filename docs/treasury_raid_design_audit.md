# Treasury Raid 理论一致性与完整性审计

版本：0.2  
日期：2026-07-18  
结论：设计层面已达到“可信公司流动性数字孪生”的门槛；经验真实性仍取决于行业包、公司数据、合同验证和回测，不能由字段数量保证。

---

## 1. 审计结论

### 1.1 总体判断

与早期概念相比，本版已经从“3D 13 周现金流预测”跃迁为：

- 有实体、账户、币种、合同和证据边界的事件账本；
- 有收入到现金、采购到现金、融资到控制权的因果生成过程；
- 有 timing、amount、occurrence、dependency 和 epistemic 五类不确定性；
- 有对手方行为、决策 lead time 和执行概率；
- 有 reverse stress、MVB、最小割集和 exact-engine certificate；
- 有预测校准、模型漂移、审计和 reality sync；
- 有第 92–365 天尾部约束和持续经营检查。

因此，**因子覆盖在通用公司层面足够全面，理论结构足够真实；但在没有装载行业包和公司数据前，不能称为某家公司的高保真孪生。**

### 1.2 分维度评分

| 维度 | 当前设计 | 上线前仍需 | 评分 |
|---|---|---|---:|
| 会计与现金完整性 | 复式事件、原币守恒、对账、实体边界 | 用真实总账 fixture 验证 | 9.7 |
| 短期流动性 | 时间戳、cutoff、受限现金、在途结算 | 银行规则与节假日数据 | 9.7 |
| 营运资本 | AR/AP/库存/递延/预付/税费完整 | 行业参数和历史回测 | 9.5 |
| 融资与 covenant | borrowing base、可提款性、控制权变化 | 合同人工核验 | 9.7 |
| 业务因果 | pipeline→交付→开票→现金 | 业务模式专属节点 | 9.2 |
| 相关与尾部风险 | 潜因子、jump、情景库、MVB | 专家概率和分布压力测试 | 9.3 |
| 行为与关系 | 状态、记忆、授权、外部选项 | 很难用单家公司数据验证 | 8.6 |
| 治理与执行 | 审批、lead time、可逆性、成功率 | 客户实际流程数据 | 9.3 |
| 模型风险 | lineage、seed、backtest、proper scores | 持续监控与模型治理 | 9.6 |
| 跨行业通用性 | 五个行业包接口 | 每个包单独验证 | 8.7 |
| 3D 语义与游戏闭环 | 空间因果、Raid、NPC、branch、Action Pack | 用户测试 | 9.6 |
| 原创性组合 | MVB + 可执行孪生 + 状态 NPC + fog + reality sync | 正式 prior-art/IP 检索 | **9.6** |

评分是设计成熟度判断，不是统计置信区间。

---

## 2. 理论—机制—防过度解释

| 理论/证据 | 合法产品推论 | 不允许的过度解释 |
|---|---|---|
| Miller–Orr | 随机现金下需要动态控制边界 | 直接用原模型给所有公司设唯一 buffer |
| Opler 等现金持有研究 | 风险、成长和融资摩擦影响预防性现金 | 用上市公司平均系数替代客户校准 |
| CCC | 关注库存、收款和付款时间 | 把 CCC 当生成模型或越低越好 |
| Deloof | 营运资本与盈利存在经验联系 | 声称减少 AR/库存必然提升公司价值 |
| Trade credit | 供应商信用有信息和关系价值 | 把延付 AP 当免费融资 |
| Sufi credit lines | 额度可得性具有状态依赖 | 把全部 undrawn commitment 当现金 |
| Myers 资本结构 | 多理论并存、融资决策有权衡 | 声称系统能给出普遍最优杠杆 |
| Gamba–Triantis | 金融弹性与融资成本、成长、可逆性相关 | 将 optionality 压成无依据单一分数 |
| Distress models | 可提供低频困境先验和交叉检查 | 用 Z-score 决定未来 91 天是否付得出工资 |
| Reverse stress | 从失败终点反推条件 | 宣称非银行产品等同银行监管压力测试 |
| Going concern | 需要动态评估不确定性和缓解动作 | 第 91 天为正即宣称持续经营无忧 |
| Proper scoring rules | 评估概率校准与 sharpness | 只看点预测 MAPE 或用超宽区间避责 |

---

## 3. 反例测试

### 3.1 同周“看似安全”

情形：周一工资 100，周五客户收款 120，周初现金 20。

- 周度净额：期末 +40，错误显示安全。
- 时间戳引擎：周一缺口 80，除非提款或提前到账，否则硬失败。

设计结果：通过。底层为带 settlement timestamp 的事件账本。

### 3.2 集团有钱、子公司破产

情形：母公司有现金 500，工资义务所在子公司只有 20，跨境转移需 5 天且受限制。

设计结果：通过。实体现金不自动合并，transfer capacity 和 lead time 参与失败判断。

### 3.3 “额度足够”却提不出来

情形：名义未提款 300，但客户延迟导致测试日 covenant breach，borrowing base 同时下降。

设计结果：通过。DrawableFacility 取名义额度、borrowing base、实体能力的最小值，并乘路径级 eligibility。

### 3.4 延付救现金却断供

情形：延迟云供应商 30 天可释放 80，但第 10 天触发服务限制，后续无法交付和开票。

设计结果：通过。延付同时更新合同、关系和 critical-service 状态，收入链产生二阶损失。

### 3.5 处理器 reserve 重复扣减

情形：处理器扣留的 50 尚未进入银行。

错误模型：从当前银行现金再扣 50。  
修正模型：它作为结算应收和 settlement lag 影响未来 inflow，不重复减少 GrossBankCash。

设计结果：已在完整设计中修正。

### 3.6 第 91 天粉饰

情形：将一笔 200 的付款从第 91 天推到第 92 天。

设计结果：通过。365 天 shadow tail 和 terminal viability 会捕获；不得因滚出 13 周而获胜。

### 3.7 关系分数能否掩盖违约

情形：关系很好但工资未付。

设计结果：通过。采用词典序硬约束，关系指标不能抵销 payroll/statutory failure。

### 3.8 GPT 说“银行同意”

情形：NPC 对话看似同意 waiver，但尚未有正式 amendment。

设计结果：通过。只产生 proposed amendment；批准、接受和生效前不改变 covenant 或现金。

---

## 4. 原创性碰撞审计

公开产品中已经存在：

- 13 周现金预测；
- AR/AP 导入；
- scenario planning；
- AI 建议与教练；
- ERP/银行同步；
- 拖拽付款时间。

示例：

- [13WeekForecast](https://13weekforecast.com/)
- [Advisorli 13-week cash flow](https://advisorli.com/)
- [Statement cash forecasting](https://www.statement.io/products/cash-forecasting)

因此以下表述不能作为核心原创主张：

- “AI 预测 13 周现金流”；
- “可拖动场景”；
- “自动生成建议”；
- “3D 财务 dashboard”。

可主张的组合创新：

1. 在可审计企业流动性图上做最小可行破产搜索；
2. 把 MVB 结果表达为城市中的最小割 fault line；
3. 对手方自然语言谈判由结构化效用、授权和记忆约束；
4. 数据不确定性本身成为可调查、可投资的 Fog of War；
5. 自然语言策略被编译为财务约束并在多时间线验证；
6. Reality Sync 用实际兑现更新预测、对手方记忆和防御政策；
7. 防御后自动寻找新的 MVB，形成对抗式韧性训练。

单个机制可能存在相邻 prior art；原创性来自它们围绕同一权威账本形成的产品闭环。若要申请专利或公开使用“全球首创”，必须另做 claims-level patent search。

---

## 5. 真实性的四个层级

### Level 1 — Accounting-consistent

账平、余额守恒、实体/币种/受限现金正确。

### Level 2 — Contract-consistent

发票、债务、covenant、税费、cutoff 和结算规则正确。

### Level 3 — Behaviorally calibrated

客户付款、pipeline、供应商反应、行动 lead time 经历史数据校准。

### Level 4 — Decision-valid

回测、压力测试、专家复核和现实行动结果证明模型能改善决策。

Build Week demo 可以完整达到 Level 1–2，并用有意识设计的合成历史展示 Level 3 的方法；不能对外假装已达到 Level 4。这个诚实边界反而会增强评委信任。

---

## 6. 真实公司落地所需数据

### 必需

- 12–24 个月银行交易与日余额；
- GL cash、AR/AP subledger；
- 当前 open AR/AP 与合同条款；
- 工资、税费、租赁和固定费用日历；
- 债务合同、余额、利率、covenant 和 borrowing base；
- 法律实体、账户、币种、资金限制；
- 已签订单、重要 pipeline 和交付里程碑；
- 重要客户/供应商映射。

### 强烈建议

- CRM stage history；
- invoice dispute 和 promise-to-pay history；
- 采购、库存/WIP 与关键供应商；
- payment processor settlement 和 reserve；
- 审批流程与实际行动 lead time；
- 历史 forecast snapshots，而不只是 actuals；
- 已发生 waiver、延期和谈判结果。

### 需要人工验证

- covenant 公式；
- 受限现金；
- 跨实体资金许可；
- 税费与法定优先级；
- critical service 阈值；
- 行动可逆性；
- 对手方授权边界。

---

## 7. 尚未消除的模型风险

1. **少样本尾部风险**：单家公司没有足够危机样本。解决方式是专家情景、行业先验和透明概率等级，不是假精度。
2. **策略反身性**：公司采取动作后，历史关系可能改变。必须持续更新，不把历史系数永久固定。
3. **结构突变**：融资、商业模式或宏观 regime 改变时，过去不再代表未来。需要 drift detection 和 scenario override。
4. **私有信息**：客户、供应商和银行真实约束不可完全观察。NPC 只能模拟合理边界。
5. **法律差异**：违约、工资、税和资金隔离随地区变化。行业包之外还需要 jurisdiction pack。
6. **攻击面敏感性**：MVB 可能受 shock library 限制。必须允许专家新增 shock，并记录 library coverage。
7. **优化器局部最优**：非光滑搜索不能保证总找到全局最小。attack certificate 必须表述为“当前已验证最小候选”，除非数学上可证明。

最后一点很重要：产品名可以叫 Minimum Viable Bankruptcy，但技术输出不应无条件声称“全局最小”。对可证明的 MILP 子问题给出 optimality gap；对启发式搜索给出 search budget、重复运行和 best-known 标签。

---

## 8. 必须保留的设计决定

以下项目不可在实现压力下被删掉，否则项目会退化：

1. 时间戳事件账本；
2. 复式平衡与来源追溯；
3. 受限/滞留现金与实体边界；
4. 动态可提款额度和 covenant；
5. 第 92–365 天 shadow tail；
6. 相关冲击；
7. MVB exact-engine validation；
8. GPT 与算术/契约权威分离；
9. 行动审批、lead time 和成功率；
10. 概率校准与 reality sync。

若时间不足，可以减少 demo 公司对象数量或材质精度，但不能删除这些结构。

---

## 9. 推荐选题冻结

建议正式冻结为：

**Treasury Raid: The Living Runway — a playable, adversarial corporate liquidity twin**

首发用户：

- 有 50–500 人的成长型 B2B SaaS / tech-enabled business；
- CFO、Head of Finance、fractional CFO 或 restructuring advisor；
- 已有银行、会计、账单和 CRM 数据，但现金预测仍靠 spreadsheet；
- 存在大客户集中、跨币种、云承诺或 revolver。

选择这一入口不是因为模型只能做 SaaS，而是它能在 5 分钟 demo 中同时展示预收/递延、AR 延迟、云供应商、工资、融资和 covenant。制造业作为第二行业包，可以证明架构深度。

---

## 10. 最终 verdict

**理论完整性：通过。**  
**设计真实性：通过，但需行业与数据校准。**  
**原创性 9.5+ 目标：通过，当前判断 9.6。**  
**Build Week 可实施性：通过，前提是先建 vertical slice，不先做大片式 3D。**  
**可直接进入代码阶段：是。**

最值得保留的一句话不是“我们预测现金”，而是：

**We do not predict one future. We search for the smallest future that breaks you, then prove which defenses still work.**

