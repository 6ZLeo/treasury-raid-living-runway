# Treasury Raid 数据字典与因子覆盖矩阵

版本：0.2  
日期：2026-07-18  
用途：把“数字孪生是否足够全面”落实到对象、字段、来源、时间粒度和建模方法。

---

## 1. 设计原则

### 1.1 全量 schema，渐进激活

本字典定义完整模型，不因 Build Week 而删除理论所需结构。实现时采用渐进激活：

- **P0 / demo-critical**：当前场景必须有真实或合成数据。
- **P1 / model-critical**：schema 和计算已实现，可在第二场景激活。
- **P2 / extension-critical**：接口和语义确定，按行业加载。

这不是降级。P0、P1、P2 表示场景装载顺序，不表示字段可以永久忽略。任何未激活字段都要显式显示为 not_applicable、unknown 或 unobserved，不能默认为零。

### 1.2 四个时间概念必须分离

- occurred_at：经济事件发生时间。
- recognized_at：会计确认时间。
- due_at：合同到期时间。
- settled_at：现金结算时间。

收入、费用、发票、到期和现金不是同一个日期。

### 1.3 四个金额概念必须分离

- original_amount：合同或交易原币金额。
- open_amount：未结金额。
- settlement_amount：实际结算金额。
- base_currency_value：按指定估值时间换算的基准币金额。

### 1.4 每个值都有证据

所有关键字段继承：

| 字段 | 含义 |
|---|---|
| source_system | bank、ERP、CRM、payroll、contract、manual、synthetic |
| source_record_id | 原系统唯一记录 |
| observed_at | 系统何时观察到 |
| as_of_at | 数据对哪个时点有效 |
| reconciled_status | unreconciled、partial、reconciled、exception |
| confidence | 分布或区间，不只一个主观百分比 |
| assumption_owner | 谁对假设负责 |
| override_reason | 为什么人工覆盖 |
| expires_at | 假设何时失效 |
| lineage | 上游字段和转换版本 |

---

## 2. Canonical object graph

### 2.1 主对象

| 对象 | 主键 | 作用 |
|---|---|---|
| Organization | organization_id | 公司组 |
| LegalEntity | entity_id | 法律与资金隔离边界 |
| BankAccount | account_id | 原币现金容器 |
| Counterparty | counterparty_id | 客户、供应商、银行等 |
| Contract | contract_id | 现金权利义务的法律来源 |
| Obligation | obligation_id | 应付、工资、税、债务等 |
| Receivable | receivable_id | 应收权利 |
| SettlementEvent | event_id | 实际或预测现金事件 |
| JournalEntry | entry_id | 平衡分录 |
| Facility | facility_id | 债务和授信 |
| Covenant | covenant_id | 融资条件 |
| OperationalUnit | unit_id | 项目、部门、仓库、产线 |
| Action | action_id | 玩家或系统提出的现实动作 |
| Scenario | scenario_id | 冲击集合 |
| SimulationRun | run_id | 可重放的计算 |
| Evidence | evidence_id | 文件、记录、引用和人工说明 |

### 2.2 关键关系

Organization 包含 LegalEntity。LegalEntity 拥有 BankAccount、Contract、Facility 和 OperationalUnit。Contract 产生 Receivable 或 Obligation。Receivable 与 Obligation 经 SettlementEvent 结算。SettlementEvent 生成 JournalEntry。Counterparty 与 Contract、Event、Action 和关系状态连接。Scenario 改变事件分布或状态转移；SimulationRun 将 snapshot、scenario、action 和 seed 固定。

---

## 3. 因子域 1：现金、账户与支付轨道

