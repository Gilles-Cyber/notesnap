import { describe, expect, it } from 'vitest'
import { plural } from '../format'

describe('plural', () => {
  it('accorde chaque mot au pluriel', () => {
    expect(plural(2, 'matière notée')).toBe('2 matières notées')
    expect(plural(5, 'analyse enregistrée')).toBe('5 analyses enregistrées')
    expect(plural(3, 'matière')).toBe('3 matières')
  })
  it('garde le singulier pour 0 et 1', () => {
    expect(plural(1, 'matière notée')).toBe('1 matière notée')
    expect(plural(0, 'matière')).toBe('0 matière')
  })
  it('ne double pas un « s » existant et accepte une forme explicite', () => {
    expect(plural(2, 'cours')).toBe('2 cours')
    expect(plural(2, 'cheval', 'chevaux')).toBe('2 chevaux')
  })
})
