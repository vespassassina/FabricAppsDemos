// Each row has a stable ordinal in this demo edition. A trailing ? permits a missing reading.
export const schemas = {
  '02': ['Workforce', 'month:s label:s path:s Open Close Hire Exit In Out ClosingTicks DayTicks Days Base Charges Overtime Cost', 816],
  '03': ['Events', 'Line:s Event:s StartMinute EndMinute Kind:s', 9],
  '04': ['Production', 'Hour Line:s ProductiveSeconds? PlannedSeconds Rejects TemperatureC', 24],
  '05': ['Journeys', 'Shipment:s Origin:s Destination:s PromiseHours EstimateHours? SlackHours RevisionHours', 6],
  '06': ['Purchases', 'Book:s OpeningTonnes FixedUSD PriorUSD MarkUSD ClosingTonnes PriorFX ClosingFX', 3],
  '07': ['Deployments', 'Version:s Grade:s ReferencePercent ObservedPercent Labels Due', 9],
  '08': ['Vehicles', 'Depot:s Hour Vehicle:s Charge State:s Pickups', 16],
  '09': ['Rooms', 'Floor Hour Room:s EnergyKWh Occupancy:s Meter:s', 16],
  '10': ['Census', 'Hour Ward:s Occupied? Staffed Blocked', 8],
  '11': ['Supplies', 'Item:s Day Opening Scheduled Demand', 12],
  '12': ['Sales', 'Category:s Channel:s Campaign:s Gross Discount Refund ProductCost Service Fulfilment Handling', 18],
  '13': ['Reports', 'Cut:s Service:s Status:s Evidence:s Offers', 8],
  '14': ['Parts', 'Part:s ShaftMM Seal:s OnHand Reserved PriceCents Approved', 2],
  '15': ['Shift', 'Hour Good Planned', 8],
  '16': ['Feeders', 'Cut:s Feeder:s Bus:s RatedKVA ActiveKW? ReactiveKVAR? CurtailedKW Order:s BessSOE', 8],
  '17': ['ColdChain', 'Lot:s Product:s Leg:s HoursAt5C HoursAt11C MinDeciC? CertValid GapMinutes', 8],
  '18': ['Slices', 'Window:s Sector:s Span:s SinrDeciDB? SpanUtil Bin4ms Bin8ms Bin16ms Maint:s BreachMin', 10],
  '19': ['Occurrences', 'Clause:s Occurrence:s Layer:s NetSubjectK CededK Status:s', 20],
  '20': ['Tasks', 'Turn:s Task:s Stand:s DurationMin SlackMin? GseState:s', 10],
  '21': ['Allocations', 'Move:s Store:s Style:s OnHand Ringfence ExportableUnits? NetMarginEur AuditState:s', 12],
  '22': ['Clusters', 'Policy:s Region:s Pod:s Workload:s ActiveTokK KvCachePct? PowerKW? CarbonGPerKWh SpilloverEur Status:s', 8],
};

export function columns(id) {
  return schemas[id][1].split(' ').map(token => ({
    name: token.split(/[:?]/)[0], text: token.endsWith(':s'), nullable: token.endsWith('?'),
  }));
}

export function queryFor(id) {
  const [table,,count] = schemas[id];
  return `EVALUATE TOPN(${count+1}, '${table}', '${table}'[Ordinal], ASC) ORDER BY '${table}'[Ordinal]`;
}

export function decodeRows(id, table) {
  const [name,,count] = schemas[id];
  const fields = [{name:'Ordinal'},...columns(id)];
  if (!Array.isArray(table?.columns) || table.columns.length !== fields.length ||
      !Array.isArray(table.rows) || table.rows.length !== count) throw Error('Incomplete model');
  const indices = fields.map(f => table.columns.findIndex(c => c.name === `${name}[${f.name}]`));
  if (indices.includes(-1)) throw Error('Unexpected model columns');
  return table.rows.map((values, ordinal) => {
    if (!Array.isArray(values) || values.length !== fields.length) throw Error('Malformed model row');
    const record = {};
    fields.forEach((field,i) => {
      const value = values[indices[i]];
      if (!(value === null && field.nullable) && (field.text ?
        typeof value !== 'string' || !value.length || value.length > 500 || /[<>&]/.test(value) :
        !Number.isSafeInteger(value) || Math.abs(value) > 1e12)) throw Error('Invalid model value');
      record[field.name] = value;
    });
    if (record.Ordinal !== ordinal || (id === '03' && Math.max(Math.abs(record.StartMinute),Math.abs(record.EndMinute)) > 1440)) {
      throw Error('Unexpected event or sort key');
    }
    return record;
  });
}