| 字段 | 类型/粒度 | 作用 | 常见来源 | 优先级 |
|---|---|---|---|---|
| account_balance_original | decimal / timestamp | 原币账面余额 | bank feed | P0 |
| available_balance_original | decimal / timestamp | 银行可用余额 | bank feed | P0 |
| unrestricted_amount | decimal / timestamp | 可自由支配现金 | bank + policy | P0 |
| restricted_amount | decimal / timestamp | 押金、监管、客户资金等 | GL + contract | P0 |
| trapped_cash_amount | decimal / day | 受实体/资本管制限制 | treasury | P1 |
| currency | ISO code | 原币 | bank | P0 |
| base_currency | ISO code | 报告币 | policy | P0 |
| fx_rate | distribution / timestamp | 估值而非原币数量 | market/scenario | P1 |
| account_owner_entity | relation | 法律所有者 | bank master | P0 |
| overdraft_limit | decimal | 透支上限 | bank contract | P1 |
| overdraft_available | decimal / timestamp | 可动用透支 | bank | P1 |
| processor_reserve | decimal / day | 支付处理器扣留 | processor | P0 for retail |
| settlement_lag | distribution | 交易至银行到账时间 | processor history | P0 |
| payment_rail | enum | ACH、wire、card、RTP 等 | bank/payment | P0 |
| cutoff_time | local time | 当日支付截止 | bank rule | P0 |
| holiday_calendar | calendar | 工作日滚动 | bank/country | P0 |
| pending_credit | event set | 在途收款 | bank | P0 |
| pending_debit | event set | 在途付款 | bank | P0 |
| reconciling_item | event set | 银行—总账未达 | reconciliation | P0 |
| operating_minimum | policy/distribution | 动态最低运营现金 | model + owner | P0 |

建模：

- 原币余额确定性滚动，基准币估值单独计算。
- settlement_lag 使用经验分布并按轨道、国家、金额分层。
- operating_minimum 由工资、关键服务、集中度、波动和融资 lead time 共同决定。

---

## 4. 因子域 2：应收、开票与催收

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| invoice_amount | decimal / invoice | 原始金额 | AR ledger | P0 |
| open_amount | decimal / invoice | 未结余额 | AR ledger | P0 |
| issue_date | date | 开票日 | AR ledger | P0 |
| contractual_due_date | date | 合同到期日 | invoice/contract | P0 |
| promised_payment_date | distribution | 客户承诺日 | CRM/email/manual | P0 |
| actual_payment_date | date | 历史校准 | bank + AR | P0 |
| aging_bucket | derived | 逾期展示 | derived | P0 |
| payment_terms | structured terms | Net 30、分期等 | contract | P0 |
| early_pay_discount | rate/window | 早收代价 | contract | P0 |
| late_fee | formula | 延迟后果 | contract | P1 |
| dispute_status | enum | 金额与时间风险 | CRM/AR | P0 |
| dispute_amount | decimal | 风险暴露 | CRM/AR | P0 |
| retainage_amount | decimal | 保留金 | project system | P1 |
| credit_note_probability | distribution | 冲减风险 | AR/history | P1 |
| customer_credit_state | state | 客户困境与支付能力 | external/manual | P1 |
| collection_owner | relation | 行动责任 | CRM | P0 |
| collection_action_history | event set | 模型与关系记忆 | CRM | P0 |
| customer_concentration | derived | 单点依赖 | derived | P0 |
| payment_hazard | distribution/day | 每日收款概率 | model | P0 |
| recoverability | distribution | 最终可收金额 | model/owner | P1 |

建模：

- 发票级生存模型输出付款时间分布。
- 争议与信用票据先改变可收金额，再改变时间。
- 大客户使用独立随机效应和共同宏观暴露。
- promised date 是证据，不是确定到账。

---

## 5. 因子域 3：销售 Pipeline、订单与递延收入

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| opportunity_value | distribution / opportunity | 潜在合同价值 | CRM | P0 |
| stage | enum | 当前销售阶段 | CRM | P0 |
| stage_entered_at | timestamp | 停留时间 | CRM | P0 |
| stage_transition_probability | distribution | 阶段转换 | model | P0 |
| expected_close_date | distribution | 签约时间 | CRM/model | P0 |
| loss_probability | distribution | 流失 | model | P0 |
| price_volume_mix | vector | 收入驱动拆解 | CRM/plan | P1 |
| order_date | date | 合同起点 | order system | P0 |
| contract_start/end | date range | 服务期 | contract | P0 |
| customer_deposit | amount/event | 预收现金 | contract/bank | P0 |
| billing_schedule | event schedule | 开票时点 | contract | P0 |
| delivery_dependency | graph | 交付前置条件 | operations | P0 |
| deferred_revenue | balance/schedule | 现金与收入分离 | GL | P1 |
| renewal_date | date | SaaS 续约 | billing/CRM | P1 |
| churn_probability | distribution | 续费风险 | model | P1 |
| refund_obligation | distribution | 未来流出 | contract/history | P1 |
| backlog_amount | decimal | 已签未交付 | order system | P0 |
| sales_commission_cash | schedule | 成交相关流出 | payroll/plan | P1 |

