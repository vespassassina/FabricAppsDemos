// Decorative 3D trimetric CAD bookplates only. Paths never encode observations or quantities.
const plates = {
  'spare-parts': `
    <path d="M28 96L64 78L192 96L156 114Z M38 66L66 52V84L38 98Z"/>
    <ellipse cx="96" cy="74" rx="18" ry="26"/><ellipse class="accent" cx="134" cy="80" rx="22" ry="32"/>
    <ellipse cx="134" cy="80" rx="9" ry="14"/><ellipse class="accent" cx="172" cy="86" rx="16" ry="24"/>
    <path class="wire" d="M52 68L196 89 M96 48L172 62 M96 100L172 110"/>`,
  kanban: `
    <path d="M26 102L62 84L210 104L174 122Z M42 88V44L174 62V106Z M174 62L192 52V96L174 106Z"/>
    <path class="accent" d="M56 80V54L78 57V83Z M88 85V68L110 71V88Z M120 89V58L142 61V92Z M150 93V52L168 55V96Z"/>
    <path class="wire" d="M82 50V94 M114 54V98 M146 58V102 M34 96L168 114"/>`,
  executive: `
    <path d="M24 104L64 84L214 104L174 124Z M42 96V42L68 46V100Z M68 46L84 38V92L68 100Z"/>
    <path class="accent" d="M92 78V52L114 55V81Z M122 88V64L144 67V91Z M152 104V46L178 50V108Z M178 50L194 42V100L178 108Z"/>
    <path class="wire" d="M68 56L92 59 M114 68L122 69 M144 76L152 77"/>`,
  hr: `
    <path d="M24 104L64 84L214 104L174 124Z M38 94V48L74 53V99Z M74 53L92 44V90L74 99Z M102 102V42L138 47V107Z M138 47L156 38V98L138 107Z"/>
    <path class="accent" d="M74 68L102 72 M92 59L120 63 M166 108V62L198 66V112Z"/>
    <path class="wire" d="M166 62L182 54L214 58L198 66Z M172 74L192 104 M192 76L172 102"/>`,
  investigator: `
    <path d="M24 104L64 84L214 104L174 124Z M40 90V52L76 57V95Z M76 57L94 48V86L76 95Z"/>
    <ellipse cx="122" cy="74" rx="20" ry="28"/><path class="accent" d="M148 92V64L198 71V99Z M162 66V48L188 52V70Z"/>
    <path class="wire" d="M58 46V28 M122 44V26 M148 108V32 M40 74L204 96"/>`,
  plant: `
    <path d="M26 102V40L48 43V105Z M48 52L168 67V121L48 106Z M168 67L204 48V102L168 121Z"/>
    <path d="M48 52L76 28L96 58L124 34L144 64L168 42L204 48L168 67Z"/>
    <path class="accent" d="M48 86L168 101L204 82 M64 72H90V83H64Z M104 77H130V88H104Z M144 82H162V93H144Z"/>
    <path class="wire" d="M88 57V111 M128 62V116 M186 44V22 M180 22H192"/>`,
  logistics: `
    <path d="M22 102L58 84L122 92L86 110Z M42 88V34L58 36V90Z M36 42L108 52L116 48L44 38Z"/>
    <circle cx="168" cy="72" r="42"/><ellipse cx="168" cy="72" rx="20" ry="42"/>
    <path class="accent" d="M72 98L114 104L124 96L82 90Z M126 72Q168 48 210 72"/>
    <path class="wire" d="M132 52Q168 66 204 52 M132 92Q168 78 204 92"/>`,
  mtm: `
    <path d="M24 106L62 86L212 106L174 126Z M42 94V44Q58 36 74 44V94Q58 102 42 94Z M84 99V38Q100 30 116 38V99Q100 107 84 99Z"/>
    <path class="accent" d="M132 96V62L152 65V99Z M158 84V48L178 51V87Z M184 108V56L204 59V111Z"/>
    <path class="wire" d="M42 64Q58 72 74 64 M84 62Q100 70 116 62 M116 82L132 84"/>`,
  ml: `
    <path d="M24 104L62 84L212 104L174 124Z M40 94V38L72 42V98Z M72 42L88 34V90L72 98Z M98 100V44L130 48V104Z M130 48L146 40V96L130 104Z"/>
    <path class="accent" d="M158 106V62L176 64V108Z M182 109V38L200 40V111Z"/>
    <path class="wire" d="M48 54H64 M48 68H64 M106 60H122 M106 74H122 M88 72L158 82"/>`,
  cars: `
    <path d="M26 106V46L48 49V109Z M54 44L174 58L206 42L86 28Z M54 114L174 128L206 112L86 98Z"/>
    <path class="wire" d="M86 32V98 M136 38V104 M186 44V110 M74 46L104 30 M118 52L148 36 M162 57L192 41"/>
    <path class="accent" d="M68 92V78L82 70H108L118 78V92Z M132 99V85L146 77H172L182 85V99Z M62 66V88 M62 74H68"/>`,
  building: `
    <path d="M24 98V32L46 35V101Z M46 44L166 60V120L46 104Z M166 60L202 41V101L166 120Z M46 44L82 25L202 41L166 60Z"/>
    <path class="accent" d="M46 74L166 90 M166 90L202 71 M60 36L128 45L142 38L74 29Z M142 48L164 51L176 44L154 41Z"/>
    <path class="wire" d="M86 49V109 M126 55V115 M214 96V76 M206 82L214 68L222 82Z"/>`,
  hospital: `
    <path d="M24 104L64 84L214 104L174 124Z M104 98V36L136 40V102Z M136 40L152 32V94L136 102Z"/>
    <path class="accent" d="M44 92V58L96 65V99Z M144 98V64L196 71V105Z M114 24V34 M109 29H119"/>
    <path class="wire" d="M68 62V95 M170 68V101 M44 76L96 83 M144 82L196 89"/>`,
  sustainment: `
    <path d="M24 104L64 84L214 104L174 124Z M38 94V56L76 61V99Z M92 100V36L142 43V107Z M152 108V42L202 49V115Z"/>
    <path class="accent" d="M98 88V68L136 73V93Z M158 96V56L196 61V101Z"/>
    <path class="wire" d="M92 60L142 67 M152 68L202 75 M46 62L70 94"/>`,
  retail: `
    <path d="M24 104L64 84L214 104L174 124Z M38 72L98 80L112 72L52 64Z M38 92L98 100L112 92L52 84Z"/>
    <path class="accent" d="M126 98V42L146 45V101Z M154 90V58L174 61V93Z M182 108V76L202 79V111Z"/>
    <path class="wire" d="M98 80L126 74 M146 68L154 69 M174 82L182 83"/>`,
  palafabric: `
    <path d="M24 104L64 84L214 104L174 124Z M108 92V28L134 32V96Z M42 96V54L84 60V102Z"/>
    <path class="accent" d="M96 102V58L138 64V108Z M152 108V64L194 70V114Z M56 56V40 M72 58V42"/>
    <path class="wire" d="M121 44L64 56 M121 44L172 66 M158 72L188 108"/>`,
  grid: `
    <path d="M24 104L64 84L214 104L174 124Z M40 94V50L78 55V99Z M78 55L94 46V90L78 99Z M106 98V56L142 61V103Z"/>
    <path class="accent" d="M152 106V66L198 72V112Z M198 72L210 64V104L198 112Z M52 50V32 M68 52V34"/>
    <path class="wire" d="M44 36L190 56 M52 42L142 54 M164 70V106 M180 72V108"/>`,
  pharma: `
    <path d="M24 104L64 84L214 104L174 124Z M42 96V42L108 51V105Z M108 51L126 42V96L108 105Z"/>
    <ellipse class="accent" cx="152" cy="76" rx="16" ry="26"/><path class="accent" d="M174 106V68L202 72V110Z"/>
    <path class="wire" d="M58 56H94 M58 72H94 M126 64L136 66 M168 78L174 80 M152 48V34"/>`,
  telecom: `
    <path d="M24 104L64 84L214 104L174 124Z M112 98L124 30L136 98Z M44 94V62L76 66V98Z"/>
    <ellipse class="accent" cx="158" cy="96" rx="34" ry="12"/><path class="accent" d="M108 44L124 36L140 44V58L124 52L108 58Z M168 92V58L198 62V96Z"/>
    <path class="wire" d="M76 80L124 88L168 80 M94 40Q84 52 94 64 M154 40Q164 52 154 64"/>`,
  reinsurance: `
    <path d="M24 104L64 84L214 104L174 124Z M96 98V82L134 88V104Z"/>
    <path class="accent" d="M98 80V68L132 73V85Z M100 66V54L130 58V70Z M102 52V40L128 44V56Z M104 38V28L126 31V42Z"/>
    <path class="wire" d="M150 92Q170 80 190 90 M156 100Q176 88 196 98 M172 76L190 80"/>`,
  aviation: `
    <path d="M24 104L64 84L214 104L174 124Z M40 92L150 74V88L40 102Z"/>
    <path class="accent" d="M60 94L74 76L86 78L72 96Z M96 90L110 72L122 74L108 92Z M132 86L146 68L158 70L144 88Z"/>
    <ellipse class="accent" cx="186" cy="100" rx="22" ry="8"/>
    <path class="wire" d="M74 76L96 70 M110 72L132 66 M170 98L202 98"/>`,
  markdown: `
    <path d="M24 104L64 84L214 104L174 124Z M48 96V64L96 52V84Z M138 106V72L186 60V94Z"/>
    <path class="accent" d="M56 88V68L88 60V80Z M146 98V78L178 70V90Z M104 82L134 86V96L104 92Z"/>
    <path class="wire" d="M88 68Q116 50 146 74 M92 78L142 84"/>`,
  finops: `
    <path d="M24 104L64 84L214 104L174 124Z M52 96V50L84 42V88Z M92 100V54L124 46V92Z"/>
    <path class="accent" d="M144 104V58L176 50V96Z M56 64H80 M96 68H120 M148 72H172"/>
    <path class="wire" d="M44 44H184 M84 56Q114 36 144 62 M68 44V50 M108 44V54 M160 44V58"/>`,
};

