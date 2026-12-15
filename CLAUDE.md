# 开发约定（给编程 Agent）

- 所有金额以 `tests/golden-cases.json` 为准。不得为了让测试通过而修改 expected；需要改时停下来说明原因，由负责人确认。
- 活动规则只能写在配置里，不在引擎或页面里写死任何年级、价格、日期。
- 计价顺序固定：原价 → 定价 → 折扣 → 立减 → 抹零。新增优惠类型时新增一种规则类型，并补基准算例。
- 改动后运行 `npm test` 和 `npm run build`，两者都通过再提交。
- 分层：`src/engine/` 是纯函数，不得引用 Vue/Vant/浏览器 API；界面组件只通过 `quote/state.ts`、`admin/state.ts` 取状态，不直接调 store。结构见 `ARCHITECTURE.md`。
- 样式：老师页写在 `src/quote/quote.css`（挂在 `.qa` 下），后台写在 `src/admin/admin.css`（挂在 `.adm` 下）；teleport 到 body 的弹层内容要再包一层对应的根类。
- 分层：`src/engine/` 是纯函数，不得引用 Vue/Vant/浏览器 API；界面组件只通过 `quote/state.ts`、`admin/state.ts` 取状态，不直接调 store。结构见 `ARCHITECTURE.md`。
- 样式：老师页写在 `src/quote/quote.css`（挂在 `.qa` 下），后台写在 `src/admin/admin.css`（挂在 `.adm` 下）；teleport 到 body 的弹层内容要再包一层对应的根类。
