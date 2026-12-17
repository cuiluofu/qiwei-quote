# 架构说明

一句话：**算钱的逻辑和界面完全分开**。算钱在 `src/engine/`（纯 TypeScript，不依赖 Vue），界面只负责展示和收集输入。所有价格、活动都在配置里，教务在后台改，代码里不写死任何年级、价格、日期。

## 目录

```
src/
  engine/              计价核心（纯函数，不引 Vue/Vant，全部有测试）
    types.ts           数据结构：课程、6 种规则、报价输入/输出
    quote.ts           计价流水线：原价 → 定价 → 折扣 → 立减 → 抹零
    suggest.ts         推荐：再加一科、同科连报、凑课时、早报截止前后
    validate.ts        发布前检查 + 算例核对
    diff.ts            两个版本之间“改了什么”
    normalize.ts       旧数据升级（读入时自动做）
    courses.ts         合班课：课程对哪些年级开放、按学生年级参与优惠
    terms.ts           学期定义（寒/春/暑/秋/集训）和可连报的两期
    format.ts          金额、日期格式
  syllabus/            课程大纲（和计价无关，可整块拿掉）
    theme.ts           学科配色、年级强调色
    motifs.ts          学科图形库，按内容关键词挑图
    parse.ts           粘贴/PDF 文字 → 课程安排
    pdf.ts             读 PDF、压缩图片（后台按需加载 pdf.js）
    blank.ts           新建大纲的默认内容
    check.ts           大纲保存前的检查（没挂课、文案待确认等）
    ai.ts              “AI 帮我写”的提示词和结果解析
  lib/
    store.ts           数据存取：CloudBase 或本机演示，两种实现同一接口
    present.ts         给家长看的文案：优惠汇总、课程摘要、文字版、寄语
    caseCode.ts        “价格不对”的算例码
  quote/               老师报价页
    state.ts           页面全部状态和操作（provideQuote / useQuote）
    output.ts          生成海报图片、复制文字
    local.ts           存本机的小设置
    parts/*.vue        11 个界面块：访问码、顶部、学员、年级日期、选课、报价卡、推荐、底部条、对比、发给家长、复制兜底
    quote.css          样式，全部挂在 .qa 下
  admin/               教务后台
    state.ts           登录、草稿自动保存、检查、发布、回退（provideAdmin / useAdmin）
    rules.ts           新建规则的默认值
    tabs/*.vue         7 个标签页 + 3 个共用小件（年级条、年级多选、规则卡片）
    CheckSheet.vue     检查并发布
    HistorySheet.vue   历史版本与回退
    syllabus/          课程大纲管理（和价格版本分开：每份大纲单独保存、上线/下线）
      state.ts         列表、保存、删除、导入内置大纲
      SyllabusPage.vue 大纲列表、上传 PDF/图片
      SyllabusEditor.vue 编辑一份大纲：挂哪些课、AI 起草、预览
    admin.css          样式，全部挂在 .adm 下
  components/Poster.vue  海报（在页面外渲染再截图，不受页面样式影响）
  components/SyllabusCard.vue    大纲图（统一模板，同样在页面外渲染再截图；样式类名都带 sy- 前缀）
  components/SyllabusPreview.vue 大纲预览（后台、老师端共用）
  config/              首次部署用的初始价格和整理好的大纲（由 scripts/ 生成）
cloudfunctions/qiwei-admin/  云函数：草稿读写、发布、大纲保存/删除（检查教务白名单）
tests/                 91 个测试：基准算例、改价、推荐、暑秋、校长班锁价、后台默认值……
```

## 依赖方向（只能从上往下引用）

```
界面（quote/parts、admin/tabs）
   ↓
状态（quote/state、admin/state）
   ↓
文案与存取（lib/present、lib/store）
   ↓
计价核心（engine/）——不引用上面任何一层
```

## 常见扩展怎么做

| 想做的事 | 改哪里 |
|---|---|
| 改价格、加课、加活动 | 不用改代码，教务后台里改 |
| 新增一个学期类型 | `engine/terms.ts` 加一行；`engine/types.ts` 的 `Term` 加一个值 |
| 新增一种优惠 | `engine/types.ts` 加一种规则 → `engine/quote.ts` 流水线里加一步 → `engine/validate.ts` 加检查 → `admin/rules.ts` 加默认值 → `admin/tabs/` 加一个标签页 → 补测试 |
| 大纲加一个学科配色 / 一种图形 | `syllabus/theme.ts` 加一行 / `syllabus/motifs.ts` 的 `MOTIFS` 加一项（关键词 + 头部图 + 小图标） |
| 大纲模板加一个区块 | `engine/types.ts` 的 `Syllabus` 加字段 → `components/SyllabusCard.vue` 显示 → `admin/syllabus/SyllabusEditor.vue` 编辑 |
| 课程对多个年级开放（合班课） | 已有：`ClassCourse.alsoFor` + `QuoteInput.grade`，判断统一走 `engine/courses.ts` 的 `openTo/asStudent`，不要在别处再写 `c.grade === grade` |
| 课程加一个属性（像“老生锁价”） | `types.ts` 加字段 → `quote.ts` 用它 → `admin/tabs/CoursesTab.vue` 加开关 → `diff.ts` 加显示名 → 旧数据需要默认值的话在 `normalize.ts` 里补 |
| 老师页加一块功能 | `quote/state.ts` 加状态/操作 → `quote/parts/` 新建一个组件 → 在 `quote/QuoteApp.vue` 里摆上 |
| 海报改样式 | `components/Poster.vue`（数据来自 `lib/present.ts`，和文字版共用） |
| 换存储（比如不用 CloudBase） | 在 `lib/store.ts` 里实现同一个 `Store` 接口 |

## 约定

- 金额以 `tests/golden-cases.json` 和后台“算例”为准；改了口径要同时改算例并说明原因。
- `engine/` 里不能出现年级、价格、日期的具体值。
- 每次改动跑 `npm test` 和 `npm run build`，都通过再提交。

## 大纲为什么不放在价格配置里

大纲是陆陆续续来的。如果放在价格配置里，每加一份大纲都要发布一次价格，会多出很多没有改价的版本，回退价格时还会把大纲一起退掉。所以大纲单独存在 `syllabi` 集合，每份自己有草稿/已上线状态，“挂哪些课”记在大纲上（`courseIds`）。课程被删了，大纲上的那个 id 只是找不到课，不影响计价。
