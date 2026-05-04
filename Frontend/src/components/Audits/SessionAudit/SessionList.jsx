import {LinearAccordion} from "@tb/cybersio-platform-shared"
import OnlineSessions from "./OnlineSessions";
import HistoricalSessions from "./HistoricalSessions";
const components = [
  {
    id: 1,
    label: "Online Sessions",
    key: "onlineSessions",
    component: () => <OnlineSessions />,
  },
  {
    id: 2,
    label: "Historical Sessions",
    key : "historicalSessions",
    component:()=> <HistoricalSessions/>,
  },  
];
const SessionList = () => {
  return (
    <> 
      <LinearAccordion allOptions={components} />
    </>
  );
};

export default SessionList;
