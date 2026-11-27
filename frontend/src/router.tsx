import { createBrowserRouter, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'
import Dashboard from './pages/Dashboard'
import Activity from './pages/Activity'
import Bikes from './pages/Bikes'
import BikeDetail from './pages/BikeDetail'
import BikeSetup from './pages/BikeSetup'
import Components from './pages/Components'
import ComponentDetail from './pages/ComponentDetail'
import MaintenanceEvents from './pages/MaintenanceEvents'
import SettingsLayout, { SettingsIndex } from './pages/settings/SettingsLayout'
import StravaPage from './pages/settings/StravaPage'
import ComponentCategorySettingsPage from './pages/settings/ComponentCategorySettingsPage'
import ServiceTypesPage from './pages/settings/ServiceTypesPage'
import BikeTypesPage from './pages/settings/BikeTypesPage'
import ServiceAlertsPage from './pages/settings/ServiceAlertsPage'
import AppearancePage from './pages/settings/AppearancePage'
import AccountPage from './pages/settings/AccountPage'

export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/reset-password', element: <ResetPassword /> },
  { path: '/verify-email', element: <VerifyEmail /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: 'activity', element: <Activity /> },
          { path: 'bikes', element: <Bikes /> },
          { path: 'bikes/:id', element: <BikeDetail /> },
          { path: 'bikes/:id/setup', element: <BikeSetup /> },
          { path: 'components', element: <Components /> },
          { path: 'components/:id', element: <ComponentDetail /> },
          // The old Assignments page: its lists live on the bike and component
          // pages, its setup changes on Activity.
          { path: 'assignments', element: <Navigate to="/activity?kinds=setup" replace /> },
          { path: 'maintenance-events', element: <MaintenanceEvents /> },
          {
            path: 'settings',
            element: <SettingsLayout />,
            children: [
              { index: true, element: <SettingsIndex /> },
              { path: 'strava', element: <StravaPage /> },
              { path: 'component-categories', element: <ComponentCategorySettingsPage /> },
              { path: 'service-types', element: <ServiceTypesPage /> },
              { path: 'bike-types', element: <BikeTypesPage /> },
              { path: 'service-alerts', element: <ServiceAlertsPage /> },
              { path: 'appearance', element: <AppearancePage /> },
              { path: 'account', element: <AccountPage /> },
            ],
          },
        ],
      },
    ],
  },
])
