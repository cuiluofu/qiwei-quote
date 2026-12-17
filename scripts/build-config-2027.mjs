import { writeFileSync, readFileSync } from 'node:fs'
import { syllabi as syllabiSrc } from './syllabi-2027.mjs'
const out = process.argv[2]
const grades = [
  ['p1','一年级','primary'],['p2','二年级','primary'],['p3','三年级','primary'],['p4','四年级','primary'],['p5','五年级','primary'],['p6','六年级','primary'],
  ['g7','初一','junior'],['g8','初二','junior'],['g9','初三','junior'],
  ['g10','高一','senior'],['g11','高二','senior'],['g12','高三','senior'],
].map(([id,name,stage])=>({id,name,stage}))
const modes = [['1v1','一对一'],['1v2','一对二'],['1v3','一对三'],['1v4','一对四'],['1v5','一对五'],['group','小组课（3-6人）']].map(([id,name])=>({id,name}))
const table = { p:[180,140,130,120,110,100], g7:[220,170,160,150,140,130], g8:[240,170,160,150,140,130], g9:[260,190,180,170,160,150],
  g10:[300,210,200,190,180,170], g11:[300,210,200,190,180,170], g12:[340,230,220,210,200,190] }
const personalPrices = []
for (const g of grades) {
  const row = table[g.stage==='primary' ? 'p' : g.id]
  modes.forEach((m,i)=>personalPrices.push({grade:g.id, mode:m.id, hourly:row[i]}))
}
const courses = []
const C = (grade, term, subject, lessons, unitPrice, extra={}) => {
  const tn = {winter:'寒假',spring:'春季',camp:'集训'}[term]
  const gname = grades.find(g=>g.id===grade).name
  courses.push({ id:`${grade}-${term}-${extra.idSuffix ?? subject}`, grade, term, subject,
    name: extra.name ?? `${gname}${tn}${subject}`, lessons, unitPrice, promo: extra.promo ?? true,
    countsForMulti: extra.countsForMulti ?? true, ...(extra.priceLock?{priceLock:true}:{}), ...(extra.note?{note:extra.note}:{}) })
}
// 小学
C('p3','spring','思维数学',16,100)
C('p4','winter','思维数学',9,100); C('p4','spring','思维数学',15,100)
C('p5','winter','思维数学',9,100); C('p5','winter','阅读理解与写作',9,100)
C('p5','spring','思维数学',16,100); C('p5','spring','阅读理解与写作',16,100)
for (const g of ['p4','p5','p6']) C(g,'spring','英语语法与阅读',15,100,{countsForMulti:false})
// 初中
const jr = { g7:{price:100, w:['语文','数学','英语','物理','化学'], s:['语文','数学','英语','物理'], sl:18, boss:160},
             g8:{price:110, w:['语文','数学','英语','物理','化学'], s:['语文','数学','英语','物理','化学'], sl:18, boss:180},
             g9:{price:120, w:['语文','数学','英语','物理','化学'], s:['语文','数学','英语','物理','化学'], sl:15, boss:200} }
for (const [g,d] of Object.entries(jr)) {
  d.w.forEach(s=>C(g,'winter',s,15,d.price))
  for (const s of d.s) {
    if (g === 'g9' && (s === '物理' || s === '化学')) {
      // 价格表：初三春季物理、化学 = 自招 11 节 + 等级考 4 节，分开选
      C(g,'spring',s,11,d.price,{name:`初三春季${s}（自招）`})
      C(g,'spring',s,4,d.price,{idSuffix:`${s}等级考`,name:`初三春季${s}（等级考）`})
    } else C(g,'spring',s,d.sl,d.price)
  }
  const bossNote = '校长班，不参加任何优惠活动'
  C(g,'winter','数学',15,d.boss,{idSuffix:'校长班数学',name:`${grades.find(x=>x.id===g).name}寒假校长班数学`,promo:false,countsForMulti:false,priceLock:true,note:bossNote})
  C(g,'spring','数学',d.sl,d.boss,{idSuffix:'校长班数学',name:`${grades.find(x=>x.id===g).name}春季校长班数学`,promo:false,countsForMulti:false,priceLock:true,note:bossNote})
}
C('g9','camp','物理自招集训',1,900,{promo:false,countsForMulti:false,name:'初三物理自招集训',note:'集训独立计价'})
C('g9','camp','化学自招集训',1,900,{promo:false,countsForMulti:false,name:'初三化学自招集训',note:'集训独立计价'})
C('g9','camp','中考语数英集训',1,2160,{promo:false,countsForMulti:false,name:'初三中考语数英集训（三科）',note:'集训独立计价'})
// 高中
for (const g of ['g10','g11']) { for (const s of ['化学','物理','数学','英语']) C(g,'winter',s,12,160); C(g,'spring','数学',19,160) }
C('g12','winter','数学',8,200,{name:'高三寒假数学冲刺班'}); C('g12','spring','数学',14,200,{name:'高三春季数学培优班'})
C('g12','spring','数学春考',11,200,{name:'高三数学春考班',countsForMulti:false})