建模：

- semi-Markov 阶段转移。
- 签约、交付、开票、收款分别产生不同事件。
- 容量约束可使已签订单延迟开票。

---

## 6. 因子域 4：应付、采购与供应商融资

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| bill_amount | decimal / bill | 原始义务 | AP ledger | P0 |
| open_amount | decimal / bill | 未付余额 | AP ledger | P0 |
| bill_date | date | 账单日 | AP | P0 |
| due_date | date | 合同到期 | AP/contract | P0 |
| payment_terms | structured | 付款条款 | vendor master | P0 |
| early_pay_discount | rate/window | 早付收益 | contract | P0 |
| late_penalty | formula | 延付成本 | contract | P1 |
| approval_status | state | 是否可进付款批次 | AP workflow | P0 |
| payment_run_id | relation | 批次和 cutoff | payment system | P0 |
| criticality | ordinal | 停供后果 | procurement/owner | P0 |
| substitution_lead_time | distribution | 替代速度 | procurement | P1 |
| supplier_cash_stress | state | 供应商容忍度 | manual/external | P1 |
| stop_supply_threshold | policy distribution | 延付触发停供 | contract/model | P1 |
| trade_credit_limit | decimal | 供应商信用容量 | vendor | P1 |
| supplier_finance_flag | bool | 保理/反向保理 | treasury | P1 |
| dynamic_discount | curve | 付款时间—折扣 | platform | P2 |
| promise_history | event set | 关系状态更新 | AP/communications | P0 |
| supplier_concentration | derived | 单点依赖 | derived | P0 |
| future_price_effect | distribution | 延付对价格影响 | model/owner | P1 |
| service_interruption_cost | distribution | 关键后果 | operations | P1 |

建模：

- 付款动作先过审批、付款批次、cutoff 和结算。
- 延付会同时产生现金收益、合同成本、关系状态和运营风险。
- AP 不是一个可任意右移的列表。

---

## 7. 因子域 5：库存、WIP 与供应链

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| sku_id | relation | 原子库存对象 | inventory | P1 |
| on_hand_qty | quantity/day | 当前库存 | inventory | P1 |
| available_to_promise | quantity/day | 可承诺库存 | inventory | P1 |
| unit_cost | distribution | 现金和毛利 | inventory/procurement | P1 |
| reorder_point | quantity | 补货策略 | planning | P1 |
| safety_stock | quantity | 韧性成本 | planning | P1 |
| purchase_lead_time | distribution | 现金到交付 | procurement | P1 |
| minimum_order_qty | quantity | 采购离散性 | contract | P1 |
| spoilage_obsolescence | distribution | 库存损失 | history | P2 |
| work_in_progress | amount/quantity | 资金占用 | manufacturing/project | P1 |
| yield_rate | distribution | 产出风险 | manufacturing | P2 |
| stockout_lost_sales | function | 过度减库存代价 | model | P1 |
| expedite_cost | function | 加急现金成本 | supplier | P1 |
| inbound_commitments | event set | 已下单未来流出 | PO system | P1 |
| inventory_liquidation_value | distribution | 紧急变现能力 | model | P2 |

建模：

- 库存数量与现金分开；付款时间取决于采购条款。
- DIO 是派生值。
- 减库存动作要经过补货/销售/交付反馈。

---

