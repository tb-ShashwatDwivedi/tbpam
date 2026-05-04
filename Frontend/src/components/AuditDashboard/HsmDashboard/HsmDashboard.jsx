import HsmCards from './HsmCards'
import HsmActivitiesCard from './HsmActivitiesCard'

const dummyHsmEvents = [

    {
        id: 1,
        event_type: 'hsm_events',
        message: 'Password rotation successful',
        context: { ip: '192.168.0.183' },
        created_at: '2026-03-23T16:27:27.874+05:30',
    },
    {
        id: 2,
        event_type: 'hsm_events',
        message: 'Password rotation successful',
        context: { ip: '192.168.0.183' },
        created_at: '2026-03-23T17:24:54.060+05:30',
    },
    {
        id: 3,
        event_type: 'hsm_events',
        message: 'Password rotation failure',
        context: { ip: '192.168.0.201' },
        created_at: '2026-03-23T18:15:22.100+05:30',
    },
    {
        id: 4,
        event_type: 'hsm_events',
        message: 'Called glass break solution',
        context: { ip: '192.168.0.105' },
        created_at: '2026-03-23T14:42:11.333+05:30',
    },
]

const HsmDashboard = () => {
    const dummydata = {
        "sshkeys": 20,
        "rootaccounts": "admin",
        "database": 100,
        "api keys": 40,
        "service accounts": 200,
        "policy compliance": 800,
        "rootaccounts": "super",


    }

    return (
        <div className="flex flex-col flex-wrap gap-4">
            <div className='flex w-full gap-4'>
                <HsmCards title={"Total Managed Credentials"} value={1847} />
                <HsmCards title={"Rotation Today"} value={1847} icon='rotation' />
                <HsmCards title={"EsCrow Enteries in HSM"} value={1847} icon="shield" />
                <HsmCards title={"Break-glass Readiness"} value={1847} icon="danger" />
            </div>
            <div className='mt-2 flex gap-4 w-full justify-between'>
                <HsmCards
                    className="w-1/2"
                    title="Total Managed Credentials"
                    value={1847}
                    items={dummydata}
                />
                <HsmCards className="w-1/2" title={"Rotation Today"} value={1847} items={dummydata} icon='rotation' />
            </div>
            <div className="mt-4 w-full">
                <HsmActivitiesCard events={dummyHsmEvents} />
            </div>
        </div>
    );
};
export default HsmDashboard