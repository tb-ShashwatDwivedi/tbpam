import React from 'react'
import { LinearAccordion } from '@tb/cybersio-platform-shared'
import Accounts from './Accounts'
import VirtualAccounts from './VirtualAccounts'

const components = [
    {
        id: 1,
        label: 'Accounts',
        key: 'accounts',
        component: () => <Accounts />,
    },
    {
        id: 2,
        label: 'Virtual Accounts',
        key: 'virtual-accounts',
        component: () => <VirtualAccounts />,
    }
]

const AccountsAccordion = () => {
    return (
        <div>
            <LinearAccordion allOptions={components} />
        </div>
    )
}

export default AccountsAccordion