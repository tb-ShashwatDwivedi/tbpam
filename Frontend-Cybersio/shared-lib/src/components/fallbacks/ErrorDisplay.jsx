import { AlertTriangle, } from 'lucide-react'
import React from 'react'
import Loader from './Loader'
import Card from '../Common/Card'

function ErrorDisplay({ apiError, loading }) {
  return (
    <Card>
      {/* <div className="theme-bg-primary rounded-lg theme-border-primary border theme-shadow p-8"> */}
        {
          loading ? <Loader /> :
            <div className="text-center">
              {<AlertTriangle className="w-12 h-12 mx-auto text-gray-400 mb-4" />}

              {
                apiError !== '' ? <p className="text-sm text-red-500 mt-2">
                  API Error: {apiError}
                </p> : (
                  <div>
                    <p className="text-lg theme-text-secondary">{"No data found"}</p>
                    <p className="text-sm theme-text-secondary">{"try adjusting your filters or search terms"}</p>
                  </div>

                )
              }
            </div>
        }

      {/* </div> */}
    </Card>
  )
}

export default ErrorDisplay
