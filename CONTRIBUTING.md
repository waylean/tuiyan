# Contributing to Tuiyan（推衍）

欢迎提交新的真实事件世界线案例、领域账本模板、检索渠道优化与 Bug 修复！

## 5 分钟贡献一个新案例（`.worldline.json`）

Tuiyan 的所有内置案例全部解耦存放在 `public/scenarios/` 中，无需修改引擎核心代码即可扩展：

1. 复制 `public/scenarios/svb_48h_run.worldline.json` 作为模板，重命名为 `public/scenarios/<your_case_id>.worldline.json`。
2. 编辑以下核心字段：
   - `meta`：事件标题、起止日期、视图名称与种子；
   - `factions` / `nodes` / `edges` / `nodeKindLabels`：阵营、节点网络与领域专属节点词典；
   - `ledger`（推荐）：用零 `eval` 安全表达式定义真实物理存量（如票房亿元、现金储备、选票席位）与红线触发器；
   - `meters` / `relationships` / `endings`：核心指标、关系倒戈条件与分叉终局。
3. 在 `public/scenarios/index.json` 中登记该案例的元信息。
4. 本地验证：
   ```bash
   npm test
   npm run build
   ```
5. 发起 Pull Request，CI 会自动执行 Schema、AST 表达式与单元测试校验。

## 开发规范

- 严禁在表达式或规则求值中使用 `eval()` 或 `new Function()`，所有动态公式必须经由 `src/schema/expr-engine.ts` 安全编译。
- 保持零冗余运行时依赖原则（新增生产依赖需在 PR 中说明必要性）。
- 遵循 `DESIGN.md` 中的黑白高对比仪器视觉规范（零圆角、克制语义色）。
