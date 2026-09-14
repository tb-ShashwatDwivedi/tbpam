import React from 'react'

const StatCard = ({ stat, colors, onClick }) => {
    return (
        <div className='bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/40 dark:to-indigo-900/40 p-4 rounded-lg shadow-sm border border-blue-300 dark:border-blue-800'>
            <div className='flex items-center justify-between cursor-pointer' onClick={onClick}>
                <div className=''>
                    <p className='text-md font-medium text-gray-700 dark:text-gray-300'>{stat.title}</p>
                    <p className={`text-2xl font-bold ${colors[stat.color].text}`}>{stat.value}</p>
                    <p className={`text-sm flex items-center ${colors[stat.color].text} mt-1`}>{stat.surge}</p>
                </div>
                <div className={`bg-blue-100 dark:bg-blue-900/40 p-3 rounded-full`}>
                    <stat.icon className={`h-8 w-8 ${colors[stat.color].text}`} />
                </div>
            </div>
        </div>
    )
}

export default StatCard