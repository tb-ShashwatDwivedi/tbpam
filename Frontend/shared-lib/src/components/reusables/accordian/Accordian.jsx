import React, { useState } from 'react';
import Header from './Header';
import Body from './Body';

const LinearAccordion = ({ allOptions }) => {

  const impValues = allOptions.map((option) => option.key);

  const [activeTab, setActiveTab] = useState(
    impValues.includes(window.location.pathname.split('/').pop()) ? window.location.pathname.split('/').pop() : allOptions[0]["key"]
  );

  const activeTabSetting = (newValue) => {
    console.log('newValue: ', newValue);
    setActiveTab(newValue);
  }

  return (
    <div className="accordion">
      <Header headerOptions={allOptions} activeTab={activeTab} setActiveTab={activeTabSetting} />
      <Body activeTab={activeTab} allOptions={allOptions} />
    </div>
  );
};

export default LinearAccordion;
