const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

async function main(){
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);
    
    //Machone twin JSON with $metadata
    const machineTwin = {
        $metadata: { $model: "dtmi:amulya:Machine;1"},
        machineName: "CNC Lathe",
        status: "Running"
    };

    try {
        console.log("Creating Machine twin: machine1");

        //Convert to JSON string before sending
        const twinJson = JSON.stringify(machineTwin);

        const result = await client.upsertDigitalTwin(
            "machine1", //Twin ID
            twinJson,
            { ifNoneMatch: "*"}
        );

        console.log("Machine twin created: ", result);
    } catch(err) {
        console.error("Error creating Machine twin:", err);
    }
}

main();