// Per-slug 3D bookplate data: floor quad [left, back, right, front], a datum plinth centre,
// and a leader-line callout (anchor on the subject plus an engineering label). Labels are decorative tags.
const floors = {
  std: [[24, 104], [64, 84], [214, 104], [174, 124]],
  low: [[24, 112], [64, 92], [214, 112], [174, 132]],
  spare: [[28, 96], [64, 78], [192, 96], [156, 114]],
  kanban: [[26, 102], [62, 84], [210, 104], [174, 122]],
  logistics: [[22, 102], [58, 84], [122, 92], [86, 110]],
};
const meta = {
  'spare-parts': { floor: 'spare', pad: [132, 105], anchor: [134, 48], label: 'Ø35 2RS' },
  kanban: { floor: 'kanban', pad: [150, 111], anchor: [159, 55], label: 'WIP 4L' },
  executive: { floor: 'std', pad: [150, 113], anchor: [166, 48], label: 'EBITDA' },
  hr: { floor: 'std', pad: [150, 113], anchor: [156, 38], label: 'COHORT 5' },
  investigator: { floor: 'std', pad: [150, 113], anchor: [173, 66], label: 'RCA 30m' },
  plant: { floor: 'low', pad: [150, 121], anchor: [204, 48], label: 'OEE 85%' },
  logistics: { floor: 'logistics', pad: [86, 100], anchor: [168, 30], label: '26 ROUTES' },
  mtm: { floor: 'std', pad: [150, 113], anchor: [194, 58], label: 'MTM VaR' },
  ml: { floor: 'std', pad: [150, 113], anchor: [191, 39], label: 'TVD 0.20' },
  cars: { floor: 'low', pad: [150, 121], anchor: [140, 43], label: 'SOC 82%' },
  building: { floor: 'low', pad: [150, 121], anchor: [140, 33], label: '16.4 MW' },
  hospital: { floor: 'std', pad: [150, 113], anchor: [120, 38], label: 'OCC 91%' },
  sustainment: { floor: 'std', pad: [150, 113], anchor: [122, 40], label: 'QA 4D' },
  retail: { floor: 'std', pad: [150, 113], anchor: [164, 59], label: 'MARGIN' },
  palafabric: { floor: 'std', pad: [150, 113], anchor: [121, 30], label: 'SECTOR B' },
  grid: { floor: 'std', pad: [150, 113], anchor: [168, 54], label: '20 MVA' },
  pharma: { floor: 'std', pad: [150, 113], anchor: [152, 48], label: 'MKT 8C' },
  telecom: { floor: 'std', pad: [150, 113], anchor: [124, 34], label: 'P99 MS' },
  reinsurance: { floor: 'std', pad: [150, 113], anchor: [116, 38], label: 'L4 350' },
  aviation: { floor: 'std', pad: [150, 113], anchor: [150, 70], label: 'TOBT 05:53' },
  markdown: { floor: 'std', pad: [150, 113], anchor: [146, 62], label: '140U XFER' },
  finops: { floor: 'std', pad: [150, 113], anchor: [144, 52], label: 'KV 96%' },
};
const t = 5;
const pt = ([x, y]) => `${x} ${y}`;

