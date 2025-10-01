const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

async function main(){
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);
    
    const factoryId = "machine1";
    const factoryModelId = "dtmi:amulya:Machine;1";

    try {
        console.log(`Deleting twin: ${factoryId}`);
        await client.deleteDigitalTwin(factoryId);
        console.log(" Twin deleted");
    } catch (err) {
        console.warn("could not delete twin (maybe it doesn't exist:", err.message);
    }

    try {
        console.log(`Deleting model: ${factoryModelId}`);
        await client.deleteModel(factoryModelId);
        console.log("Model is deleted");
    } catch (err) {
        console.warn("Could not delete model (maybe it's already gone):", err.message);
    }
}

main();