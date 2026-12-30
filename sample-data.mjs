import workforce from './workforce.mjs';
import { evaluateTower, AVIATION_SEED, computeTurnCpm } from './v12-data.mjs';
import { schemas, columns, queryFor } from './lake-schema.mjs';

const data = {};
function seed(id, grain, rows, measure, expression, format = '#,0') {
  const [table,,expected] = schemas[id];
  const fields = columns(id);
  if (rows.length !== expected || rows.some(row => row.length !== fields.length ||
      fields.some(({text,nullable},i) => !(nullable && row[i] === null) &&
        (text ? typeof row[i] !== 'string' : !Number.isSafeInteger(row[i]))))) {
    throw Error(`Invalid seed for ${table}`);
  }
  data[id] = {table, grain, fields, rows, measure, expression:expression.replaceAll('@',`'${table}'`), format, query:queryFor(id)};
}

seed('02','month and approved reporting scope',workforce.map(r => columns('02').map(c => r[c.name])),
  'Closing FTE','IF ( COUNTROWS ( @ ) = 1, DIVIDE ( SELECTEDVALUE ( @[ClosingTicks] ), 40 ) )','0.00');
seed('03','line event relative to the first stop',[
  ['Filler','Heat spike',-14,-14,'Signal'],['Filler','Pressure drop',-4,-4,'Signal'],['Filler','Interlock',-1,-1,'Signal'],
  ['Filler','Stop 1',0,20,'Stop'],['Filler','Stop 2',10,30,'Stop'],
  ['Packing','Switch chatter',-9,-9,'Signal'],['Packing','Guard open',-2,-2,'Signal'],
  ['Packing','Stop 1',0,12,'Stop'],['Packing','Stop 2',16,26,'Stop'],
], 'Stop Count',`CALCULATE ( COUNTROWS ( @ ), @[Kind] = "Stop" )`);
const production = [[2520,2790,3010,3100],[3240,3150,2900,2980],[2890,2750,null,2850],[3010,2980,2940,3100],[3120,3210,3300,3200],[2760,2530,2410,2300]];
seed('04','line and replay hour',production.flatMap((hours,i) => hours.map((n,h) =>
  [8+h,`Line 0${i+1}`,n,3600,[12,6,9,8,4,23][i]+h,64+i*2+h])),
  'OEE','DIVIDE ( SUM ( @[ProductiveSeconds] ), CALCULATE ( SUM ( @[PlannedSeconds] ), NOT ISBLANK ( @[ProductiveSeconds] ) ) )','0.0%');
seed('05','shipment with two forecast cuts',[
  ['S-401','Rotterdam','Singapore',37,42,3,36],['S-402','Rotterdam','Dubai',28,26,1,29],['S-403','Rotterdam','Durban',44,null,-2,47],
  ['S-404','Santos','Rotterdam',39,46,-3,45],['S-405','Santos','Lagos',24,22,4,22],['S-406','Santos','Dubai',55,52,2,51],
], 'Forecast Coverage','DIVIDE ( COALESCE ( COUNT ( @[EstimateHours] ), 0 ), COUNTROWS ( @ ) )','0.0%');
seed('06','commodity delivery book, FX in EUR cents per USD',[
  ['Cocoa · Mar',400,1000,1200,1400,300,90,95],['Sugar · May',800,700,800,750,600,90,95],['Butter · Jul',500,1100,1000,1300,400,90,95],
], 'Closing EUR','SUMX ( @, @[ClosingTonnes] * ( @[MarkUSD] - @[FixedUSD] ) * @[ClosingFX] ) / 100','€#,0.00');
seed('07','deployment and grade cut, labels at version level',[[80,50,4,5],[55,52,18,20],[65,42,8,14]].flatMap(([a,b,l,d],i) =>
  ['All grades','A','B'].map((grade,j) => [['Sorter v3','Yield v5','Vision v2'][i],grade,[a,90,30][j],j?[0,90,30][j]-[2,1,14][i]:b,l,d])),
  'Total Variation','IF ( COUNTROWS ( @ ) = 1, ABS ( SELECTEDVALUE ( @[ReferencePercent] ) - SELECTEDVALUE ( @[ObservedPercent] ) ) / 100 )','0.00');
