import katex from 'katex';

export function renderLatex(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return latex;
  }
}

export const EQUATION_SNIPPETS: Array<{ label: string; latex: string }> = [
  { label: 'Fraction', latex: '\\frac{a}{b}' },
  { label: 'Power', latex: 'x^{n}' },
  { label: 'Sqrt', latex: '\\sqrt{x^2 + y^2}' },
  { label: 'Sum', latex: '\\sum_{i=1}^{n} x_i' },
  { label: 'Integral', latex: '\\int_{0}^{\\infty} e^{-x}\\,dx' },
  { label: 'Limit', latex: '\\lim_{x \\to \\infty} f(x)' },
  { label: 'Matrix', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Growth', latex: 'G = \\frac{V_t - V_0}{V_0} \\times 100\\%' },
  { label: 'ROI', latex: '\\text{ROI} = \\frac{\\text{Gain} - \\text{Cost}}{\\text{Cost}}' },
  { label: 'Normal', latex: 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}' },
  { label: 'Einstein', latex: 'E = mc^2' },
  { label: 'Bayes', latex: 'P(A|B) = \\frac{P(B|A)P(A)}{P(B)}' },
];
