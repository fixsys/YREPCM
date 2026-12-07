import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/Layout';
import Login from './pages/Login';
import ChangePassword from './pages/ChangePassword';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectDetails from './pages/ProjectDetails';
import Users from './pages/Users';
import SystemSettings from './pages/SystemSettings';
import Tasks from './pages/Tasks';
import AnalyticsReports from './pages/AnalyticsReports';
import Budget from './pages/Budget';
import BudgetDetail from './pages/BudgetDetail';
import Leads from './pages/crm/Leads';
import LeadDetail from './pages/crm/LeadDetail';
import SolarModuleSim from './pages/SolarModuleSim';
import Onsite from './pages/Onsite';
import SystemLogs from './pages/SystemLogs';
import ElectronicApprovals from './pages/ElectronicApprovals';
import DesignKnowledgeBase from './pages/DesignKnowledgeBase';
import { can, PERMISSION_MODULES } from './utils/permissions';

const ProtectedRoute = ({ children }: { children: JSX.Element }) => {
  const { token, requirePasswordChange } = useAuthStore();
  
  if (!token) return <Navigate to="/login" />;
  if (requirePasswordChange) return <Navigate to="/change-password" />;
  
  return children;
};

export const canUserAccessModule = (user: any, moduleId: string): boolean => {
  if (moduleId === 'knowledge_base') moduleId = 'simulators';
  return can(user, moduleId, 'read');
};

const NoPermissionFallback = () => (
  <div className="p-10 text-center text-slate-500 font-bold">
    您的帳號目前尚未被授予任何功能模組的【讀取】權限，請聯絡系統管理員調整部門或個人權限。
  </div>
);

const ModuleRoute = ({ moduleId, children }: { moduleId: string; children: JSX.Element }) => {
  const { user, loginSystem } = useAuthStore();
  if (loginSystem === '2' && moduleId !== 'onsite') return <Navigate to="/onsite" replace />;
  if (loginSystem === '3' && moduleId !== 'manufacturing') return <Navigate to="/manufacturing" replace />;
  if (!canUserAccessModule(user, moduleId)) {
    const firstAllowed = PERMISSION_MODULES.find(
      (m) => m.path && m.id !== moduleId && can(user, m.id, 'read'),
    );
    if (moduleId === 'dashboard') {
      return firstAllowed?.path && firstAllowed.path !== '/' ? (
        <Navigate to={firstAllowed.path} replace />
      ) : (
        <NoPermissionFallback />
      );
    }
    return firstAllowed?.path ? <Navigate to={firstAllowed.path} replace /> : <NoPermissionFallback />;
  }
  return children;
};

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/change-password" element={<ChangePassword />} />
        
        {/* Protected Routes */}
        <Route path="/*" element={
          <ProtectedRoute>
            <Layout>
              <Routes>
                <Route path="/" element={<ModuleRoute moduleId="dashboard"><Dashboard /></ModuleRoute>} />
                <Route path="/tasks" element={<ModuleRoute moduleId="tasks"><Tasks /></ModuleRoute>} />
                <Route path="/projects" element={<ModuleRoute moduleId="projects"><Projects /></ModuleRoute>} />
                <Route path="/projects/:id" element={<ModuleRoute moduleId="projects"><ProjectDetails /></ModuleRoute>} />
                <Route path="/users" element={<ModuleRoute moduleId="users"><Users /></ModuleRoute>} />
                <Route path="/settings" element={<ModuleRoute moduleId="settings"><SystemSettings /></ModuleRoute>} />
                <Route path="/analytics" element={<ModuleRoute moduleId="analytics"><AnalyticsReports /></ModuleRoute>} />
                <Route path="/crm/leads" element={<ModuleRoute moduleId="crm"><Leads /></ModuleRoute>} />
                <Route path="/crm/leads/:id" element={<ModuleRoute moduleId="crm"><LeadDetail /></ModuleRoute>} />
                <Route path="/budget" element={<ModuleRoute moduleId="budget"><Budget /></ModuleRoute>} />
                <Route path="/budget/:id" element={<ModuleRoute moduleId="budget"><BudgetDetail /></ModuleRoute>} />
                <Route path="/onsite" element={<ModuleRoute moduleId="onsite"><Onsite mode="ONSITE" /></ModuleRoute>} />
                <Route path="/manufacturing" element={<ModuleRoute moduleId="manufacturing"><Onsite mode="MANUFACTURING" /></ModuleRoute>} />
                <Route path="/approvals" element={<ModuleRoute moduleId="approvals"><ElectronicApprovals /></ModuleRoute>} />
                <Route path="/knowledge-base" element={<Navigate to="/simulators" replace />} />
                <Route path="/simulators" element={<ModuleRoute moduleId="simulators"><DesignKnowledgeBase /></ModuleRoute>} />
                <Route path="/simulators/solar" element={<ModuleRoute moduleId="simulators"><SolarModuleSim /></ModuleRoute>} />
                <Route path="/system-logs" element={<ModuleRoute moduleId="system_logs"><SystemLogs /></ModuleRoute>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </ProtectedRoute>
        } />
      </Routes>
    </Router>
  );
}

export default App;