const fleets = [[[60,'Parked'],[90,'Stale'],[82,'Reserved'],[43,'Charging']],[[88,'Parked'],[68,'Parked'],[59,'Charging'],[75,'Reserved']]];
seed('08','vehicle and replay hour, demand at depot-hour level',fleets.flatMap((cars,i) => [9,10].flatMap(h => cars.map(([charge,state],j) => {
  if (h===10 && state==='Charging') { charge+=25; state='Parked'; }
  if (h===10 && state==='Stale') { charge=75; state='Parked'; }
  return [['Central','Airport'][i],h,`EV-${i+1}0${j+1}`,charge,state,h-7];
}))), 'Ready at 60 Percent','IF ( HASONEVALUE ( @[Hour] ), CALCULATE ( COUNTROWS ( @ ), @[State] = "Parked", @[Charge] >= 60 ) )');
seed('09','room in a 15 minute interval',[1,2].flatMap(f => [16,22].flatMap(h =>
  ['Studio','Meeting','Lobby','Lab'].map((room,i) => [f,h,room,[2,1,1,2][i]+(f-1)*(i%2),
    i===2?'Unknown':i===0 || (h===22 && i===3)?'Vacant':'Occupied',`M${f}${i+1}`]))),
  'Vacant kWh','CALCULATE ( SUM ( @[EnergyKWh] ), @[Occupancy] = "Vacant" )');
seed('10','ward census hour',[8,9].flatMap(h => [['East',20,25,3],['West',17,24,1],['North',15,18,2],['South',12,16,0]]
  .map(([ward,n,s,b],i) => [h,ward,h===9 && i===2?null:n+(h-8)*(i%2),s,b])),
  'Usable Occupancy','IF ( HASONEVALUE ( @[Hour] ) && COUNT ( @[Occupied] ) = COUNTROWS ( @ ), DIVIDE ( SUM ( @[Occupied] ), SUM ( @[Staffed] ) - SUM ( @[Blocked] ) ) )','0.0%');
seed('11','supply item and forecast day',[[400,300,500,300],[300,200,400,600],[500,400,300,300]].flatMap((days,i) =>
  days.map((n,j) => [['Linen','Soap','Towels'][i],j+1,j?0:[1000,1800,1400][i],j===1?700:0,n])),
  'Net Units','SUM ( @[Opening] ) + SUM ( @[Scheduled] ) - SUM ( @[Demand] )');
seed('12','category, channel and promotion alternative in cents',['Apparel','Home','Outdoor'].flatMap((cat,i) =>
  ['Store','Delivery','Collection'].flatMap((channel,j) => ['Regular','Promotion'].map((campaign,k) =>
    [cat,channel,campaign,[12000000,8000000,15500000][i],k?2400000:800000,[1200000,600000,2100000][i],[6700000,4400000,8900000][i],[600000,400000,1100000][i],[300000,1800000,600000][j],[200000,600000,200000][j]]))),
  'Contribution EUR','IF ( HASONEVALUE ( @[Campaign] ) && HASONEVALUE ( @[Channel] ), SUMX ( @, @[Gross] - @[Discount] - @[Refund] - @[ProductCost] - @[Service] - @[Fulfilment] - @[Handling] ) / 100 )','€#,0.00');
