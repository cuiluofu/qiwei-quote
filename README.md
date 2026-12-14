# 启维报价

给招生老师用的手机报价工具：选年级、课程、缴费日期，自动算出优惠后的价格和明细，可以对比 2–3 个方案、复制文字、生成报价海报图片（长按保存发给家长）。

## 结构

- `src/engine/quote.ts`：计价引擎。固定顺序：原价 → 定价（多科价 / 整期特价 / 打包价）→ 折扣（早报、同科连报，相乘）→ 立减 → 抹零。
- `src/engine/suggest.ts`：推荐（再加一科、寒春连报、凑满课时门槛、早报截止前后对比）。
- `src/config/2027-winter-spring.json`：2027 寒春的课程、价格和活动。引擎不写死任何活动，日常改价在教务后台（`#/admin`）进行，这个文件只是首次部署的初始数据。由 `scripts/build-config-2027.mjs` 生成。
- `src/lib/present.ts`、`src/components/Poster.vue`：给家长看的文字和海报，与计价共用同一份结果。
- `tests/golden-cases.json`：教务确认过的基准算例。

## 已确认的口径（开关在配置里）

- 截止日当天仍享早报；只在最后一步抹零（`rounding: { mode: "floor", at: "end" }`）。
- 寒假、春季分开数科数；4 科及以上同 3 科价。
- 同科寒春连报 95 折只打两期都报的科目，两期都打。
- 校长班不参加任何优惠，也不计入多科科数（`promo: false, countsForMulti: false`）。
- 一对一与一对多课时不合并算满额折扣（`poolWithinStage: false`）。

## 运行

```
npm install
npm run dev        # 本地预览
npm test           # 跑基准算例
npm run build      # 生成 dist/，可部署到任意静态托管
```

可选：构建时设置 `VITE_ACCESS_CODE=xxxx`，打开页面需要输入访问码。

## 教务后台与部署

- 教务后台：网址后加 `#/admin`。本地演示模式密码默认 `qiwei`（`VITE_LOCAL_ADMIN_PASSWORD` 可改），数据存在浏览器里。
- 部署到 CloudBase：见 `DEPLOY.md`。教务操作：见 `教务使用说明.md`。
