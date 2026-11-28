import { Box } from '@mantine/core'
import { IconBrandStrava } from '@tabler/icons-react'

// Strava's icon on its orange tint (Settings → Strava's card, Account's
// sign-in row). Strava's brand orange is kept to this tile (its
// guidelines); issues elsewhere use the app's own orange.
export default function StravaIconTile({ size = 40 }: { size?: number }) {
  return (
    <Box
      w={size}
      h={size}
      style={{
        flexShrink: 0,
        borderRadius: 'var(--mantine-radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--strava-orange)',
        background: 'color-mix(in srgb, var(--strava-orange) 14%, transparent)',
      }}
    >
      <IconBrandStrava size={Math.round(size * 0.55)} stroke={1.75} />
    </Box>
  )
}
