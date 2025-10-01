const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

async function main(){
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);
    
    try{
    console.log("Listing all models in ADT...\n");
    
    const query = "SELECT * FROM digitaltwins";
    const queryIterator = client.queryTwins(query);

    for await (const twin of queryIterator) {
        console.log("-> Twin ID:", twin.$dtId, "| Model:", twin.$metadata.$model);
    } 
    } catch {
        console.error("Error listing twins:", err);
    }
}

main();