import { useState } from "react";

const HorizontalTabs = ({ list = [] }) => {
    const [selectedComponentId, setSelectedComponentId] = useState(list[0]?.id);
    return (
      <>
        <div className='flex gap-3 bg-gray-200 p-2 rounded-md'>
            {list.map((component) => (
              <button className={`${selectedComponentId === component.id ? 'font-bold text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}`} key={component.id} onClick={() => setSelectedComponentId(component.id)}>
                {component.name}
              </button>
            ))}
          </div>
        <div>
          {list.find((component) => component.id === selectedComponentId)?.component}
        </div>
      </>
    )
  }

  export default HorizontalTabs;