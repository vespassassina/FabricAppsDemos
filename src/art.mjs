// Decorative bookplates only. Paths never encode observations or quantities.
const plates = {
  'spare-parts': `
    <circle cx="120" cy="72" r="59"/><circle class="accent" cx="120" cy="72" r="49"/>
    <circle cx="120" cy="72" r="29"/><circle class="accent" cx="120" cy="72" r="21"/>
    <circle cx="120" cy="33" r="8"/><circle cx="120" cy="111" r="8"/>
    <circle cx="81" cy="72" r="8"/><circle cx="159" cy="72" r="8"/>`,
  kanban: `
    <rect x="38" y="22" width="164" height="100" rx="8"/>
    <path class="wire" d="M38 43H202 M92 43V122 M147 43V122"/>
    <path class="accent" d="M48 54H82V74H48Z M102 54H137V74H102Z M102 84H137V104H102Z M157 54H192V74H157Z"/>`,
  executive: `
    <path d="M44 52 120 15 196 52Z M43 116H197L207 126H33Z"/>
    <path class="accent" d="M52 53H188V62H52Z M59 62H73V116H59Z M95 62H109V116H95Z M131 62H145V116H131Z M167 62H181V116H167Z"/>
    <circle cx="120" cy="37" r="8"/>`,
  hr: `
    <circle cx="68" cy="50" r="17"/><circle cx="172" cy="50" r="17"/>
    <path d="M32 109Q32 78 68 78T104 109Z M136 109Q136 78 172 78T208 109Z"/>
    <circle class="accent" cx="120" cy="44" r="24"/>
    <path class="accent" d="M74 122Q74 78 120 78T166 122Z"/>`,
  investigator: `
    <path d="M48 30H137V120H48Z M61 49H112 M61 65H90 M61 81H90 M61 97H110"/>
    <path class="accent" d="M154 84 194 116 184 127 144 95Z"/>
    <circle cx="130" cy="66" r="42"/><circle class="accent" cx="130" cy="66" r="32"/>
    <path class="wire" d="M113 70Q110 52 130 48"/>`,
  plant: `
    <path class="accent" d="M47 104 51 20H70L75 104Z M49 34H71"/>
    <path d="M40 122V77L93 47V77L146 47V77L199 47V122Z"/>
    <path class="accent" d="M58 93H82V108H58Z M107 93H131V108H107Z M156 93H180V108H156Z"/>`,
  logistics: `
    <g transform="rotate(20 120 72)">
      <circle cx="120" cy="72" r="60"/><ellipse cx="120" cy="72" rx="31" ry="60"/>
      <path class="wire" d="M60 72H180 M120 12V132 M70 39Q120 58 170 39 M70 105Q120 86 170 105"/>
    </g>
    <path class="orbit" d="M69 51C-37 120 70 138 201 60Q240 34 178 36"/>
    <circle class="accent" cx="186" cy="69" r="8"/>`,
  mtm: `
    <path d="M120 128V44 M120 83Q73 80 73 46Q115 48 120 83 M120 110Q73 107 73 73Q115 75 120 110"/>
    <path class="accent" d="M120 83Q167 80 167 46Q125 48 120 83 M120 110Q167 107 167 73Q125 75 120 110 M120 60Q92 35 120 12Q148 35 120 60"/>`,
  ml: `
    <path class="wire" d="M40 72 94 25 146 119 200 72 146 25 94 119Z M94 25V119L146 119V25Z M40 72H200"/>
    <circle cx="40" cy="72" r="12"/><circle cx="200" cy="72" r="12"/>
    <circle cx="94" cy="25" r="12"/><circle cx="146" cy="25" r="12"/>
    <circle cx="94" cy="119" r="12"/><circle cx="146" cy="119" r="12"/>
    <circle class="accent" cx="120" cy="72" r="18"/>`,
  cars: `
    <path d="M29 101V78L64 68 89 39H147L176 66 211 76V101Z"/>
    <path class="accent" d="M80 66 98 48H140L159 66Z"/>
    <circle class="accent" cx="69" cy="101" r="18"/><circle class="accent" cx="171" cy="101" r="18"/>
    <path d="M120 48V66 M120 74V92"/>`,
  building: `
    <path d="M39 96 120 63 201 96 120 130Z M39 96V106L120 140 201 106V96"/>
    <path class="accent" d="M39 68 120 35 201 68 120 102Z M39 68V78L120 112 201 78V68"/>
    <path d="M39 40 120 7 201 40 120 74Z M39 40V50L120 84 201 50V40"/>
    <path class="wire" d="M80 24 161 57 M79 57 120 40 M120 74V84"/>`,
  hospital: `
    <path d="M66 88V33H39V118H66V106H174V118H201V66H174V88Z"/>
    <path class="accent" d="M76 87V69H101Q113 69 113 87Z M113 87V63H148Q174 63 174 87Z"/>
    <path d="M99 21V43 M88 32H110"/>`,
  sustainment: `
    <path d="M45 60Q22 43 48 27H163Q203 27 188 60Z M45 93Q22 76 48 60H163Q203 60 188 93Z M45 126Q22 109 48 93H163Q203 93 188 126Z"/>
    <path class="wire" d="M49 44H160 M49 77H160 M49 110H160"/>
    <path class="accent" d="M124 27H148V126H124Z"/>`,
  retail: `
    <path d="M58 123 67 44H173L182 123Z"/>
    <path class="wire" d="M95 59V40Q95 13 120 13T145 40V59"/>
    <path class="accent" d="M144 56 172 64 189 96 162 112 144 80Z"/>
    <circle cx="156" cy="72" r="4"/>`,
  palafabric: `
    <path d="M33 33Q78 17 120 39Q162 17 207 33V117Q162 101 120 123Q78 101 33 117Z M120 39V123"/>
    <path class="wire" d="M48 55Q78 47 103 59 M48 73Q78 65 103 77 M48 91Q78 83 103 95 M137 59Q162 47 192 55 M137 77Q162 65 192 73"/>
    <path class="accent" d="M166 27V91L178 81 190 91V27Z"/>`,
};

export function art(entry) {
  return `<div class="plate" aria-hidden="true">
    <svg viewBox="0 0 240 144" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <g class="rays">
        <circle cx="120" cy="72" r="98"/><circle cx="120" cy="72" r="120"/>
        <circle cx="120" cy="72" r="142"/><circle cx="120" cy="72" r="164"/>
      </g>
      <g class="motif">${plates[entry.slug] ?? ''}</g>
    </svg>
    <span>${entry.id}</span>
  </div>`;
}