seed('13','service and knowledge cut',['09:30','10:30'].flatMap((cut,i) => [
  [cut,'Library','Conflicting','N12 closure at 08:10. N14 open at 08:40. Neither supersedes the other.',2],
  [cut,'Reading room',i?'Open':'Conflicting',i?'N21 v2 at 10:15 withdrew the closure. The v1 copy is not independent.':'N21 v1 closed at 09:05. N22 open at 09:10.',i?0:2],
  [cut,'Archives','Unknown','No current notice. Silence does not confirm closure.',0],
  [cut,'Bookmobile','Open','N31 route reported open at 08:50.',0],
]), 'Offers to Review','IF ( HASONEVALUE ( @[Cut] ), SUM ( @[Offers] ) )');
seed('14','bearing and current quote',[['BR-351',35,'2RS',5,3,4800,1],['BR-352',35,'ZZ',0,0,3100,0]],
  'Approved Stock','CALCULATE ( SUM ( @[OnHand] ) - SUM ( @[Reserved] ), @[Approved] = 1 )');
seed('15','North Works Line 04 shift hour',[100,102,98,72,100,101,99,104].map((v,i) => [i+6,v,100]),
  'Attainment','DIVIDE ( SUM ( @[Good] ), SUM ( @[Planned] ) )','0.0%');
seed('16','substation feeder and 5-minute SCADA replay cut',[
  ['17:30','FDR-01','Bus-A',18000,10400,3100,0,'None',72],
  ['17:30','FDR-02','Bus-A',18000,9200,2100,1500,'ORD-19',72],
  ['17:30','FDR-04','Bus-B',20000,13800,8600,0,'None',72],
  ['17:30','FDR-06','Bus-B',15000,9100,3400,0,'None',72],
  ['18:15','FDR-01','Bus-A',18000,12200,3800,0,'None',62],
  ['18:15','FDR-02','Bus-A',18000,7500,2000,3000,'ORD-19',62],
  ['18:15','FDR-04','Bus-B',20000,16000,12000,0,'None',62],
  ['18:15','FDR-06','Bus-B',15000,null,null,0,'None',62],
], 'Reporting Feeders','IF ( HASONEVALUE ( @[Cut] ), COUNT ( @[ActiveKW] ) )');
seed('17','biologics lot and custody handover leg',[
  ['LOT-B201','mAb-740','Origin Vault',24,1,46,1,0],
  ['LOT-B201','mAb-740','Basel Airlock',23,1,48,1,0],
  ['LOT-B204','mAb-740','Frankfurt Tarmac',22,14,49,1,0],
  ['LOT-B204','mAb-740','Basel Airlock',49,11,50,1,0],
  ['LOT-B206','Cell-Vec-19','Dublin CryoPack',22,0,-4,1,0],
  ['LOT-B206','Cell-Vec-19','Basel Vault',24,0,44,1,0],
  ['LOT-B205','Enzyme-K12','Antwerp Road',24,0,null,0,120],
  ['LOT-B205','Enzyme-K12','Quarantine Cage',12,0,null,0,0],
], 'Cumulative TOR Hours','SUM ( @[HoursAt11C] )');
seed('18','5G URLLC sector and 15-minute TWAMP window',[
  ['09:05','Harbor-Alpha','Span-N2',198,58,420,78,2,'None',0],
  ['09:05','Harbor-Beta','Span-N2',191,58,425,73,2,'None',0],
  ['09:05','Midtown-Alpha','Span-M1',164,39,410,88,2,'None',0],
  ['09:05','East-Port','Span-E4',175,48,340,130,30,'MW-409',5],
  ['09:05','Docklands-09','Span-N2',null,58,0,0,0,'None',0],
  ['09:20','Harbor-Alpha','Span-N2',194,96,320,140,40,'None',15],
  ['09:20','Harbor-Beta','Span-N2',188,96,330,135,35,'None',15],
  ['09:20','Midtown-Alpha','Span-M1',42,41,290,160,50,'None',15],
  ['09:20','East-Port','Span-E4',175,52,300,150,50,'MW-409',15],
  ['09:20','Docklands-09','Span-N2',null,96,0,0,0,'None',0],
], 'Billable Breach Minutes','CALCULATE ( SUM ( @[BreachMin] ), @[Maint] = "None" )');
const towerRows = [];
for (const clauseH of [168, 72]) {
  const tower = evaluateTower({ clauseH });
  tower.occurrences.forEach((o, i) => tower.layers.forEach((l, j) => towerRows.push(
    [`${clauseH} h`, `OCC-${i + 1}`, l.id, Math.round(o.netSubjectEurM * 1000), Math.round(o.ceded[j] * 1000), l.status])));
}
seed('19','hours clause, occurrence and treaty layer',towerRows,
  'Ceded EUR m','IF ( HASONEVALUE ( @[Clause] ), DIVIDE ( SUM ( @[CededK] ), 1000 ), BLANK ( ) )','#,0.00');
