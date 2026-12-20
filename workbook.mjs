import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const dir=process.argv[2]??process.cwd(), out=(x)=>path.join(dir,x);
const data=JSON.parse(await fs.readFile(out('decisions.json'),'utf8'));
const rows=(await fs.readFile(out('invoice_sample.csv'),'utf8')).trim().split(/\r?\n/).slice(1).map(l=>l.split(',').map((v,i)=>i===1?v:+v));
const wb=Workbook.create({defaultFont:'Helvetica Neue'});
const summary=wb.worksheets.add('Summary'), calc=wb.worksheets.add('Line review'), raw=wb.worksheets.add('Sample inputs');
const put=(s,r,v)=>{s.getRange(r).values=v}, form=(s,r,v)=>{s.getRange(r).formulas=v};
const header=(s,r)=>{s.getRange(r).format={fill:'#293B4A',font:{color:'#FFFFFF',bold:true,name:'Helvetica Neue',size:10}}};
for(const [s,title,last] of [[summary,'Fee Waiver Ledger | Invoice review','G'],[calc,'Line review | Sample reconciliation','I'],[raw,'Original data | Sample input','H']]){
 s.showGridLines=false;s.getRange('A:A').format.columnWidth=2;
 s.getRange('B:'+last).format.columnWidth=17;
 s.getRange('B2:'+last+'2').merge();put(s,'B2',[[title]]);
 s.getRange('B2').format.font={bold:true,size:14,color:'#1F3446'};
 s.getRange('B2:'+last+'2').format.borders={bottom:{style:'thin'}};
 put(s,'B3',[[s.name]]);
}
put(summary,'B5:C7',[['Tolerance, cents',0],['Sample lines flagged',null],['Sample gross flagged, USD',null]]);
summary.getRange('B:B').format.columnWidth=28;summary.getRange('C5').format.fill='#DDEEFF';summary.getRange('C5').format.font.color='#124B9E';
summary.getRange('C5').dataValidation={rule:{type:'whole',operator:'between',formula1:0,formula2:10000000}};
form(summary,'C6:C7',[['=SUM(\'Line review\'!H6:H133)'],['=SUM(\'Line review\'!I6:I133)/100']]);summary.getRange('C7').setNumberFormat('$#,##0.00');
summary.getRange('B9:G9').merge();put(summary,'B9',[['Full-population snapshots | 6,000,000 synthetic lines · rule: absolute variance > tolerance']]);
put(summary,'B10:G10',[['Tolerance (USD)','Review count','Overbilled','Underbilled','Gross USD','Net USD']]);header(summary,'B10:G10');
put(summary,'B11:G14',data.thresholds_cents.map(t=>{let d=data.scenarios.All[t];return [t/100,d.review,d.over,d.under,d.absolute_cents/100,d.net_cents/100]}));
summary.getRange('B11:B14').setNumberFormat('$#,##0.00');summary.getRange('F11:G14').setNumberFormat('$#,##0.00');summary.getRange('C11:E14').setNumberFormat('#,##0');
summary.getRange('B16:G16').merge();put(summary,'B16',[['Edit the blue cell to recalculate the 128-line sample. Full-population snapshots are fixed.']]);
put(raw,'B5:H5',[['Line ID','Service','Account ID','Day index','List (¢)','Waiver (¢)','Posted (¢)']]);header(raw,'B5:H5');
put(raw,'B6:H133',rows);raw.freezePanes.freezeRows(5);
put(calc,'B5:I5',[['Line ID','Service','List (¢)','Waiver (¢)','Posted (¢)','Variance (¢)','Review flag','Gross held (¢)']]);header(calc,'B5:I5');
form(calc,'B6:I133',rows.map((_,i)=>{const j=i+6;return [`='Sample inputs'!B${j}`,`='Sample inputs'!C${j}`,`='Sample inputs'!F${j}`,`='Sample inputs'!G${j}`,`='Sample inputs'!H${j}`,`=F${j}-(D${j}-E${j})`,`=IF(ABS(G${j})>Summary!$C$5,1,0)`,`=ABS(G${j})*H${j}`]}));
calc.freezePanes.freezeRows(5);
for(const t of [0,1000,2500,5000,0]){
 put(summary,'C5',[[t]]);wb.recalculate();
 const diffs=rows.map(r=>Math.abs(r[6]-(r[4]-r[5]))).filter(n=>n>t);
 assert.equal(summary.getRange('C6').values[0][0],diffs.length);
 assert.equal(summary.getRange('C7').values[0][0],diffs.reduce((a,b)=>a+b,0)/100);
}
const xlsx=await SpreadsheetFile.exportXlsx(wb);await xlsx.save(out('Fee-Waiver-Ledger.xlsx'));
const img=await wb.render({sheetName:'Summary',range:'A1:G17',scale:1,format:'png'});await fs.writeFile(out('Fee-Waiver-Ledger-Preview.png'),new Uint8Array(await img.arrayBuffer()));
console.log('Driver parity at all four thresholds; saved XLSX and rendered summary');
