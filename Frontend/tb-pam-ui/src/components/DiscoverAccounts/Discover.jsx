import AccountDiscover from "./AccountDiscovery";
import { LinearAccordion } from "@tb/cybersio-platform-shared";
import DiscoverAccount from "./DiscoverAccounts";
import ExecutionHistory from "./ExecutionHistory";
const components = [
  {
    id: 1,
    label: "Discover Accounts",
    key: "DiscoverAccounts",
    component: () => <AccountDiscover />,
  },
  {
    id: 2,
    label: "Account Discovery Tasks",
    key: "AccountDiscover",
    component: () => <DiscoverAccount />,
  },
  {
    id: 3,
    label: "Execution History",
    key: "ExecutionHistory",
    component: () => <ExecutionHistory />,
  },
];

const Discover = () => {
  return (
    <div className="p-4">
 
      <LinearAccordion allOptions={components} />    
    </div>
  );
};

export default Discover;
