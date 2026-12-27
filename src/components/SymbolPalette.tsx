import { useState } from 'react';
import { cn } from '../lib/utils';

interface SymbolItem {
  label: string;
  insert: string;
  title?: string;
}

interface SymbolGroup {
  id: string;
  label: string;
  items: SymbolItem[];
}

const GROUPS: SymbolGroup[] = [
  {
    id: 'math',
    label: 'Toán',
    items: [
      { label: '×', insert: ' × ' },
      { label: '÷', insert: ' ÷ ' },
      { label: '±', insert: ' ± ' },
      { label: '≠', insert: ' ≠ ' },
      { label: '≤', insert: ' ≤ ' },
      { label: '≥', insert: ' ≥ ' },
      { label: '≈', insert: ' ≈ ' },
      { label: '∞', insert: '∞' },
      { label: '√', insert: '\\sqrt{}', title: 'Căn bậc hai' },
      { label: '√n', insert: '\\sqrt[n]{}', title: 'Căn bậc n' },
      { label: 'a/b', insert: '\\frac{}{}', title: 'Phân số' },
      { label: 'x²', insert: '^{2}' },
      { label: 'xⁿ', insert: '^{}', title: 'Số mũ' },
      { label: 'xₙ', insert: '_{}', title: 'Chỉ số dưới' },
      { label: 'π', insert: 'π' },
      { label: '∠', insert: '∠' },
      { label: '△', insert: '△' },
      { label: '⊥', insert: '⊥' },
      { label: '∥', insert: '∥' },
      { label: '°', insert: '°' },
      { label: '∑', insert: '\\sum_{}^{} ' },
      { label: '∫', insert: '\\int_{}^{} ' },
      { label: 'lim', insert: '\\lim_{x \\to } ' },
      { label: '|x|', insert: '\\left|\\right|' },
      { label: '()', insert: '\\left( \\right)' },
      { label: '→', insert: ' \\to ' },
      { label: '⇒', insert: ' \\Rightarrow ' },
      { label: '⇔', insert: ' \\Leftrightarrow ' },
      { label: '∀', insert: '\\forall ' },
      { label: '∃', insert: '\\exists ' },
      { label: '∈', insert: ' \\in ' },
      { label: 'sin', insert: '\\sin ' },
      { label: 'cos', insert: '\\cos ' },
      { label: 'tan', insert: '\\tan ' },
      { label: 'log', insert: '\\log ' },
      { label: 'ln', insert: '\\ln ' },
    ],
  },
  {
    id: 'physics',
    label: 'Vật lí',
    items: [
      { label: 'α', insert: 'α' },
      { label: 'β', insert: 'β' },
      { label: 'γ', insert: 'γ' },
      { label: 'θ', insert: 'θ' },
      { label: 'λ', insert: 'λ' },
      { label: 'ω', insert: 'ω' },
      { label: 'μ', insert: 'μ' },
      { label: 'ρ', insert: 'ρ' },
      { label: 'Δ', insert: 'Δ' },
      { label: 'Ω', insert: 'Ω' },
      { label: 'v = v₀ + at', insert: 'v = v_0 + at' },
      { label: 'F = ma', insert: 'F = ma' },
      { label: 'W = Fs', insert: 'W = Fs' },
      { label: 'p = mv', insert: 'p = mv' },
      { label: 'E = mc²', insert: 'E = mc^2' },
      { label: 'I = U/R', insert: 'I = \\frac{U}{R}' },
      { label: 'T = 2π√(l/g)', insert: 'T = 2\\pi\\sqrt{\\frac{l}{g}}' },
      { label: 'λ = v/f', insert: '\\lambda = \\frac{v}{f}' },
      { label: 'Q = mcΔt', insert: 'Q = mc\\Delta t' },
      { label: 'A = Fs', insert: 'A = Fs' },
      { label: 'P = A/t', insert: 'P = \\frac{A}{t}' },
    ],
  },
  {
    id: 'chemistry',
    label: 'Hóa học',
    items: [
      { label: '→', insert: ' → ' },
      { label: '⇌', insert: ' ⇌ ' },
      { label: '↑', insert: '↑' },
      { label: '↓', insert: '↓' },
      { label: 'H₂O', insert: 'H_2O' },
      { label: 'CO₂', insert: 'CO_2' },
      { label: 'O₂', insert: 'O_2' },
      { label: 'H₂', insert: 'H_2' },
      { label: 'H₂SO₄', insert: 'H_2SO_4' },
      { label: 'HCl', insert: 'HCl' },
      { label: 'NaOH', insert: 'NaOH' },
      { label: 'CaCO₃', insert: 'CaCO_3' },
      { label: 'SO₄²⁻', insert: 'SO_4^{2-}' },
      { label: 'NH₄⁺', insert: 'NH_4^+' },
      { label: 'Fe³⁺', insert: 'Fe^{3+}' },
      { label: 't°', insert: '^{t^o}' },
      { label: '→(t°)', insert: '\\xrightarrow{t^o} ' },
      { label: 'mol', insert: ' mol ' },
      { label: 'dd', insert: ' dd ' },
      { label: 'kết tủa', insert: ' kết tủa ' },
    ],
  },
  {
    id: 'greek',
    label: 'Hy Lạp',
    items: [
      { label: 'α', insert: 'α' },
      { label: 'β', insert: 'β' },
      { label: 'γ', insert: 'γ' },
      { label: 'δ', insert: 'δ' },
      { label: 'ε', insert: 'ε' },
      { label: 'ζ', insert: 'ζ' },
      { label: 'η', insert: 'η' },
      { label: 'θ', insert: 'θ' },
      { label: 'λ', insert: 'λ' },
      { label: 'μ', insert: 'μ' },
      { label: 'ν', insert: 'ν' },
      { label: 'ξ', insert: 'ξ' },
      { label: 'π', insert: 'π' },
      { label: 'ρ', insert: 'ρ' },
      { label: 'σ', insert: 'σ' },
      { label: 'τ', insert: 'τ' },
      { label: 'φ', insert: 'φ' },
      { label: 'χ', insert: 'χ' },
      { label: 'ψ', insert: 'ψ' },
      { label: 'ω', insert: 'ω' },
      { label: 'Γ', insert: 'Γ' },
      { label: 'Δ', insert: 'Δ' },
      { label: 'Θ', insert: 'Θ' },
      { label: 'Λ', insert: 'Λ' },
      { label: 'Π', insert: 'Π' },
      { label: 'Σ', insert: 'Σ' },
      { label: 'Φ', insert: 'Φ' },
      { label: 'Ψ', insert: 'Ψ' },
      { label: 'Ω', insert: 'Ω' },
    ],
  },
  {
    id: 'templates',
    label: 'Mẫu LaTeX',
    items: [
      { label: 'Phân số', insert: '\\frac{a}{b}' },
      { label: 'Lũy thừa', insert: 'x^{2}' },
      { label: 'Chỉ số', insert: 'x_{1}' },
      { label: 'Căn', insert: '\\sqrt{x}' },
      { label: 'Vectơ', insert: '\\vec{a}' },
      { label: 'Gạch đầu', insert: '\\overline{AB}' },
      { label: 'Hệ PT', insert: '\\begin{cases} ... \\\\ ... \\end{cases}' },
      { label: 'Tổng', insert: '\\sum_{i=1}^{n} ' },
      { label: 'Tích phân', insert: '\\int_{a}^{b} f(x)\\,dx' },
      { label: 'Giới hạn', insert: '\\lim_{x \\to 0} ' },
      { label: 'Góc', insert: '\\widehat{ABC}' },
      { label: 'Độ', insert: '^{\\circ}' },
    ],
  },
];

export function SymbolPalette({
  onInsert,
  defaultOpen = false,
  className,
}: {
  onInsert: (text: string) => void;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [group, setGroup] = useState(GROUPS[0].id);
  const active = GROUPS.find((item) => item.id === group) || GROUPS[0];

  return (
    <div className={cn('symbol-palette', className)}>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((value) => !value)}>
        <span style={{ fontWeight: 700 }}>∑</span> Bộ kí hiệu Toán · Lý · Hóa {open ? '▲' : '▼'}
      </button>
      {open && (
        <div className="symbol-panel">
          <div className="symbol-tabs">
            {GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn('symbol-tab', item.id === group && 'active')}
                onClick={() => setGroup(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="symbol-grid">
            {active.items.map((item, index) => (
              <button
                key={`${item.label}-${index}`}
                type="button"
                className="symbol-btn"
                title={item.title ? `${item.title}: ${item.insert}` : `Chèn ${item.insert}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onInsert(item.insert);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="tiny muted" style={{ marginTop: 6 }}>
            Bấm kí hiệu để chèn vào vị trí con trỏ. Công thức đặt trong $...$ sẽ được hiển thị đẹp khi xem kết quả.
          </div>
        </div>
      )}
    </div>
  );
}