## 8. 因子域 6：工资、人力与运营费用

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| payroll_batch_amount | distribution/batch | 工资现金 | payroll | P0 |
| payroll_date | timestamp | 硬截止 | payroll | P0 |
| payroll_tax | schedule | 法定流出 | payroll/tax | P0 |
| benefits_amount | schedule | 福利流出 | HR/AP | P0 |
| bonus_commission | distribution/date | 可变薪酬 | HR/sales | P1 |
| headcount | count/unit | 容量与成本 | HRIS | P0 |
| salary_commitment | schedule | 合同现金 | HRIS | P0 |
| contractor_commitment | schedule | 灵活成本 | AP/project | P0 |
| severance_cost | formula | 削减的前置现金 | HR/legal | P1 |
| notice_period | duration | 动作 lead time | contract/legal | P1 |
| hiring_pipeline | event set | 未来成本 | ATS/plan | P1 |
| productivity | distribution/unit | 收入容量 | operations | P1 |
| utilization | distribution/unit | 项目制收入 | PSA | P1 |
| key_person_dependency | graph | 业务连续风险 | owner | P2 |
| morale_retention_state | state | 削减二阶效应 | model/manual | P2 |

其他 OpEx：

- rent、utilities、insurance、SaaS、professional fees、marketing、travel；
- fixed/variable/semi-variable 分类；
- cancellability、notice period、termination fee；
- criticality 与 service interruption；
- renewal date 与 auto-renew；
- committed、discretionary、avoidable 分类。

---

## 9. 因子域 7：税费与法定义务

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| tax_type | enum | VAT、sales、payroll、income 等 | tax | P0 |
| jurisdiction | code | 规则边界 | tax | P0 |
| taxable_base | formula/input | 金额基础 | GL/tax | P0 |
| estimated_amount | distribution | 未来现金 | tax model | P0 |
| filing_due_date | date | 申报义务 | tax calendar | P0 |
| payment_due_date | timestamp | 支付硬截止 | tax calendar | P0 |
| installment_schedule | events | 分期 | tax | P1 |
| penalty_interest | formula | 延付后果 | law/rule | P1 |
| refund_receivable | distribution | 退税现金 | tax | P1 |
| audit_exposure | distribution | 或有流出 | tax/legal | P2 |
| trust_fund_status | bool | 是否不可挪用 | jurisdiction | P1 |
| materiality | rule | 失败严重度 | policy/legal | P0 |

建模：

- 税款不能与普通供应商账单使用同一延期逻辑。
- 司法辖区规则必须版本化并由专业人士验证。

---

## 10. 因子域 8：债务、授信与资本结构

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| facility_type | enum | revolver、term、overdraft 等 | debt contract | P0 |
| committed_limit | decimal | 合同上限 | debt contract | P0 |
| drawn_amount | decimal/day | 已提款 | loan statement | P0 |
| undrawn_amount | derived | 名义未提款 | derived | P0 |
| drawable_amount | state-dependent | 实际可提款 | engine | P0 |
| borrowing_base_formula | expression | 抵押品上限 | debt contract | P0 |
| borrowing_base_inputs | dataset | eligible AR/inventory 等 | ERP | P0 |
| interest_index | reference | SOFR、prime 等 | contract/market | P1 |
| spread | rate | 融资成本 | contract | P0 |
| commitment_fee | rate | 未使用成本 | contract | P1 |
| amortization_schedule | events | 本金流出 | debt schedule | P0 |
| interest_schedule | events | 利息流出 | debt schedule | P0 |
| maturity_date | date | 再融资墙 | contract | P0 |
| draw_notice_period | duration | 到账 lead time | contract | P0 |
| draw_conditions | rule set | 可提款性 | contract | P0 |
| prepayment_terms | rule set | 提前还款成本 | contract | P1 |
| collateral | relation/value | 额度与回收 | contract/assets | P1 |
| lender_concentration | derived | 融资单点风险 | derived | P1 |
| cross_default_clause | graph | 传染 | debt contract | P1 |
| acceleration_clause | rule | 失败后果 | debt contract | P1 |
| refinancing_probability | distribution/time | 不是确定现金 | treasury/model | P1 |
| equity_raise_probability | distribution/time | 稀释与 lead time | board/model | P1 |
| shareholder_loan | terms | 关联融资 | contract | P1 |
| unencumbered_assets | amount/set | 金融弹性 | asset register | P1 |

---

