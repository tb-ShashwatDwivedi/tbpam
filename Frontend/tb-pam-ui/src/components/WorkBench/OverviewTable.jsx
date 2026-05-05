import { LinearAccordion } from "@tb/cybersio-platform-shared";
import Overview from "./Overview";
import RecentLogin from "./RecentLogin";
const OverviewTable = () => {
  const components = [
    {
      id: 1,
      label: "Overview",
      key: "overview",
      component: () => <Overview />,
    },
    {
      id: 2,
      label: "Recent Logins",
      key: "recentLogins",
      component: () => <RecentLogin />,
    },
  ];
  return (
      <LinearAccordion allOptions={components} />    
  );
};

export default OverviewTable;
