export interface QuoteEntry {
  id: string
  text: string
  attribution: string
  context?: string
}

export const QUOTES: QuoteEntry[] = [
  {
    id: 'q-01',
    text: 'All is number.',
    attribution: 'Pythagorean philosophy',
  },
  {
    id: 'q-02',
    text: 'I think, therefore I am.',
    attribution: 'René Descartes',
  },
  {
    id: 'q-03',
    text: "The more I learn, the more I realize how much I don't know.",
    attribution: 'commonly attributed to Einstein',
  },
  {
    id: 'q-04',
    text: 'You cannot step into the same river twice.',
    attribution: 'Heraclitus',
  },
]