## 11. 因子域 9：Covenant 与控制权

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| covenant_type | enum | leverage、FCC、liquidity 等 | debt contract | P0 |
| formula | versioned expression | 精确计算 | debt contract | P0 |
| threshold | curve/date | 阈值可能随时间变化 | debt contract | P0 |
| test_frequency | schedule | 测试时点 | contract | P0 |
| cure_right | rule set | 补救权 | contract | P1 |
| cure_period | duration | 行动窗口 | contract | P1 |
| reporting_deadline | date | 技术性违约 | contract | P1 |
| headroom | distribution | 预测空间 | engine | P0 |
| breach_probability | distribution/time | 场景结果 | engine | P0 |
| waiver_probability | distribution | 贷款人反应 | model/manual | P1 |
| waiver_fee | distribution | 现金成本 | history/lender | P1 |
| draw_freeze_effect | rule | 可用流动性变化 | contract | P0 |
| acceleration_effect | rule | 到期变化 | contract | P1 |
| control_right_shift | state transition | 决策权限变化 | contract | P1 |
| cross_default_edges | graph | 多设施传染 | contracts | P1 |

Formula 必须由合同人工验证；GPT 可以提取候选条款，但不能成为最终权威。

---

## 12. 因子域 10：CapEx、项目与资产可逆性

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| capex_commitment | event schedule | 已承诺现金 | PO/project | P0 |
| project_stage | state | 可取消程度 | project system | P1 |
| cancellation_cost | function | 推迟代价 | contract | P1 |
| maintenance_flag | bool | 不做会否停产 | operations | P0 |
| growth_flag | bool | 未来收入作用 | finance | P1 |
| expected_cash_benefit | distribution | 价值权衡 | business case | P1 |
| asset_reversibility | ordinal/distribution | 金融弹性 | finance/model | P1 |
| liquidation_value | distribution/time | 紧急现金 | asset market | P2 |
| implementation_lead_time | distribution | 收益生效 | project | P1 |
| dependency_graph | graph | 与收入/合规关系 | project | P1 |
| sunk_cost | decimal | 决策背景但不误导 | GL | P1 |
| option_to_defer | structured | 延迟价值 | finance | P1 |

建模：

- action score 使用增量 NPV，不因 sunk cost 偏误。
- maintenance CapEx 不能与可选增长 CapEx 同等延期。
- 可逆性进入金融弹性和 MVB 防御成本。

---

## 13. 因子域 11：多实体、跨币种与内部资金

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| legal_entity | relation | 现金法律边界 | entity master | P0 |
| functional_currency | ISO code | 会计基础 | GL | P1 |
| account_currency | ISO code | 原币 | bank | P0 |
| intercompany_balance | decimal/pair | 内部债权债务 | GL | P1 |
| transfer_capacity | decimal/time | 可调拨金额 | treasury/legal | P1 |
| transfer_lead_time | distribution | 到账时间 | bank/treasury | P1 |
| withholding_tax | formula | 转移成本 | tax | P2 |
| capital_control | rule | 可行性 | legal | P2 |
| cash_pool_rule | rule set | sweeping/notional | bank contract | P1 |
| guarantee_link | graph | 传染 | legal/debt | P1 |
| fx_exposure | amount/currency/time | 估值和结算风险 | engine | P1 |
| hedge_contract | structured | 对冲现金流 | treasury | P1 |
| hedge_collateral_call | distribution | 尾部流动性 | contract/market | P2 |

不得在集团总现金层面掩盖实体级破产或资金隔离。

---

## 14. 因子域 12：或有事项与表外风险

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| litigation_exposure | distribution/time | 潜在流出 | legal | P1 |
| warranty_claims | distribution | 未来现金 | operations/history | P2 |
| refunds_returns | distribution | 收入冲回/现金流出 | commerce | P1 |
| chargebacks | distribution | 支付风险 | processor | P1 |
| guarantees | graph/amount | 关联违约传染 | legal | P1 |
| letters_of_credit | amount/expiry | 受限额度 | bank | P1 |
| lease_commitments | schedule | 合同现金 | lease system | P1 |
| take_or_pay | schedule | 最低采购 | contract | P1 |
| insurance_recovery | distribution/lag | 缓解但非确定现金 | insurer | P2 |
| regulatory_fine | scenario distribution | 低频尾部 | legal/compliance | P2 |
| data_breach_cost | scenario distribution | 运营尾部 | security | P2 |
| margin_call | distribution/time | 市场触发流出 | treasury | P2 |

