/** Prédios decorativos do card de saldo, com o mesmo volume das barras do fluxo de caixa. */
const buildings = [
  { x: 4, width: 26, height: 44, lit: [1, 4] },
  { x: 42, width: 30, height: 78, lit: [2, 5, 9] },
  { x: 86, width: 24, height: 56, lit: [0, 5] },
  { x: 122, width: 32, height: 108, lit: [1, 6, 8, 13] },
]
const base = 122, depth = 9, rise = 6

export function Skyline() {
  return <svg className="skyline" viewBox="0 0 166 122" aria-hidden="true" focusable="false">
    {buildings.map(({ x, width, height, lit }) => {
      const top = base - height, right = x + width
      const windows = Math.floor((height - 14) / 13) * 2
      return <g key={x}>
        <polygon className="skyline-side" points={`${right},${top} ${right + depth},${top - rise} ${right + depth},${base} ${right},${base}`} />
        <polygon className="skyline-roof" points={`${x},${top} ${x + depth},${top - rise} ${right + depth},${top - rise} ${right},${top}`} />
        <rect className="skyline-front" x={x} y={top} width={width} height={height} />
        {Array.from({ length: windows }, (_, index) => <rect key={index} className={lit.includes(index) ? 'skyline-lit' : 'skyline-window'} x={x + width * (index % 2 ? .58 : .2)} y={top + 9 + Math.floor(index / 2) * 13} width={width * .22} height="6" />)}
      </g>
    })}
  </svg>
}
