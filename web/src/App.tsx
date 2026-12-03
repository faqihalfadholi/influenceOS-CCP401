import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { AppDataProvider } from './store/AppDataContext'
import { Availability } from './screens/Availability'
import { BusinessProfileScreen } from './screens/BusinessProfile'
import { ChatLog } from './screens/ChatLog'
import { DealDetail } from './screens/DealDetail'
import { Overview } from './screens/Overview'
import { Pipeline } from './screens/Pipeline'
import { RateCardScreen } from './screens/RateCard'

export default function App() {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />} path="/">
            <Route element={<Overview />} index />
            <Route element={<Pipeline />} path="pipeline" />
            <Route element={<DealDetail />} path="deals/:id" />
            <Route element={<BusinessProfileScreen />} path="profile" />
            <Route element={<RateCardScreen />} path="rate-card" />
            <Route element={<Availability />} path="availability" />
            <Route element={<ChatLog />} path="chat-log" />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  )
}