const turnTasks = [...AVIATION_SEED.turns.find(t => t.turnId === 'T-417').tasks.map(t => ['T-417', t.taskId, 'G-A03', t.durationMin,
    computeTurnCpm().tasks[t.taskId].slackMin, 'Live']),
  ['T-438', 'fuel', AVIATION_SEED.turns.find(t => t.turnId === 'T-438').standId, 18, null, 'Silent']];
seed('20','turnaround task and equipment state',turnTasks,
  'Zero-Slack Tasks','CALCULATE ( COUNTROWS ( @ ), @[SlackMin] = 0 )');
seed('21','merchandising move and store inventory allocation',[
  ['Hold','STR-01','SKU-8840',220,30,190,3840,'Verified'],
  ['Hold','STR-02','SKU-8840',14,8,6,1920,'Verified'],
  ['Hold','STR-03','SKU-8840',9,10,0,1432,'Verified'],
  ['Hold','STR-04','SKU-8840',18,9,null,0,'Unknown'],
  ['Clearance -30%','STR-01','SKU-8840',220,30,190,5632,'Verified'],
  ['Clearance -30%','STR-02','SKU-8840',14,8,6,1760,'Verified'],
  ['Clearance -30%','STR-03','SKU-8840',9,10,0,1296,'Verified'],
  ['Clearance -30%','STR-04','SKU-8840',18,9,null,0,'Unknown'],
  ['Reallocate 140u','STR-01','SKU-8840',220,30,50,3640,'Verified'],
  ['Reallocate 140u','STR-02','SKU-8840',94,8,86,4200,'Verified'],
  ['Reallocate 140u','STR-03','SKU-8840',69,10,59,3032,'Verified'],
  ['Reallocate 140u','STR-04','SKU-8840',18,9,null,0,'Unknown'],
], 'Realised Net Margin EUR','IF ( HASONEVALUE ( @[Move] ), SUM ( @[NetMarginEur] ), BLANK ( ) )');
seed('22','routing policy and liquid-cooled GPU pod',[
  ['Pin DE-West','DE-West','POD-DE01','WL-RAG',14800,96,168,380,1120,'KV-Roof'],
  ['Pin DE-West','DE-West','POD-DE02','WL-COPILOT',9200,88,164,380,644,'Spillover'],
  ['Pin DE-West','SE-Central','POD-SE03','WL-BATCH',6400,42,118,28,0,'Nominal'],
  ['Pin DE-West','SE-Central','POD-SE04','WL-EVAL',0,null,null,28,0,'Unknown'],
  ['Shift SE-Central','DE-West','POD-DE01','WL-COPILOT',9600,68,142,380,216,'Nominal'],
  ['Shift SE-Central','DE-West','POD-DE02','WL-RAG',7400,54,118,380,120,'Nominal'],
  ['Shift SE-Central','SE-Central','POD-SE03','WL-BATCH',13400,79,162,28,0,'Nominal'],
  ['Shift SE-Central','SE-Central','POD-SE04','WL-EVAL',0,null,null,28,0,'Unknown'],
], 'Hourly Spillover EUR','IF ( HASONEVALUE ( @[Policy] ), SUM ( @[SpilloverEur] ), BLANK ( ) )');
export default data;
