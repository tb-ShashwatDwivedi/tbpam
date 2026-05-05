import AuditDashboard from './AuditDashboard/AuditDashboard'
import {LinearAccordion} from '@tb/cybersio-platform-shared'
import { DashboardProvider } from '../context/DashboardContext'
import HsmDashboard from './AuditDashboard/HsmDashboard/HsmDashboard'



const components = [
  {
    id: 1,
    label: 'Audit Dashboard',
    key: 'audit-dashboard',
    component: () => <AuditDashboard />,
  },
  {
    id: 2,
    label: 'HSM Dashboard',
    key: 'hsm-dashboard',
    component: () => <HsmDashboard />,
  }
]

const Dashboard = () => {
  return (
    <DashboardProvider>
      <div>
      <LinearAccordion allOptions={components} />
      </div>
    </DashboardProvider>
  )
}
export default Dashboard