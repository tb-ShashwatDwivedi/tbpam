import { DASHBOARD_CARD } from "./dashboardTheme";

/**
 * Plain card shell for the audit dashboard.
 * Uses a div so shared-lib Card gradient styles are not applied.
 */
const DashboardCard = ({ children, className = "", ...props }) => (
  <div className={`${DASHBOARD_CARD} ${className}`.trim()} {...props}>
    {children}
  </div>
);

export default DashboardCard;