任何保险、赔偿或融资缓解都按到账时间和回收概率计入，不立即净额抵销损失。

---

## 15. 因子域 13：交易对手网络与传染

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| counterparty_role | multi-enum | 客户/供应商/银行等 | master | P0 |
| gross_exposure | amount/time | 总暴露 | AR/AP/debt | P0 |
| nettable_exposure | amount/rule | 可净额部分 | contract | P1 |
| concentration_share | derived | 单点风险 | engine | P0 |
| sector_country | categorical | 共同因子 | master | P1 |
| credit_state | hidden/observed state | 偿付能力 | model/data | P1 |
| dependency_criticality | ordinal | 运营传染 | owner | P0 |
| alternative_count | integer | 替代能力 | procurement/sales | P1 |
| switching_cost | distribution | 防御代价 | owner/model | P1 |
| contagion_edges | graph | 共同供应/银行/客户 | graph | P1 |
| wrong_way_risk | bool/measure | 需要资金时缓解方也恶化 | model | P2 |
| information_latency | duration | 风险发现延迟 | data | P1 |

网络指标：

- Top-1、Top-5 暴露；
- weighted degree；
- betweenness / critical path；
- 最小割集；
- 单一支付轨道、银行和供应商依赖；
- common-factor exposure。

---

## 16. 因子域 14：运营容量与业务连续性

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| capacity_units | quantity/time | 可交付能力 | operations | P0 |
| utilization | distribution/time | 收入和成本 | operations | P0 |
| bottleneck | relation | 交付限制 | operations | P1 |
| backlog | quantity/value | 未来交付 | order system | P0 |
| service_level | measure | 客户流失前兆 | operations | P1 |
| critical_vendor | relation | 停供传播 | procurement | P0 |
| critical_system | relation | 云/支付/物流 | IT/operations | P0 |
| shutdown_threshold | rule | 现金动作的业务后果 | owner | P1 |
| recovery_time | distribution | 中断持续 | BCP | P1 |
| lost_revenue_function | function | 业务中断现金影响 | model | P1 |
| minimum_staffing | quantity | 裁员约束 | operations | P1 |
| delivery_milestone | events | 开票前置 | project | P0 |

业务连续性指标是硬约束或 guardrail，不只是“关系分”。

---

## 17. 因子域 15：关系、行为与谈判

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| trust_state | bounded state | 未来合作概率 | model | P0 |
| promise_kept_count | integer | 记忆更新 | event log | P0 |
| promise_broken_count | integer | 记忆更新 | event log | P0 |
| bargaining_power | state | 条款范围 | model/owner | P1 |
| outside_option | structured | 拒绝后的替代 | owner/model | P1 |
| liquidity_need | hidden distribution | 对手方容忍度 | model | P1 |
| risk_tolerance | bounded state | 接受概率 | NPC policy | P1 |
| communication_quality | assessed evidence | 关系更新 | interaction | P1 |
| response_latency | distribution | 谈判 lead time | history | P0 |
| authority_limit | rule | NPC 能否接受 | policy | P0 |
| acceptable_terms | private bounds | 谈判可行域 | policy | P0 |
| reciprocity_memory | event set | 长期博弈 | event log | P1 |

注意：

- GPT 生成对话，但政策状态和可接受边界由系统控制。
- 不声称心理状态是“真实测量”；它是行为一致性模型。
- 高风险现实沟通由人类批准。

---

## 18. 因子域 16：宏观、市场与支付基础设施

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| policy_rate | scenario path | 浮息债务 | market | P1 |
| yield_curve | scenario path | 再融资和估值 | market | P2 |
| fx_rate_path | correlated path | 多币种现金 | market/model | P1 |
| inflation | scenario path | 成本与工资 | market/model | P1 |
| sector_demand | latent factor | pipeline/回款 | model | P0 |
| unemployment/labor_cost | factor | 招聘和工资 | market | P2 |
| commodity_price | path | 制造/物流 | market | P2 |
| customer_default_factor | latent | AR 共同冲击 | model | P1 |
| supplier_stress_factor | latent | AP/供应风险 | model | P1 |
| bank_credit_factor | latent | 授信可得性 | model | P1 |
| payment_rail_outage | event process | 结算失败 | scenario | P1 |
| holiday_calendar | calendar | 日期滚动 | official/bank | P0 |
| regulatory_change | scenario | 新义务 | legal | P2 |

