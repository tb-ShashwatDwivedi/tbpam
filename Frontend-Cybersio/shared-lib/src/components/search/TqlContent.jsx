import React from 'react';

const TqlContent = () => {
    return (
        <div className="max-h-[35vh] overflow-y-auto scrollbar-hide">
            {/* General Format */}
            <h4 className="text-sm font-semibold theme-text-primary mb-2">
                General Format:
            </h4>
            <p className="text-sm theme-text-secondary mb-4 font-bold">
                <code>
                    <span className="font-bold">field</span>{" "}
                    <span className="font-bold">operator</span>{" "}
                    <span className="font-bold">value</span>
                </code>
            </p>

            {/* Examples */}
            <h4 className="text-sm font-semibold theme-text-primary mb-2">
                Examples:
            </h4>
            <div className="mb-4 space-y-2">
                {/* <div className="text-sm font-mono theme-text-secondary">
                    <code>os.name = "Ubuntu"</code>
                </div> */}

                <div className="text-sm font-mono theme-text-secondary">
                    <code>agent.ip != "192.168.1.10"</code>
                </div>

                <div className="text-sm font-mono theme-text-secondary">
                    <code>rule.level &gt; 7</code>
                </div>

                <div className="text-sm font-mono theme-text-secondary">
                    <code>rule.level &lt; 9</code>
                </div>

                <div className="text-sm font-mono theme-text-secondary">
                    <code>agent.name ~ "server"</code>
                </div>

                <div className="text-sm font-mono theme-text-secondary">
                    <code>agent.name ~ "server" AND rule.level &lt; 8</code>
                </div>


                <div className="text-sm font-mono theme-text-secondary">
                    <code>rule.level &gt; 2 AND rule.level &lt; 10</code>
                </div>
            </div>

            {/* Summary Example */}
            <h4 className="text-sm font-semibold theme-text-primary mb-2">
                Summary Example:
            </h4>
            <p className="text-sm theme-text-secondary mb-4">
                <code>
                    (agent.name ~ "server" AND rule.level &gt;= 8
                    AND GeoLocation.country_name != "India")
                    {" "}OR{" "}
                    (syscheck.event = "modified" AND syscheck.path = "/etc/passwd")
                </code>
            </p>
        </div>

    );
};

export default TqlContent; 