const rules = []
// 多科价写成“每节减多少元”（价格表：原价 a，2 科 b，3 科及以上 c → 减 a-b、a-c），改课程原价会自动带动
const tiers = (a,b,c)=>[{minSubjects:1,off:0},{minSubjects:2,off:a-b},{minSubjects:3,off:a-c}]
// 多科价
rules.push({type:'multiSubject',name:'五年级寒假多科价',grade:'p5',term:'winter',until:'2027-01-25',tiers:[{minSubjects:1,off:0},{minSubjects:2,off:4}]})
rules.push({type:'multiSubject',name:'五年级春季多科价',grade:'p5',term:'spring',until:'2027-02-28',tiers:[{minSubjects:1,off:0},{minSubjects:2,off:4}]})
for (const [g,p] of [['g7',[100,96,92]],['g8',[110,106,102]],['g9',[120,116,112]]]) {
  rules.push({type:'multiSubject',name:'寒假多科价',grade:g,term:'winter',until:'2027-01-25',tiers:tiers(...p)})
  rules.push({type:'multiSubject',name:'春季多科价',grade:g,term:'spring',until:'2027-02-28',tiers:tiers(...p)})
}
for (const g of ['g10','g11']) rules.push({type:'multiSubject',name:'寒假多科价',grade:g,term:'winter',until:'2027-01-31',tiers:tiers(160,156,152)})
// 特价 / 打包
for (const g of ['p4','p5','p6']) rules.push({type:'coursePrice',name:'春季英语整期优惠价',courseId:`${g}-spring-英语语法与阅读`,total:1380,until:'2027-03-07'})
rules.push({type:'coursePrice',name:'高一春季数学优惠价 156 元/节',courseId:'g10-spring-数学',total:2964,until:'2027-02-28'})
rules.push({type:'coursePrice',name:'高三寒假冲刺优惠价',courseId:'g12-winter-数学',total:1500,until:'2027-02-01'})
rules.push({type:'coursePrice',name:'自招集训单科优惠价',courseId:'g9-camp-物理自招集训',total:800,until:'2027-04-25'})
rules.push({type:'coursePrice',name:'自招集训单科优惠价',courseId:'g9-camp-化学自招集训',total:800,until:'2027-04-25'})
rules.push({type:'bundle',name:'物化自招集训两科优惠价',courseIds:['g9-camp-物理自招集训','g9-camp-化学自招集训'],total:1500,until:'2027-04-25'})
rules.push({type:'coursePrice',name:'语数英三科打包价',courseId:'g9-camp-中考语数英集训',total:1860,until:'2027-05-30'})
// 早报
const eb = (grades_, until) => rules.push({type:'earlyBird',name:'早报',grades:grades_,terms:['winter','spring'],rate:0.92,until})
eb(['p3','p4','p5','p6'],'2026-12-20'); eb(['g7','g10'],'2027-01-10'); eb(['g8','g11'],'2026-12-31'); eb(['g9','g12'],'2026-12-27')
// 寒春连报
rules.push({type:'crossTerm',name:'同科寒春连报',grades:['p4','p5','g7','g8','g9'],terms:['winter','spring'],rate:0.95,until:'2027-01-25'})
rules.push({type:'crossTerm',name:'寒春连报立减',grades:['g10','g11'],terms:['winter','spring'],subjects:['数学'],amountOff:100,until:'2027-01-31'})
rules.push({type:'crossTerm',name:'寒春连报立减',grades:['g12'],terms:['winter','spring'],subjects:['数学'],amountOff:180,until:'2027-02-01'})
// 个性化课程量折
rules.push({type:'volume',name:'一次缴费满额',tiers:[{minHours:20,rate:0.96},{minHours:60,rate:0.92}],poolWithinStage:false})

// 课程大纲单独成文件（和价格版本分开存）
const syllabi = syllabiSrc.map(({ courses: ids, ...s }) => {
  for (const id of ids) if (!courses.some(x => x.id === id)) throw new Error('大纲挂的课程不存在 ' + id)
  return { ...s, courseIds: ids, status: ids.length ? 'live' : 'draft' }
})
writeFileSync(new URL('../src/config/syllabi-2027.json', import.meta.url), JSON.stringify(syllabi, null, 2))
rules.forEach((r, i) => { r.id = `r${String(i + 1).padStart(2, '0')}` })
const golden = JSON.parse(readFileSync(new URL('../tests/golden-cases.json', import.meta.url)))
const cases = golden.map(c => ({ id: `c${c.id}`, desc: c.desc, payDate: c.payDate, courseIds: c.courseIds, ...(c.personal ? { personal: c.personal } : {}), expected: c.expected, source: c.source }))
writeFileSync(out, JSON.stringify({ version:'2027-寒春-v1', title:'2027 寒春价格', rounding:{mode:'floor',at:'end'},
  grades, personalModes:modes, courses, personalPrices, rules, cases }, null, 2))
console.log(courses.length, 'courses', rules.length, 'rules')
