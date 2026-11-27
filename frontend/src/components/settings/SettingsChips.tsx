import type { ReactNode } from 'react'
import { Box } from '@mantine/core'

const BASE = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '1px 8px',
  borderRadius: 'var(--mantine-radius-xl)',
  fontSize: 'var(--mantine-font-size-xs)',
  lineHeight: 1.6,
  whiteSpace: 'nowrap',
} as const

// The Settings pages' chips: a neutral tag (a category, a satisfier) on the
// raised surface, and the dashed "all"/"none" pill.
export function TagChip({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'teal' }) {
  const teal = tone === 'teal'
  return (
    <Box
      component="span"
      style={{
        ...BASE,
        background: teal ? 'transparent' : 'var(--mantine-color-default-hover)',
        border: `1px solid ${teal ? 'var(--mantine-color-teal-outline)' : 'var(--mantine-color-default-border)'}`,
        color: teal ? 'var(--mantine-color-teal-text)' : 'var(--mantine-color-text)',
      }}
    >
      {children}
    </Box>
  )
}

export function AllChip({ children }: { children: ReactNode }) {
  return (
    <Box component="span" style={{ ...BASE, border: '1px dashed var(--mantine-color-default-border)', color: 'var(--mantine-color-dimmed)' }}>
      {children}
    </Box>
  )
}