// Shaded plinth sides under the floor quad.
const deck = ([a, , c, d]) =>
  `<path class="face-side" d="M${pt(a)}L${pt(d)}V${d[1] + t}L${a[0]} ${a[1] + t}Z"/>` +
  `<path class="face-side tone" d="M${pt(d)}L${pt(c)}V${c[1] + t}L${d[0]} ${d[1] + t}Z"/>`;

// Raised datum plinth carrying the origin crosshair, drawn above the subject.
const datum = ([x, y]) =>
  `<g class="datum">` +
  `<path class="face-side" d="M${x - 20} ${y}L${x} ${y + 7}V${y + 11}L${x - 20} ${y + 4}Z"/>` +
  `<path class="face-side tone" d="M${x} ${y + 7}L${x + 20} ${y}V${y + 4}L${x} ${y + 11}Z"/>` +
  `<path class="face-top" d="M${x - 20} ${y}L${x} ${y - 7}L${x + 20} ${y}L${x} ${y + 7}Z"/>` +
  `<path d="M${x - 13} ${y}H${x + 13}M${x} ${y - 4.5}V${y + 4.5}"/><circle cx="${x}" cy="${y}" r="1.6"/></g>`;

const callout = ([ax, ay], label) => {
  const tx = ax + 24;
  const ty = ay - 16;
  return `<g class="callout"><path d="M${ax} ${ay}L${tx} ${ty}h${Math.round(label.length * 5.6 + 6)}"/>` +
    `<circle cx="${ax}" cy="${ay}" r="2.4"/><text x="${tx + 3}" y="${ty - 4}">${label}</text></g>`;
};

export function art(entry, { mode = 'full' } = {}) {
  const m = meta[entry.slug];
  const annotation = m
    ? (mode === 'thumb'
        ? `<circle class="callout-pin" cx="${m.anchor[0]}" cy="${m.anchor[1]}" r="2.6"/>`
        : callout(m.anchor, m.label))
    : '';
  return `<div class="plate" aria-hidden="true">
    <svg viewBox="0 0 320 180" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <g class="grid">
        <path d="M0 36H320M0 72H320M0 108H320M0 144H320M64 0V180M128 0V180M192 0V180M256 0V180"/>
      </g>
      <g transform="translate(22 8) scale(1.18)">
        <g class="rays">
          <circle cx="120" cy="72" r="98"/><circle cx="120" cy="72" r="120"/>
          <circle cx="120" cy="72" r="142"/><circle cx="120" cy="72" r="164"/>
        </g>
        ${m ? deck(floors[m.floor]) : ''}
        <g class="motif">${plates[entry.slug] ?? ''}</g>
        ${m ? datum(m.pad) + annotation : ''}
      </g>
    </svg>
    <span>${entry.id}</span>
  </div>`;
}