相关性由潜变量或明确情景定义，不允许所有冲击默认独立。

---

## 19. 因子域 17：治理、权限与执行

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| decision_right | relation | 谁能决定 | policy | P0 |
| approval_threshold | amount/rule | 何时升级 | policy | P0 |
| approval_chain | ordered graph | 动作 lead time | policy | P0 |
| approver_availability | calendar | 现实延迟 | calendar | P1 |
| action_lead_time | distribution | 生效时点 | history/owner | P0 |
| execution_probability | distribution | 不是点击即生效 | model | P0 |
| action_reversibility | ordinal | 选择权 | owner/model | P1 |
| segregation_of_duties | rule | 控制 | policy | P1 |
| human_confirmation | bool/rule | 高风险拦截 | policy | P0 |
| action_status | state machine | proposed→approved→executed | workflow | P0 |
| evidence_requirements | rule set | 批准条件 | policy | P1 |
| escalation_path | graph | 危机治理 | BCP | P1 |

标准动作状态：

proposed → investigated → approved → scheduled → submitted → accepted → settled → verified

任一中间状态都不能提前计入确定现金。

---

## 20. 因子域 18：模型质量、反馈与审计

| 字段 | 类型/粒度 | 作用 | 来源 | 优先级 |
|---|---|---|---|---|
| snapshot_id | UUID | 输入固定 | system | P0 |
| model_version | semver/hash | 模型固定 | system | P0 |
| parameter_version | hash | 参数固定 | system | P0 |
| assumption_set_id | UUID | 假设固定 | system | P0 |
| scenario_id | UUID | 冲击固定 | system | P0 |
| random_seed | integer | 重放 | system | P0 |
| forecast_distribution | object/time | 预测输出 | model | P0 |
| actual_value | decimal/time | 回测 | bank/ERP | P0 |
| forecast_error | metrics | 偏差 | evaluation | P0 |
| calibration_bucket | derived | 概率校准 | evaluation | P1 |
| data_freshness | duration | 雾状态 | system | P0 |
| unreconciled_amount | decimal | 模型风险 | reconciliation | P0 |
| override_count | integer | 人工依赖 | audit | P1 |
| override_accuracy | metric | 经验学习 | evaluation | P1 |
| drift_measure | metric | 分布变化 | monitoring | P1 |
| replay_status | enum | 可重放性 | audit | P0 |
| tool_call_trace | event set | AI 审计 | agent | P0 |
| authorization_trace | event set | 权限审计 | workflow | P0 |

---

## 21. 五类不确定性

| 类型 | 例子 | 表达方式 | 禁止做法 |
|---|---|---|---|
| Occurrence | 商机是否成交 | Bernoulli/transition | 乘一个模糊“信心系数” |
| Timing | 发票何时收款 | survival/time distribution | 只给预计日期 |
| Amount | 税款、退款金额 | continuous/discrete distribution | 用固定 worst case 替代分布 |
| Dependency | 多客户同时延迟 | latent factor/copula/scenario | 默认独立 |
| Epistemic | 数据缺失、模型未知 | parameter interval/evidence state | 把 unknown 当 zero |

---

## 22. 状态转移与事件类型

### 22.1 权威事件

- BankBalanceObserved
- InvoiceIssued
- InvoiceDisputed
- PaymentPromised
- PaymentInitiated
- PaymentSettled
- BillApproved
- PayrollSubmitted
- DebtDrawRequested
- DebtDrawSettled
- CovenantTested
- CovenantWaived
- ContractAmended
- OrderWon
- DeliveryAccepted
- TaxFiled
- TaxPaid
- ActionApproved
- ActionFailed
- DataReconciled

### 22.2 预测事件

预测事件拥有 distribution 和 scenario dependency。它不能改写真实快照；只在某个 SimulationRun 中实例化为路径事件。

