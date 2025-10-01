const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

async function main(){
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);
    try {
        console.log("Uploading Machine model...");

    const machineModel = [
        {
            "@id": "dtmi:amulya:Machine;1",
            "@type": "Interface",
            "@context": "dtmi:dtdl:context;2",
            displayName: "Machine",
            contents: [
                {"@type": "Property", name: "machineName", schema: "string"},
                {"@type": "Property", name: "status", schema: "string"}
            ]
        }
    ];

    const result = await client.createModels(machineModel);
    console.log("Machine model created:", JSON.stringify(result, null, 2));
    } catch (err) {
        if (err.code === "ModelIdAlreadyExists") {
            console.log("Machine model already exist, skipping upload.");
        } else {
            console.log("Error: ", err);
        }
    }
}

main();