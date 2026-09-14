import React, { Suspense } from 'react';
import Loader from '../Loader';
// import { useDarkMode } from '../../../context/DarkModeContext';

const Body = ({ activeTab, allOptions }) => {
  // Get the component to render based on active tab

  // const {theme} = useDarkMode();

  const ActiveComponent = allOptions.find((option) => option.key === activeTab)?.component;

  console.log('ActiveComponent: ', ActiveComponent, activeTab);

  return (
    // <Paper sx={{padding: '20px', backgroundColor: theme.palette.background.paper, color: theme.palette.color }}>

    <Suspense fallback={<Loader />}>
      {activeTab && <ActiveComponent />}
    </Suspense>
    // </Paper>
  );
};

export default Body;