### 22.3 关系事件

- PromiseKept
- PromiseBroken
- TermsConceded
- EarlyPaymentGranted
- SupplyInterrupted
- CommunicationEscalated

关系事件只通过明确的 transition function 改变策略状态。

---

## 23. 数据健康评分不是单一黑箱

对每个现金流节点分别显示：

| 维度 | 计算 |
|---|---|
| Completeness | 必需字段已观察比例 |
| Freshness | as_of_at 距当前时间 |
| Reconciliation | 与权威来源的差额 |
| Lineage | 是否可追溯到原始记录 |
| Ownership | 假设是否有责任人和到期日 |
| Stability | 近期 override 和变化频率 |

全局只做汇总导航，决策时必须回到节点级证据。

---

## 24. 行业覆盖矩阵

| 因子域 | SaaS | 零售/电商 | 制造 | 项目服务 | Marketplace/FinTech |
|---|---:|---:|---:|---:|---:|
| Cash/accounts | 核心 | 核心 | 核心 | 核心 | 核心+隔离 |
| AR | 核心 | 较低/批发核心 | 核心 | 核心 | 视模式 |
| Pipeline/order | 核心 | demand/订单 | backlog | 核心 | volume |
| AP | cloud/vendor | inventory/vendor | 核心 | contractor | bank/processor |
| Inventory/WIP | 不适用 | 核心 | 核心 | WIP | 不适用 |
| Payroll/capacity | 核心 | 核心 | 核心 | 核心 | 核心 |
| Tax/statutory | 核心 | 销售税核心 | 核心 | 核心 | 监管核心 |
| Debt/covenant | 公司相关 | 公司相关 | 常重要 | 公司相关 | 常重要 |
| Multi-currency | 公司相关 | 跨境重要 | 跨境重要 | 公司相关 | 常重要 |
| Contingent | SLA/refund | return/chargeback | warranty | dispute | fraud/chargeback |
| Processor reserve | 较低 | 核心 | 较低 | 较低 | 核心 |
| Deferred revenue | 核心 | gift card | 部分 | deposit | wallet/fees |
| Operational graph | cloud/people | SKU/logistics | BOM/line | milestone/people | rail/bank |

---

## 25. Demo 公司建议

首个完整场景应选择“跨境 B2B SaaS + usage-based billing”，因为它同时容纳：

- recurring revenue 与 deferred revenue；
- enterprise invoice 与付款延迟；
- cloud minimum commitment；
- 跨币种和 payment processor reserve；
- 佣金、工资和增长 CapEx；
- revolver 与 covenant；
- 大客户集中；
- 可理解的供应商/客户/银行 NPC。

但 UI 可在场景选择器中展示其余四个行业包为可加载世界，以证明 schema 不是只服务一个故事。

---

## 26. 完备性审计清单

在声称“真实数字孪生”前必须全部回答：

1. 是否区分利润、收入、发票、到期和现金？
2. 是否有实体、币种、账户和受限现金边界？
3. 是否处理结算 lag、cutoff、节假日和在途项目？
4. 授信是否按 covenant 和借款基数动态可得？
5. 是否模拟 AR/AP/库存动作的二阶影响？
6. 是否有 payroll、tax、debt 和 critical service 硬失败？
7. 是否处理客户、供应商、银行集中和共同因子？
8. 是否有或有事项、退款、拒付、保证和跨违约？
9. 是否表达发生、时间、金额、相关和认知不确定性？
10. 是否记录每个假设的来源、责任人和到期日？
11. 是否能以 snapshot、version、scenario、seed 重放？
12. 是否回测概率校准，而不仅是点预测误差？
13. 是否有第 92–365 天 shadow tail？
14. GPT 是否被禁止直接算账、判 covenant 和执行资金？
15. 行动是否有 lead time、批准、成功率和可逆性？
16. 关系状态是否通过结构化事件更新？
17. MVB 是否满足会计、合同、时间和概率可行性？
18. 是否明确行业包和不适用字段，而不是把缺失当零？

只有全部通过，才能称为“可审计的流动性数字孪生”；否则只是高级 scenario dashboard。

