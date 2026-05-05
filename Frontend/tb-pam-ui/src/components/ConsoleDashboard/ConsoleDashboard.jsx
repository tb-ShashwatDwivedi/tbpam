import React from 'react'
import RealTime from './RealTime'
import AssetTypeProportion from './AssetTypeProportion'
import LoginUserRanking from './LoginUserRanking'
import LoginAssetRanking from './LoginAssetRanking'
import UserActivity from './UserActivity.jsx'

const ConsoleDashboard = () => {
  return (
    <div className='grid grid-cols-2 auto-rows-auto gap-2'>

      <div className='col-span-2 w-full '>
        <RealTime />
      </div>

      <div className='w-full min-h-[300px] flex items-center justify-center'>
        <AssetTypeProportion />
      </div>
      <div className='w-full min-h-[300px] flex items-center justify-center'>
        <UserActivity />
      </div>
        <LoginAssetRanking />
        <LoginUserRanking />
    </div>
  );
};

export default ConsoleDashboard;
