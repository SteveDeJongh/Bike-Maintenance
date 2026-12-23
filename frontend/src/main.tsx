import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider, createTheme, localStorageColorSchemeManager } from '@mantine/core'
import { DatesProvider } from '@mantine/dates'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import { QueryClientProvider } from '@tanstack/react-query'
import '@mantine/core/styles.css'
import '@mantine/dates/styles.css'
import '@mantine/notifications/styles.css'
import './index.css'
import App from './App.tsx'
import MobileDatePickerDefaults from './components/MobileDatePickerDefaults.tsx'
import { queryClient } from './api/queryClient'
import { THEME_COLORS } from './themeColors'

// Applies to every DateTimePicker in the app in one place, rather than
// passing the same two props at each of its call sites. Both are needed:
// timePickerProps.format controls the dropdown's own time controls,
// valueFormat controls the text shown in the closed input -- Mantine
// doesn't tie these together.
const theme = createTheme({
  colors: THEME_COLORS,
  primaryColor: 'radar',
  primaryShade: { light: 8, dark: 4 },
  autoContrast: true,
  components: {
    DateTimePicker: {
      defaultProps: {
        timePickerProps: { format: '12h' },
        valueFormat: 'DD/MM/YYYY hh:mm A',
      },
    },
  },
})

const colorSchemeManager = localStorageColorSchemeManager()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="auto" colorSchemeManager={colorSchemeManager}>
      {/* Sunday-start weeks for every Calendar-based picker (DateInput,
          DateTimePicker) app-wide -- weekendDays already defaults to
          [0, 6] regardless of firstDayOfWeek, so no change needed there. */}
      <Notifications position="bottom-center" />
      <DatesProvider settings={{ firstDayOfWeek: 0 }}>
        <ModalsProvider>
          <QueryClientProvider client={queryClient}>
            <MobileDatePickerDefaults>
              <App />
            </MobileDatePickerDefaults>
          </QueryClientProvider>
        </ModalsProvider>
      </DatesProvider>
    </MantineProvider>
  </StrictMode>,
)
