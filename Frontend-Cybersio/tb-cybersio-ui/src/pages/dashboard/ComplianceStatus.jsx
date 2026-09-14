// import React, { useState, useEffect } from 'react'
// import { Card, Loader, ErrorDisplay } from '@tb/cybersio-platform-shared'
// // import { apiList } from '../../constants/api_list'
// // import { getApiData } from '../../utils/api_requests'

// const ComplianceStatus = ({ complianceMetrics, onDataClick = () => { } }) => {
//   // const [complianceMetrics, setComplianceMetrics] = useState([])
//   // const [loading, setLoading] = useState(false)
//   // const [apiError, setApiError] = useState(false)
//   // const [errorMessage, setErrorMessage] = useState('')

//   // useEffect(() => {
//   //   const fetchComplianceMetrics = async () => {
//   //     try {
//   //       setLoading(true)
//   //       const response = await getApiData(apiList.ALL_COMPLIANCE_SCORES)
//   //       setComplianceMetrics(response.data)
//   //       setApiError(false)
//   //     } catch (error) {
//   //       console.error('Error fetching compliance metrics:', error)
//   //       setComplianceMetrics([])
//   //       setApiError(true)

//   //       // Extract the backend message if available
//   //       const errMsg =
//   //         error?.response?.data?.message || // backend error message
//   //         error?.message ||                 // network/JS error
//   //         'Something went wrong while fetching compliance data'

//   //       setErrorMessage(errMsg)
//   //     } finally {
//   //       setLoading(false)
//   //     }
//   //   }

//   //   // Initial fetch
//   //   fetchComplianceMetrics()

//   //   // Auto-refresh every 5 minutes
//   //   const interval = setInterval(fetchComplianceMetrics, 300000)
//   //   return () => clearInterval(interval)
//   // }, [])

//   return (
//     <Card>
//       {/* {loading ? (
//         <Loader />
//       ) : apiError ? (
//         // ✅ Pass apiError prop instead of errorMessage
//         <ErrorDisplay apiError={errorMessage} loading={loading} />
//       ) : (

//       )} */}
//       <>
//         <h3 className="text-lg font-semibold theme-text-primary mb-4">
//           Compliance Framework Status
//         </h3>

//         {complianceMetrics.length === 0 ? (
//           <p className="text-gray-500 text-sm">No compliance data available.</p>
//         ) : (
//           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
//             {complianceMetrics.map((metric, index) => (
//               <Card key={index} className="bg-gray-700 rounded-lg p-4 cursor-pointer" onClick={onDataClick}>
//                 <div className="flex justify-between items-start mb-2">
//                   <h4 className="font-medium text-gray-700 dark:text-white">
//                     {metric.framework}
//                   </h4>
//                 </div>

//                 <div className="mb-3">
//                   <div className="flex justify-between text-sm mb-1">
//                     <span className="text-gray-700 dark:text-white">
//                       Compliance Score
//                     </span>
//                     <span className="text-gray-700 dark:text-white">
//                       {metric.framework_compliance}%
//                     </span>
//                   </div>
//                   <div className="w-full bg-white dark:bg-gray-600 rounded-full h-2">
//                     <div
//                       className={`h-2 rounded-full ${metric.framework_compliance >= 75
//                         ? 'bg-green-500'
//                         : metric.framework_compliance >= 50 && metric.framework_compliance < 75
//                           ? 'bg-blue-500'
//                           : metric.framework_compliance < 50 && metric.framework_compliance > 25
//                             ? 'bg-yellow-500'
//                             : 'bg-red-500'
//                         }`}
//                       style={{ width: `${metric.framework_compliance}%` }}
//                     />
//                   </div>
//                 </div>
//               </Card>
//             ))}
//           </div>
//         )}
//       </>
//     </Card>
//   )
// }

// export default ComplianceStatus
import React, { useState, useEffect } from 'react'
import { Card, Loader, ErrorDisplay } from '@tb/cybersio-platform-shared'
// import { apiList } from '../../constants/api_list'
// import { getApiData } from '../../utils/api_requests'

const ComplianceStatus = ({ complianceMetrics, onDataClick = () => { } }) => {
  // const [complianceMetrics, setComplianceMetrics] = useState([])
  // const [loading, setLoading] = useState(false)
  // const [apiError, setApiError] = useState(false)
  // const [errorMessage, setErrorMessage] = useState('')

  // useEffect(() => {
  //   const fetchComplianceMetrics = async () => {
  //     try {
  //       setLoading(true)
  //       const response = await getApiData(apiList.ALL_COMPLIANCE_SCORES)
  //       setComplianceMetrics(response.data)
  //       setApiError(false)
  //     } catch (error) {
  //       console.error('Error fetching compliance metrics:', error)
  //       setComplianceMetrics([])
  //       setApiError(true)

  //       // Extract the backend message if available
  //       const errMsg =
  //         error?.response?.data?.message || // backend error message
  //         error?.message ||                 // network/JS error
  //         'Something went wrong while fetching compliance data'

  //       setErrorMessage(errMsg)
  //     } finally {
  //       setLoading(false)
  //     }
  //   }

  //   // Initial fetch
  //   fetchComplianceMetrics()

  //   // Auto-refresh every 5 minutes
  //   const interval = setInterval(fetchComplianceMetrics, 300000)
  //   return () => clearInterval(interval)
  // }, [])

  return (
    <Card>
      {/* {loading ? (
        <Loader />
      ) : apiError ? (
        // ✅ Pass apiError prop instead of errorMessage
        <ErrorDisplay apiError={errorMessage} loading={loading} />
      ) : (
       
      )} */}
      <>
        <h3 className="text-lg font-semibold theme-text-primary mb-4">
          Compliance Framework Status
        </h3>

        {complianceMetrics.length === 0 ? (
          <p className="text-gray-500 text-sm">No compliance data available.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {complianceMetrics.map((metric, index) => (
              <Card key={index} className="bg-gray-700 rounded-lg p-4 cursor-pointer" onClick={onDataClick}>
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-medium text-gray-700 dark:text-white">
                    {metric.framework}
                  </h4>
                </div>

                <div className="mb-3">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-700 dark:text-white">
                      Compliance Score
                    </span>
                    <span className="text-gray-700 dark:text-white">
                      {metric.framework_compliance}%
                    </span>
                  </div>
                  <div className="w-full bg-white dark:bg-gray-600 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${metric.framework_compliance >= 75
                        ? 'bg-green-500'
                        : metric.framework_compliance >= 50 && metric.framework_compliance < 75
                          ? 'bg-blue-500'
                          : metric.framework_compliance < 50 && metric.framework_compliance > 25
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                        }`}
                      style={{ width: `${metric.framework_compliance}%` }}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </>
    </Card>
  )
}

export default ComplianceStatus

